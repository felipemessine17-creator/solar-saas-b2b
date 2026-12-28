import { getPayment, isMercadoPagoConfigured, parseExternalReference, refundPayment } from "./mercadopago";
import type { RefundablePayment } from "./refund";
import { isPlanType, PLANS } from "./subscription";
import { createAdminClient } from "./supabase/admin";

export type SettleResult =
  /** active: a conta tem acesso por causa deste pagamento. */
  | { ok: true; status: "active" | "pending" | "rejected" | "reversed" | "ignored"; userId?: string }
  | { ok: false; error: string };

/** A função process_payment só existe depois de rodar supabase/payments.sql. */
const isMissing = (code: string | undefined) => code === "PGRST202" || code === "42883";

/**
 * Consulta o pagamento no Mercado Pago e acerta a assinatura.
 * Usado pelo webhook e pela volta do cliente ao site: chamar várias vezes é seguro.
 *
 * onlyFor: recusa pagamento que não seja desta conta (chamada vinda do navegador).
 */
export async function settlePayment(paymentId: string, onlyFor?: string): Promise<SettleResult> {
  if (!isMercadoPagoConfigured()) return { ok: false, error: "MERCADOPAGO_ACCESS_TOKEN não configurado" };
  const admin = createAdminClient();
  if (!admin) return { ok: false, error: "SUPABASE_SERVICE_ROLE_KEY não configurada" };

  let payment;
  try {
    payment = await getPayment(paymentId);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Falha ao consultar o pagamento" };
  }
  if (!payment) return { ok: true, status: "ignored" };

  // Quem pagou e qual plano: external_reference (principal) ou metadata (reserva)
  let reference = parseExternalReference(payment.external_reference);
  if (!reference && payment.metadata?.user_id && isPlanType(payment.metadata.plan)) {
    reference = parseExternalReference(`${payment.metadata.user_id}:${payment.metadata.plan}`);
  }
  if (!reference || (onlyFor && reference.userId !== onlyFor)) return { ok: true, status: "ignored" };
  const { userId, plan } = reference;

  const reversed = payment.status === "refunded" || payment.status === "charged_back";
  if (payment.status !== "approved" && !reversed) {
    const failed = payment.status === "rejected" || payment.status === "cancelled";
    return { ok: true, status: failed ? "rejected" : "pending", userId };
  }

  // Confere valor e moeda (evita ativar o plano anual pagando o valor do mensal)
  const amount = Number(payment.transaction_amount ?? 0);
  if (!reversed && (payment.currency_id !== "BRL" || amount + 0.01 < PLANS[plan].price)) {
    console.warn(`[billing] valor divergente no pagamento ${paymentId}: ${amount} ${payment.currency_id}`);
    return { ok: true, status: "ignored", userId };
  }

  const { data, error } = await admin.rpc("process_payment", {
    p_payment_id: String(payment.id),
    p_user_id: userId,
    p_plan: plan,
    p_amount: amount,
    p_status: payment.status,
  });

  if (!error) {
    console.info(`[billing] pagamento ${paymentId} (${payment.status}): ${data}`);
    return { ok: true, status: reversed ? "reversed" : "active", userId };
  }
  if (!isMissing(error.code)) return { ok: false, error: error.message };

  // Banco antigo (payments.sql ainda não rodou): mantém o comportamento anterior
  if (reversed) {
    console.error(`[billing] estorno ${paymentId} precisa ser tratado à mão: rode supabase/payments.sql`);
    return { ok: true, status: "ignored", userId };
  }
  const old = await admin.rpc("activate_subscription", {
    p_user_id: userId,
    p_plan: plan,
    p_payment_id: String(payment.id),
  });
  return old.error ? { ok: false, error: old.error.message } : { ok: true, status: "active", userId };
}

/**
 * Devolve os pagamentos e encerra o acesso que eles deram.
 * Quem chama já conferiu que são da conta e que estão no prazo.
 */
export async function refundPayments(
  userId: string,
  payments: RefundablePayment[],
): Promise<"done" | "pending" | "failed"> {
  const admin = createAdminClient();
  if (!admin || !isMercadoPagoConfigured()) return "failed";

  let pending = false;
  for (const payment of payments) {
    const refund = await refundPayment(payment.id).catch((error) => {
      console.error("[billing] devolução:", error instanceof Error ? error.message : error);
      return "failed" as const;
    });

    if (refund === "done") {
      const { error } = await admin.rpc("process_payment", {
        p_payment_id: payment.id,
        p_user_id: userId,
        p_plan: payment.plan,
        p_amount: payment.amount,
        p_status: "refunded",
      });
      // O dinheiro já voltou. Se o banco falhou, o aviso do Mercado Pago acerta o acesso
      if (error) console.error(`[billing] acesso não encerrado após devolver ${payment.id}:`, error.message);
    } else if (refund === "pending") {
      pending = true;
    } else {
      // Pode ter sido devolvido numa tentativa anterior: o Mercado Pago é quem sabe
      const settled = await settlePayment(payment.id, userId);
      if (settled.ok === false || settled.status !== "reversed") return "failed";
    }
  }
  return pending ? "pending" : "done";
}
