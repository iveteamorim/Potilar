import { FREE_PHOTO_LIMIT } from './photoLimits';

export function parseBrokerPortfolio(raw: string) {
  if (raw.length > 800_000) throw new Error('Arquivo muito grande.');
  const batch = JSON.parse(raw);
  const slug = String(batch.slug ?? '');
  const name = String(batch.displayName ?? '').trim();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80 || !name || name.length > 120) {
    throw new Error('Nome ou endereço da vitrine inválido.');
  }
  const creci = String(batch.creci ?? '').trim();
  if (creci && !/^[a-zA-Z0-9/ -]{3,24}$/.test(creci)) throw new Error('CRECI inv?lido.');
  const photoUrl = String(batch.photoUrl ?? '').trim() || null;
  if (photoUrl) {
    const url = new URL(photoUrl);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || !url.hostname.includes('.')) {
      throw new Error('URL da foto inválida.');
    }
  }
  const catalog = String(batch.catalog ?? '');
  if (!/^https:\/\/wimobr\.com\/c\/[a-z0-9-]+$/.test(catalog)) throw new Error('Catálogo WimoBr inválido.');
  if (!Array.isArray(batch.drafts) || !batch.drafts.length || batch.drafts.length > 120) {
    throw new Error('O lote deve conter entre 1 e 120 fichas.');
  }
  const seen = new Set<string>();
  const types = ['Casa', 'Terreno', 'Apartamento', 'Kitnet/Conjugado', 'Ponto comercial'];
  const transactions = ['Compra', 'Aluguel', 'Temporada'];
  const rows = (batch.drafts as unknown[]).map((draft: any, index: number) => {
    const row = draft?.listing;
    const sourceUrl = String(draft?.sourceUrl ?? '');
    if (!row || !/^https:\/\/wimobr\.com\/imovel\/[a-zA-Z0-9-]+$/.test(sourceUrl) || seen.has(sourceUrl)
      || !types.includes(row.propertyType) || !transactions.includes(row.transaction)
      || !Number.isInteger(row.price) || row.price <= 0 || row.price > 2147483647
      || !['title', 'city', 'description'].every(field => typeof row[field] === 'string' && row[field].trim())
      || !Array.isArray(row.images)) {
      throw new Error('Ficha inválida ou duplicada na linha ' + (index + 1) + '.');
    }
    seen.add(sourceUrl);
    const notes = Array.isArray(batch.issues)
      ? batch.issues.filter((issue: any) => issue?.row === index + 1)
        .flatMap((issue: any) => Array.isArray(issue.warnings) ? issue.warnings.filter((warning: unknown) => typeof warning === 'string') : [])
      : [];
    const photos = row.images.filter((url: unknown) => typeof url === 'string' && /^https:\/\//i.test(url));
    const images = photos.slice(0, FREE_PHOTO_LIMIT);
    if (images.length < row.images.length) {
      notes.push((row.images.length - images.length) + ' foto(s) ficarão fora por endereço inválido ou pelo limite de ' + FREE_PHOTO_LIMIT + '.');
    }
    const count = (value: unknown) => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 2147483647 ? value : 0;
    return {
      sourceUrl, notes, title: row.title.trim(), city: row.city.trim(), propertyType: row.propertyType,
      transaction: row.transaction, price: row.price, bedrooms: count(row.bedrooms),
      bathrooms: count(row.bathrooms), parking: count(row.parking),
      areaSqm: typeof row.areaSqm === 'number' && Number.isFinite(row.areaSqm) && row.areaSqm > 0 ? row.areaSqm : null,
      neighborhood: typeof row.neighborhood === 'string' ? row.neighborhood.trim() || null : null,
      description: row.description.replace(/https?:\/\/(?:www\.)?wimobr\.com\b[^\s<]*/gi, '').trim(),
      images
    };
  });
  return { slug, name, catalog, creci, photoUrl, rows };
}
