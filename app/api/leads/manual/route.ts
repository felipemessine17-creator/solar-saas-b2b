import { NextResponse } from "next/server";
import { isValidName, isValidPhoneBR } from "@/lib/contact";
import { onlyDigits } from "@/lib/format";
import { rateLimit } from "@/lib/rate-limit";
import { calculateSimulation, paramsFromProfile } from "@/lib/solar";
import { isProfileActive } from "@/lib/subscription";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { saveLead } from "@/lib/save-lead";
import { withCitySun } from "@/lib/sun";
import type { LeadNote, Profile } from "@/lib/types";
import { cleanText, parseSimulationPayload } from "@/lib/validation";

export const runtime = "nodejs";

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Cliente cadastrado pelo próprio integrador. A empresa vem sempre da SESSÃO. */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("Sua sessão terminou. Entre de novo.", 401);
  if (!rateLimit(`lead-manual:${user.id}`, 60, 10 * 60_000)) return fail("Muitos cadastros seguidos. Aguarde um pouco.", 429);

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const simulation = parseSimulationPayload(body);
  const name = cleanText(body?.name, 120);
  let whatsapp = onlyDigits(typeof body?.whatsapp === "string" ? body.whatsapp : "");
  if (whatsapp.length >= 12 && whatsapp.startsWith("55")) whatsapp = whatsapp.slice(2);
  const source = cleanText(body?.source, 60);

  if (!isValidName(name)) return fail("Confira o nome do cliente.", 400);
  if (!isValidPhoneBR(whatsapp)) return fail("Confira o WhatsApp com DDD.", 400);
  if (!simulation) return fail("Confira o valor da conta de luz.", 400);
  if (!simulation.city) return fail("Escolha a cidade na lista.", 400);

  const { data } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  const profile = data as Profile | null;
  if (!profile) return fail("Perfil da empresa não encontrado.", 404);
  if (!isProfileActive(profile)) return fail("Sua assinatura está inativa.", 403);

  const local = await withCitySun(profile, simulation.state, simulation.city);
  const r = calculateSimulation(simulation, paramsFromProfile(local));
  const cents = (n: number) => Math.round(n * 100) / 100;
  const lead = {
    profile_id: user.id,
    name,
    whatsapp,
    bill_value: simulation.billValue,
    city: simulation.city,
    state: simulation.state,
    property_type: simulation.propertyType,
    roof_type: simulation.roofType,
    system_kwp: cents(r.systemKwp),
    panels_count: r.panelsCount,
    monthly_savings: cents(r.monthlySavings),
    estimated_price: cents(r.estimatedPrice),
    installments: r.installments,
    installment_value: cents(r.installmentValue),
  };

  // Mesma regra do link público: servidor primeiro; sem a chave, o próprio login
  const admin = createAdminClient();
  let saved = admin ? await saveLead(admin, lead, false) : null;
  if (!saved || saved.error) saved = await saveLead(supabase, lead, false);
  if (saved.data === null) {
    console.error("[api/leads/manual]", saved.error.message);
    return fail("Não foi possível salvar agora. Tente de novo.", 500);
  }

  // A origem vira a primeira nota. Se falhar, o cadastro continua valendo
  if (source) {
    const notes: LeadNote[] = [...(saved.data.notes ?? []), { text: `Origem: ${source}`, created_at: new Date().toISOString() }];
    const { error } = await supabase.from("leads").update({ notes }).eq("id", saved.data.id);
    if (!error) saved.data.notes = notes;
  }
  return NextResponse.json({ lead: saved.data });
}
