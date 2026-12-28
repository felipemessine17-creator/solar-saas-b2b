import { NextResponse } from "next/server";
import { findCity } from "@/lib/cities";
import { getClientIp, rateLimit } from "@/lib/rate-limit";
import { cityGeneration } from "@/lib/sun";

/** GET /api/sol?uf=SP&cidade=Santos → { generation: 105 } ou { generation: null } */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const uf = (params.get("uf") ?? "").toUpperCase();
  const city = findCity(uf, params.get("cidade") ?? "");
  if (!city) return NextResponse.json({ error: "Cidade inválida." }, { status: 400 });
  if (!rateLimit(`sol:${getClientIp(request)}`, 60, 10 * 60_000)) {
    return NextResponse.json({ generation: null }, { status: 429 });
  }

  const generation = await cityGeneration(uf, city);
  return NextResponse.json(
    { generation },
    { headers: { "Cache-Control": generation ? "public, max-age=86400, s-maxage=2592000" : "no-store" } }
  );
}
