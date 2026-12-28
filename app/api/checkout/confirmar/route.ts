import { NextResponse } from "next/server";
import { settlePayment } from "@/lib/billing";
import { rateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

/**
 * POST { paymentId } quando o cliente volta do Mercado Pago.
 * Garante a liberação mesmo se o aviso automático (webhook) falhar ou atrasar.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Entre de novo para continuar." }, { status: 401 });
  if (!rateLimit(`confirmar:${user.id}`, 20, 10 * 60_000)) {
    return NextResponse.json({ error: "Aguarde alguns minutos." }, { status: 429 });
  }

  const body = (await request.json().catch(() => null)) as { paymentId?: unknown } | null;
  const paymentId = typeof body?.paymentId === "string" ? body.paymentId : "";
  if (!/^\d{1,20}$/.test(paymentId)) return NextResponse.json({ error: "Pagamento inválido." }, { status: 400 });

  const result = await settlePayment(paymentId, user.id);
  if (result.ok === false) {
    console.error("[api/checkout/confirmar]", result.error);
    return NextResponse.json({ error: "Não deu para conferir agora." }, { status: 502 });
  }
  return NextResponse.json({ status: result.status });
}
