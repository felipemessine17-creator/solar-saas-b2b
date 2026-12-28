import { NextResponse } from "next/server";
import { refundPayments } from "@/lib/billing";
import { rateLimit } from "@/lib/rate-limit";
import { refundOffer, type RefundablePayment } from "@/lib/refund";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 30;

/** POST: cancela dentro dos 7 dias e devolve o dinheiro. A conta vem sempre da SESSÃO. */
export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Entre de novo para continuar." }, { status: 401 });
  if (!rateLimit(`cancelar:${user.id}`, 5, 10 * 60_000)) {
    return NextResponse.json({ error: "Aguarde alguns minutos e tente de novo." }, { status: 429 });
  }

  const { data, error } = await supabase
    .from("payments")
    .select("id, plan, amount, status, created_at")
    .eq("profile_id", user.id);
  if (error) {
    console.error("[api/checkout/cancelar]", error.message);
    return NextResponse.json({ error: "Não deu para cancelar agora. Fale com o suporte." }, { status: 500 });
  }

  // Confere o prazo aqui: a tela pode ter ficado aberta desde ontem
  const offer = refundOffer((data ?? []) as RefundablePayment[]);
  if (!offer) {
    return NextResponse.json({ error: "O prazo para receber o dinheiro de volta já terminou." }, { status: 409 });
  }

  const status = await refundPayments(user.id, offer.payments);
  if (status === "failed") {
    return NextResponse.json(
      { error: "Não conseguimos devolver agora. Fale com o suporte: o seu direito está garantido." },
      { status: 502 },
    );
  }
  return NextResponse.json({ status });
}
