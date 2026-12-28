import { cache } from "react";
import { createAdminClient } from "./supabase/admin";
import { createPublicClient } from "./supabase/public";
import { SLUG_REGEX } from "./profiles-shared";
import { isProfileActive, type SubscriptionFields } from "./subscription";
import type { AIProfile, PublicProfile } from "./types";

const SIMULATOR_FIELDS =
  "id, slug, company_name, consultant_name, whatsapp, primary_color, logo_url, panel_power_w, generation_kwh_per_kwp, price_per_kwp, tariff_kwh, monthly_interest_rate, max_installments";

function normalizeSlug(slug: string): string | null {
  try {
    const clean = decodeURIComponent(slug || "").trim().toLowerCase();
    return SLUG_REGEX.test(clean) ? clean : null;
  } catch {
    return null;
  }
}

/** A função get_public_profile só existe depois de rodar supabase/security.sql. */
function isMissingFunction(code: string | undefined): boolean {
  return code === "PGRST202" || code === "42883";
}

/**
 * Busca os dados públicos do empresário pelo slug do link (uso no servidor).
 * Nunca devolve as regras internas nem as datas e o plano da assinatura.
 */
export async function fetchPublicProfile(slug: string): Promise<PublicProfile | null> {
  const clean = normalizeSlug(slug);
  if (!clean) return null;

  const supabase = createPublicClient();

  // Caminho seguro: o banco entrega só os campos liberados, uma empresa por vez
  const safe = await supabase.rpc("get_public_profile", { p_slug: clean }).maybeSingle();
  if (!safe.error) return (safe.data as unknown as PublicProfile | null) ?? null;

  if (!isMissingFunction(safe.error.code)) {
    console.error("[profiles] erro ao buscar perfil:", safe.error.message);
    return null;
  }

  // Banco antigo (security.sql ainda não rodou): lê a tabela e filtra aqui
  const { data, error } = await supabase
    .from("profiles")
    .select(`${SIMULATOR_FIELDS}, subscription_status, trial_ends_at, subscription_ends_at`)
    .eq("slug", clean)
    .maybeSingle();

  if (error) {
    console.error("[profiles] erro ao buscar perfil:", error.message);
    return null;
  }
  if (!data) return null;

  const { subscription_status, trial_ends_at, subscription_ends_at, ...fields } =
    data as unknown as Omit<PublicProfile, "is_active"> & SubscriptionFields;

  return {
    ...fields,
    is_active: isProfileActive({ subscription_status, trial_ends_at, subscription_ends_at }),
  };
}

/** Versão com cache por request (evita buscar 2x entre metadata e página). */
export const getPublicProfile = cache(fetchPublicProfile);

/**
 * Perfil público + regras internas, para as rotas de IA.
 * O retorno NUNCA pode ser enviado ao navegador.
 */
export async function fetchAIProfile(slug: string): Promise<AIProfile | null> {
  const profile = await fetchPublicProfile(slug);
  if (!profile) return null;

  // Conta inativa não usa IA: nem busca as regras
  if (!profile.is_active) return { ...profile, faq_rules: "" };

  const readRules = (client: ReturnType<typeof createPublicClient>) =>
    client.from("profiles").select("faq_rules").eq("id", profile.id).maybeSingle();

  const admin = createAdminClient();
  let { data, error } = await readRules(admin ?? createPublicClient());
  if (admin && error) ({ data, error } = await readRules(createPublicClient()));

  if (error) {
    // A IA continua respondendo, só que sem as regras da empresa
    console.error(
      "[profiles] não foi possível ler as regras da empresa (confira SUPABASE_SERVICE_ROLE_KEY):",
      error.message
    );
  }

  return { ...profile, faq_rules: (data as { faq_rules?: string } | null)?.faq_rules ?? "" };
}
