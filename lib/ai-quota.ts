import { rateLimit } from "./rate-limit";
import { createAdminClient } from "./supabase/admin";

/** Máximo de chamadas de IA por empresa, por dia. Protege o seu custo. */
export const AI_DAILY_LIMITS = { chat: 100, proposal: 50, bill: 40 } as const;

export type AIUsageKind = keyof typeof AI_DAILY_LIMITS;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Consome 1 uso de IA da empresa. Retorna false quando o limite do dia acabou:
 * quem chama deve usar a resposta pronta, sem mostrar erro ao cliente.
 *
 * Com supabase/security.sql e a service role, a contagem fica no banco.
 * Sem isso, fica na memória do servidor (zera quando ele reinicia).
 */
export async function consumeAIQuota(profileId: string, kind: AIUsageKind): Promise<boolean> {
  const limit = AI_DAILY_LIMITS[kind];

  const admin = createAdminClient();
  if (admin) {
    const { data, error } = await admin.rpc("consume_ai_quota", {
      p_profile_id: profileId,
      p_kind: kind,
      p_limit: limit,
    });
    if (!error) return data === true;
    if (error.code !== "PGRST202" && error.code !== "42883") {
      console.error("[ai-quota] erro ao contar uso de IA:", error.message);
    }
  }

  return rateLimit(`ai-day:${kind}:${profileId}`, limit, DAY_MS);
}
