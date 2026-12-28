/** Compara nomes ignorando acento, maiúscula, apóstrofo e hífen. */
export function cityKey(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’`´]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\bd (?=[aeiou])/g, "d") // "olho d agua" = "Olho d'Água"
    .trim();
}

/** Primeiro as que começam com o texto; depois as que têm uma palavra que começa com ele. */
export function searchCities(cities: string[], query: string, limit = 8): string[] {
  const q = cityKey(query);
  if (!q) return cities.slice(0, limit);
  const starts: string[] = [];
  const inside: string[] = [];
  for (const city of cities) {
    const key = cityKey(city);
    if (key.startsWith(q)) starts.push(city);
    else if (key.includes(` ${q}`)) inside.push(city);
  }
  // Nome idêntico vem primeiro, mesmo com muitos parecidos
  starts.sort((a, b) => Number(cityKey(b) === q) - Number(cityKey(a) === q));
  return [...starts, ...inside].slice(0, limit);
}
