import data from "./cities-data.json";
import { cityKey } from "./city-search";

/**
 * Municípios brasileiros por estado (códigos do IBGE, 5.571 nomes, incluindo
 * Brasília e Fernando de Noronha). Use só no servidor: a lista é grande para o
 * navegador, que busca apenas o estado escolhido em /api/cidades/[uf].
 */
const CITIES = data as Record<string, string[]>;

export function citiesOf(uf: string): string[] | null {
  return Object.hasOwn(CITIES, uf) ? CITIES[uf] : null;
}

const indexes = new Map<string, Map<string, string>>();

/** Devolve o nome oficial da cidade, ou null se ela não existir no estado. */
export function findCity(uf: string, name: string): string | null {
  const cities = citiesOf(uf);
  if (!cities) return null;

  let index = indexes.get(uf);
  if (!index) {
    index = new Map(cities.map((city) => [cityKey(city), city]));
    indexes.set(uf, index);
  }
  return index.get(cityKey(name)) ?? null;
}
