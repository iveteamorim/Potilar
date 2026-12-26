type Home = {
  title: string;
  location: string;
  neighborhood: string | null;
  property_type: string;
  transaction: string;
  price: number;
  area_sqm: number | null;
  bedrooms: number | null;
  images: string[];
};
type Listing = Home & { id: string; status: string };
type Entry = { key: string; code: string; removed: boolean; values: Home };
export type Links = Record<string, string>;
const clean = (s: string | null) =>
  (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
function rank(a: Home, b: Home) {
  if (clean(a.location) !== clean(b.location)) return 0;
  let points = 0;
  if (clean(a.title) && clean(a.title) === clean(b.title)) points += 6;
  if (a.neighborhood && clean(a.neighborhood) === clean(b.neighborhood)) points += 2;
  if (a.area_sqm && Number(a.area_sqm) === b.area_sqm) points += 2;
  if (a.price && Number(a.price) === b.price) points += 2;
  if (a.bedrooms && a.bedrooms === b.bedrooms) points++;
  if (a.property_type === b.property_type && a.transaction === b.transaction) points++;
  if (a.images?.some((photo) => b.images.includes(photo))) points += 6;
  return points;
}
function describe(home: Home) {
  return [
    home.title,
    home.location,
    home.neighborhood,
    home.transaction,
    home.area_sqm && home.area_sqm + ' m²',
    home.price && 'R$ ' + Number(home.price).toLocaleString('pt-BR'),
  ]
    .filter(Boolean)
    .join(' · ');
}
export function comparePortfolio(listings: Listing[], entries: Entry[], links: Links) {
  const taken = new Set([...Object.values(links), ...entries.map((e) => e.key)]);
  const options = entries.filter((e) => !links[e.key] && !listings.some((l) => l.id === e.key));
  const homes = listings.filter((l) => !taken.has(l.id) && ['approved', 'pending'].includes(l.status));
  return {
    options: options.map((e) => ({
      key: e.key,
      label: e.code + ' · ' + (e.removed ? 'PAUSAR · ' : '') + describe(e.values),
      removed: e.removed,
      photos: e.values.images.length,
    })),
    homes: homes.map((home) => {
      const matches = options
        .map((e) => ({ key: e.key, score: rank(home, e.values) }))
        .filter((e) => e.score >= 6)
        .sort((a, b) => b.score - a.score);
      return {
        id: home.id,
        label: describe(home),
        photos: home.images?.length || 0,
        suggestions: matches.slice(0, 4).map((e) => e.key),
      };
    }),
    linked: listings.filter((l) => taken.has(l.id)).length,
  };
}
export function confirmPairs(
  view: ReturnType<typeof comparePortfolio>,
  pairs: [string, string][],
  links: Links,
) {
  const result = { ...links };
  const used = new Set(Object.values(links));
  if (!pairs.length) throw Error('empty');
  for (const [id, key] of pairs) {
    if (
      used.has(id) ||
      result[key] ||
      !view.homes.some((h) => h.id === id) ||
      !view.options.some((o) => o.key === key)
    )
      throw Error('invalid');
    result[key] = id;
    used.add(id);
  }
  return result;
}
