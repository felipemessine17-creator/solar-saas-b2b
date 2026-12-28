import { AUTO_GENERATION } from "./solar";
import data from "./sun-cells.json";
import { citiesOf } from "./cities";

/**
 * Sol de cada cidade, para o cálculo não usar a mesma geração no Brasil inteiro.
 *
 * Fonte: NASA POWER (https://power.larc.nasa.gov), licença CC BY 4.0. A média de
 * longo prazo vem em células de 1 grau, então cidades vizinhas compartilham o
 * mesmo valor e as 5.571 cidades precisam de só 554 consultas.
 * Use só no servidor.
 */
const { cells, ...BY_UF } = data as unknown as { cells: [number, number][] } & Record<string, number[]>;

/** Parte da energia do sol que vira energia útil, já com as perdas do sistema. */
const SYSTEM_EFFICIENCY = 0.75;
const DAYS_PER_MONTH = 365 / 12;
const HALF_YEAR_SECONDS = 60 * 60 * 24 * 180;

const known = new Map<number, number>();

function cellOf(uf: string, city: string): number | null {
  const index = citiesOf(uf)?.indexOf(city) ?? -1;
  return index >= 0 ? (BY_UF[uf]?.[index] ?? null) : null;
}

/** kWh por kWp por mês na cidade, ou null se a consulta falhar. */
export async function cityGeneration(uf: string, city: string): Promise<number | null> {
  const cell = cellOf(uf, city);
  if (cell === null) return null;
  const cached = known.get(cell);
  if (cached) return cached;

  const [latitude, longitude] = cells[cell];
  const url =
    "https://power.larc.nasa.gov/api/temporal/climatology/point" +
    `?parameters=ALLSKY_SFC_SW_DWN&community=RE&latitude=${latitude}&longitude=${longitude}&format=JSON`;
  try {
    const res = await fetch(url, { next: { revalidate: HALF_YEAR_SECONDS }, signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as { properties?: { parameter?: { ALLSKY_SFC_SW_DWN?: { ANN?: unknown } } } };
    const sun = Number(json.properties?.parameter?.ALLSKY_SFC_SW_DWN?.ANN); // kWh/m² por dia
    // No Brasil fica entre 3,5 e 6,5. Fora disso é falha da fonte (ela usa -999)
    if (!(sun > 3 && sun < 7.5)) throw new Error(`valor fora do esperado: ${sun}`);
    const generation = Math.round(sun * DAYS_PER_MONTH * SYSTEM_EFFICIENCY);
    known.set(cell, generation);
    return generation;
  } catch (error) {
    console.warn(`[sol] ${city}/${uf}:`, error instanceof Error ? error.message : error);
    return null;
  }
}

/** Devolve o perfil com a geração da cidade, a menos que a empresa use um número próprio. */
export async function withCitySun<T extends { generation_kwh_per_kwp: number }>(
  profile: T,
  uf: string,
  city: string
): Promise<T> {
  if (Number(profile.generation_kwh_per_kwp) !== AUTO_GENERATION) return profile;
  const generation = await cityGeneration(uf, city);
  return generation ? { ...profile, generation_kwh_per_kwp: generation } : profile;
}
