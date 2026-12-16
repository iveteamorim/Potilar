export const duplicateWindow = 60_000;
export const sources = ['home', 'mobile', 'filters', 'transaction'] as const;
export type SearchSource = (typeof sources)[number];
export type Origin = 'human' | 'automated' | 'unknown';

export function crawler(agent: string) {
  if (/googlebot|google-inspectiontool|googleother|adsbot-google|google-extended/i.test(agent))
    return 'Google';
  if (/meta-webindexer|meta-external|facebookexternalhit|facebot/i.test(agent)) return 'Meta';
  if (/bingbot|bingpreview/i.test(agent)) return 'Bing';
  if (/headless|playwright|puppeteer|selenium|lighthouse|phantomjs|cypress/i.test(agent)) return 'Automação';
  if (/bot\b|spider|crawler|slurp|curl\/|python-requests|wget\/|httpclient|scrapy|indexer/i.test(agent))
    return 'Robô';
  return '';
}

export function classify(agent: string, automated: boolean, trusted: boolean, sameSite: boolean) {
  const robot = crawler(agent);
  if (robot || automated) return { origin: 'automated', reason: robot || 'WebDriver' } as const;
  if (!trusted || !sameSite || !/Mozilla\/5/.test(agent))
    return { origin: 'unknown', reason: 'Sinais insuficientes' } as const;
  return { origin: 'human', reason: 'Interação no buscador' } as const;
}

export function searchKey(details: Record<string, string>) {
  return JSON.stringify(
    Object.entries(details)
      .filter(([k]) => k !== 'sort')
      .sort()
      .map(([k, v]) => [
        k,
        v
          .trim()
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, ''),
      ]),
  );
}

type Row = { outcome: string; search_details?: Record<string, string> | null };
export function originOf(row: Row) {
  const d = row.search_details;
  if (d?._version !== '2') return 'legacy';
  return d._origin === 'human' || d._origin === 'automated' ? d._origin : 'unknown';
}
export function summarize(rows: Row[], cities: readonly string[]) {
  const normalize = (s: string) =>
    s
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  const names = new Map(cities.map((city) => [normalize(city), city]));
  const visitors = new Set<string>();
  const places = new Map<string, { name: string; count: number; empty: number; visitors: Set<string> }>();
  const types = new Map<string, number>();
  let count = 0,
    empty = 0;
  const origins = { human: 0, automated: 0, unknown: 0, legacy: 0 };
  for (const row of rows) {
    const origin = originOf(row);
    origins[origin]++;
    if (origin !== 'human' || !['results', 'empty'].includes(row.outcome)) continue;
    const d = row.search_details!;
    count++;
    if (row.outcome === 'empty') empty++;
    const name =
      names.get(normalize(d.city || '')) || (d.city ? 'Município não reconhecido' : 'Sem município');
    const place = places.get(name) ?? { name, count: 0, empty: 0, visitors: new Set<string>() };
    place.count++;
    if (row.outcome === 'empty') place.empty++;
    if (d._visitor) {
      visitors.add(d._visitor);
      place.visitors.add(d._visitor);
    }
    places.set(name, place);
    if (d.propertyType) types.set(d.propertyType, (types.get(d.propertyType) || 0) + 1);
  }
  return {
    count,
    empty,
    origins,
    visitors: visitors.size,
    places: [...places.values()].sort((a, b) => b.count - a.count),
    types: [...types].sort((a, b) => b[1] - a[1]),
  };
}

// Temporal coincidences are evidence for inspection, never a classification rule.
export function legacyPatterns(rows: (Row & { created_at: string })[]) {
  const seconds = new Map<number, number>();
  const combinations = new Set<string>();
  let repetitions = 0;
  for (const row of rows) {
    if (originOf(row) !== 'legacy') continue;
    const second = Math.floor(Date.parse(row.created_at) / 1000);
    if (Number.isFinite(second)) seconds.set(second, (seconds.get(second) || 0) + 1);
    const key = searchKey(row.search_details || {});
    if (key === '[]') continue;
    if (combinations.has(key)) repetitions++;
    combinations.add(key);
  }
  return { repetitions, peak: Math.max(0, ...seconds.values()) };
}
