import { NextResponse } from "next/server";
import { citiesOf } from "@/lib/cities";

/** GET /api/cidades/SP → ["Adamantina", "Adolfo", ...] */
export async function GET(_request: Request, { params }: { params: Promise<{ uf: string }> }) {
  const { uf } = await params;
  const cities = citiesOf(uf.toUpperCase());
  if (!cities) return NextResponse.json({ error: "Estado inválido." }, { status: 404 });

  return NextResponse.json(cities, {
    headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800" },
  });
}
