/* ==========================================================================
 * ARQUIVO 9 de 17: app/api/leads/route.ts   [ARQUIVO ALTERADO (substituir)]
 * Recurso: teste grátis de 7 dias + bloqueio + Mercado Pago
 *
 * ONDE FICA NO SEU PROJETO (painel EXPLORER do VS Code, à esquerda):
 * solar-saas/   (pasta raiz do projeto)
 *    └── app/
 *         └── api/
 *              └── leads/
 *                   └── route.ts   <── ESTE ARQUIVO
 *
 * ATENÇÃO: Existem vários arquivos route.ts no projeto: este é o da pasta "leads".
 *
 * PASSO A PASSO:
 *   1. No painel EXPLORER (Ctrl+Shift+E), abra a pasta "app/api/leads" e dê dois cliques em route.ts.
 *   2. Clique dentro do arquivo, aperte Ctrl+A e depois Delete (apaga o conteúdo antigo).
 *   3. Cole TODO o conteúdo deste arquivo (inclusive este comentário) > Ctrl+S.
 *
 * PARA NÃO QUEBRAR O PROJETO:
 *   - Instale os 17 arquivos JUNTOS (eles dependem um do outro):
 *    1. supabase/billing.sql  (NOVO)
 *    2. .env.local.example
 *    3. lib/types.ts
 *    4. lib/subscription.ts  (NOVO)
 *    5. lib/mercadopago.ts  (NOVO)
 *    6. lib/supabase/admin.ts  (NOVO)
 *    7. app/api/checkout/route.ts  (NOVO)
 *    8. app/api/webhooks/mercadopago/route.ts  (NOVO)
 *    9. app/api/leads/route.ts
 *   10. app/api/ai/chat/route.ts
 *   11. app/api/ai/proposal/route.ts
 *   12. app/dashboard/page.tsx
 *   13. app/dashboard/assinatura/page.tsx  (NOVO)
 *   14. app/[slug]/page.tsx
 *   15. components/billing/PricingPlans.tsx  (NOVO)
 *   16. components/billing/SubscriptionExpired.tsx  (NOVO)
 *   17. components/dashboard/DashboardShell.tsx
 *   - Não use arquivos com nome trocado pelo navegador, como "route (1).ts":
 *     copie o conteúdo e cole no arquivo com o nome certo.
 *   - No fim, pare o servidor (Ctrl+C no terminal) e rode: npm run dev
 * ========================================================================== */

import { after, NextResponse } from "next/server";
import { fetchPublicProfile } from "@/lib/profiles";
import { getClientIp, rateLimit } from "@/lib/rate-limit";
import { calculateSimulation, paramsFromProfile } from "@/lib/solar";
import { createAdminClient } from "@/lib/supabase/admin";
import { createPublicClient } from "@/lib/supabase/public";
import { notifyLead } from "@/lib/notify";
import { saveLead } from "@/lib/save-lead";
import { withCitySun } from "@/lib/sun";
import { cleanText, parseSimulationPayload } from "@/lib/validation";
import { isValidName, isValidPhoneBR } from "@/lib/contact";
import { onlyDigits } from "@/lib/format";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  if (!rateLimit(`leads:${ip}`, 10, 10 * 60_000)) {
    return NextResponse.json(
      { ok: false, error: "Muitas simulações em sequência. Tente novamente em alguns minutos." },
      { status: 429 }
    );
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ ok: false, error: "Requisição inválida." }, { status: 400 });
  }

  // Honeypot anti-bot: campo invisível que humanos não preenchem
  if (typeof body.website === "string" && body.website.trim() !== "") {
    return NextResponse.json({ ok: true });
  }

  const slug = cleanText(body.slug, 60);
  const name = cleanText(body.name, 120);
  let whatsapp = onlyDigits(typeof body.whatsapp === "string" ? body.whatsapp : "");
  if (whatsapp.length >= 12 && whatsapp.startsWith("55")) whatsapp = whatsapp.slice(2);
  const simulation = parseSimulationPayload(body);

  if (!slug || !simulation) {
    return NextResponse.json({ ok: false, error: "Dados inválidos." }, { status: 400 });
  }
  // "field" diz à tela qual campo o cliente precisa corrigir
  if (!simulation.city) {
    return NextResponse.json(
      { ok: false, field: "city", error: "Não encontramos essa cidade. Escolha uma da lista." },
      { status: 400 }
    );
  }
  if (!isValidName(name)) {
    return NextResponse.json({ ok: false, field: "name", error: "Confira o seu nome." }, { status: 400 });
  }
  if (!isValidPhoneBR(whatsapp)) {
    return NextResponse.json({ ok: false, field: "phone", error: "Confira o número do WhatsApp com DDD." }, { status: 400 });
  }

  const profile = await fetchPublicProfile(slug);
  if (!profile) {
    return NextResponse.json({ ok: false, error: "Empresa não encontrada." }, { status: 404 });
  }

  // Conta com teste/assinatura vencida: simulador indisponível
  if (!profile.is_active) {
    return NextResponse.json({ ok: false, error: "Simulador indisponível." }, { status: 403 });
  }

  // Recalcula no servidor: o CRM guarda números confiáveis, não os do navegador
  const local = await withCitySun(profile, simulation.state, simulation.city);
  const result = calculateSimulation(simulation, paramsFromProfile(local));

  const lead = {
    profile_id: profile.id,
    name,
    whatsapp,
    bill_value: simulation.billValue,
    city: simulation.city,
    state: simulation.state,
    property_type: simulation.propertyType,
    roof_type: simulation.roofType,
    system_kwp: Math.round(result.systemKwp * 100) / 100,
    panels_count: result.panelsCount,
    monthly_savings: Math.round(result.monthlySavings * 100) / 100,
    estimated_price: Math.round(result.estimatedPrice * 100) / 100,
    installments: result.installments,
    installment_value: Math.round(result.installmentValue * 100) / 100,
  };

  // Grava pelo servidor (service role). Se a chave faltar ou estiver errada, tenta
  // o acesso público, que só funciona até o supabase/security.sql ser rodado.
  const admin = createAdminClient();
  const saved = admin ? await saveLead(admin, lead, true) : null;
  // O aviso sai depois da resposta: o cliente não espera por ele
  if (saved?.data && saved.event) {
    const { data, event } = saved;
    after(() => notifyLead(data, event));
  }
  let error = saved?.error ?? null;
  if (error) console.error("[api/leads] confira SUPABASE_SERVICE_ROLE_KEY:", error.message);
  if (!admin || error) {
    error = (await createPublicClient().from("leads").insert(lead)).error;
  }

  if (error) {
    console.error("[api/leads] erro ao salvar lead:", error.message);
    return NextResponse.json({ ok: false, error: "Não foi possível salvar agora." }, { status: 500 });
  }

  // A tela usa a mesma geração do cadastro, para os números serem iguais
  const fromSun = local !== profile;
  return NextResponse.json({ ok: true, generation: fromSun ? Number(local.generation_kwh_per_kwp) : null });
}