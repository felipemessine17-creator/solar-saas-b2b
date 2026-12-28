import { addDays, dayInBrazil } from "./follow-up";
import type { PlanType } from "./subscription";

/** Dias para desistir e receber tudo de volta, contados do primeiro pagamento. */
export const REFUND_DAYS = 7;

export interface RefundablePayment {
  id: string;
  plan: PlanType;
  amount: number;
  status: string;
  created_at: string;
}

/**
 * O que pode ser devolvido agora. A garantia vale uma vez por conta: conta do
 * primeiro pagamento, até o fim do 7º dia (horário de Brasília). Quem pagou duas
 * vezes nesse prazo recebe os dois valores.
 */
export function refundOffer<T extends RefundablePayment>(
  payments: T[],
  now: Date = new Date(),
): { payments: T[]; total: number; lastDay: string } | null {
  const ordered = [...payments].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const first = ordered[0];
  if (!first || first.status !== "approved") return null;

  const lastDay = addDays(dayInBrazil(new Date(first.created_at)), REFUND_DAYS);
  if (dayInBrazil(now) > lastDay) return null;

  const approved = ordered.filter((p) => p.status === "approved").reverse();
  return { payments: approved, total: approved.reduce((sum, p) => sum + Number(p.amount), 0), lastDay };
}
