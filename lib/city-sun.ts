const asked = new Map<string, Promise<number | null>>();

/** Geração da cidade (kWh por kWp ao mês), pelo navegador. null = usar o valor de reserva. */
export function fetchCityGeneration(uf: string, city: string): Promise<number | null> {
  const key = `${uf}/${city}`;
  let request = asked.get(key);
  if (!request) {
    request = fetch(`/api/sol?uf=${uf}&cidade=${encodeURIComponent(city)}`, { signal: AbortSignal.timeout(7000) })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { generation?: number | null } | null) => data?.generation ?? null)
      .catch(() => null);
    asked.set(key, request);
    // Falhou: a próxima tentativa consulta de novo
    void request.then((g) => g === null && asked.delete(key));
  }
  return request;
}
