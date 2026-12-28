import { NextResponse } from "next/server";
import { isAIConfigured, readDocumentWithClaude } from "@/lib/ai";
import { consumeAIQuota } from "@/lib/ai-quota";
import { BILL_PROMPT, detectBillType, parseBillReading } from "@/lib/bill";
import { fetchPublicProfile } from "@/lib/profiles";
import { getClientIp, rateLimit } from "@/lib/rate-limit";
import { cleanText } from "@/lib/validation";

export const runtime = "nodejs";
export const maxDuration = 45;

/** A Vercel recusa corpos acima de 4,5 MB. A foto já chega reduzida pela tela. */
const MAX_BYTES = 4 * 1024 * 1024;
const TYPE_BY_HAND = "Não conseguimos ler a conta. Digite o valor, é rapidinho.";

/**
 * POST multipart: slug + file (foto ou PDF da conta de luz).
 * O arquivo é lido e descartado: não vai para o banco nem para os logs.
 */
export async function POST(request: Request) {
  if (!isAIConfigured()) return NextResponse.json({ error: TYPE_BY_HAND }, { status: 503 });

  if (!rateLimit(`conta:${getClientIp(request)}`, 6, 10 * 60_000)) {
    return NextResponse.json({ error: "Muitas tentativas. Digite o valor ou aguarde alguns minutos." }, { status: 429 });
  }
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES + 50_000) {
    return NextResponse.json({ error: "Arquivo grande demais. Envie uma foto ou um PDF de até 4 MB." }, { status: 413 });
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const slug = cleanText(form?.get("slug"), 60);
  if (!(file instanceof File) || !slug) return NextResponse.json({ error: "Envie a foto da conta." }, { status: 400 });
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Arquivo grande demais. Envie uma foto ou um PDF de até 4 MB." }, { status: 413 });
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectBillType(bytes);
  if (!type) return NextResponse.json({ error: "Envie uma foto (JPG ou PNG) ou o PDF da conta." }, { status: 415 });

  const profile = await fetchPublicProfile(slug);
  if (!profile?.is_active) return NextResponse.json({ error: "Simulador indisponível." }, { status: 403 });
  if (!(await consumeAIQuota(profile.id, "bill"))) {
    return NextResponse.json({ error: TYPE_BY_HAND }, { status: 429 });
  }

  const reply = await readDocumentWithClaude({
    prompt: BILL_PROMPT,
    mediaType: type,
    base64: Buffer.from(bytes).toString("base64"),
  });
  const reading = reply ? parseBillReading(reply) : null;
  if (!reading) return NextResponse.json({ error: TYPE_BY_HAND }, { status: 422 });

  return NextResponse.json(reading, { headers: { "Cache-Control": "no-store" } });
}
