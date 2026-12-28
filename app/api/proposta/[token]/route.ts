import { after, NextResponse } from "next/server";
import { notifyProposalResponse } from "@/lib/notify";
import { PROPOSAL_TOKEN } from "@/lib/proposal";
import { getClientIp, rateLimit } from "@/lib/rate-limit";
import { createPublicClient } from "@/lib/supabase/public";

export const runtime = "nodejs";

/** POST { action: "visita" | "aceita" | "ajuste", message?: string } */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!PROPOSAL_TOKEN.test(token)) {
    return NextResponse.json({ error: "Proposta não encontrada." }, { status: 404 });
  }
  if (!rateLimit(`proposta:${getClientIp(request)}`, 30, 10 * 60_000)) {
    return NextResponse.json({ error: "Muitas tentativas. Aguarde alguns minutos." }, { status: 429 });
  }

  const body = (await request.json().catch(() => null)) as { action?: unknown; message?: unknown } | null;
  const supabase = createPublicClient();

  if (body?.action === "visita") {
    const { error } = await supabase.rpc("register_proposal_view", { p_token: token });
    if (error) console.error("[api/proposta] visita:", error.message);
    return NextResponse.json({ ok: !error });
  }

  if (body?.action !== "aceita" && body?.action !== "ajuste") {
    return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
  }

  // Caractere nulo e emoji cortado ao meio são recusados pelo banco
  const message =
    typeof body.message === "string" ? body.message.trim().slice(0, 1000).replace(/[\0\p{Cs}]/gu, "") : "";
  const { data, error } = await supabase.rpc("respond_proposal", {
    p_token: token,
    p_response: body.action,
    p_message: body.action === "ajuste" ? message : "",
  });

  if (error) {
    console.error("[api/proposta] resposta:", error.message);
    return NextResponse.json({ error: "Não deu para enviar agora. Tente de novo." }, { status: 500 });
  }
  if (data !== true) {
    return NextResponse.json(
      { error: "Esta proposta não aceita mais respostas. Fale com a empresa." },
      { status: 409 }
    );
  }
  after(() => notifyProposalResponse(token));
  return NextResponse.json({ ok: true });
}
