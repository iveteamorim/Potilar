type Params = Record<string, string | string[] | undefined>;
const flags = {
  petFriendly: 'Aceita pets', furnished: 'Mobiliado',
  condoIncluded: 'Condomínio incluído', virtualTour: 'Tour virtual'
};
const numbers = ['minPrice', 'maxPrice', 'bedrooms', 'bathrooms', 'parking', 'minArea'];

export function cleanSearchText(value: unknown) {
  if (typeof value !== 'string') return '';
  return value.replace(/\S+@\S+/g, '[oculto]')
    .replace(/\+?\d(?:[ ()./-]*\d){7,}/g, '[oculto]')
    .replace(/\s+/g, ' ').trim().slice(0, 250);
}

export function searchDetails(params: Params) {
  const details: Record<string, string> = {};
  const phrase = params.searchMode === 'phrase' ? cleanSearchText(params.searchText) : '';
  if (phrase) details.searchText = phrase;
  for (const key of ['q', 'city', 'neighborhood', 'community', 'code', 'transaction', 'propertyType', 'saleMode']) {
    const value = cleanSearchText(params[key]);
    if (value && !(key === 'q' && phrase)) details[key] = value;
  }
  for (const key of numbers) {
    const value = params[key];
    if (typeof value === 'string' && /^\d{1,12}([.]\d{1,2})?$/.test(value) && Number(value) > 0) {
      details[key] = String(Number(value));
    }
  }
  for (const key of Object.keys(flags)) if (params[key] === '1') details[key] = '1';
  if (params.sort === 'price-asc' || params.sort === 'price-desc') details.sort = params.sort;
  return details;
}

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0 });
export function describeSearch(d: Record<string, string>) {
  const filters = [d.transaction, d.propertyType, d.city, d.neighborhood, d.community, d.code, d.saleMode];
  if (d.minPrice) filters.push('A partir de ' + money.format(Number(d.minPrice)));
  if (d.maxPrice) filters.push('Até ' + money.format(Number(d.maxPrice)));
  if (d.bedrooms) filters.push(d.bedrooms + '+ quartos');
  if (d.bathrooms) filters.push(d.bathrooms + '+ banheiros');
  if (d.parking) filters.push(d.parking + '+ vagas');
  if (d.minArea) filters.push(d.minArea + '+ m²');
  for (const [key, label] of Object.entries(flags)) if (d[key] === '1') filters.push(label);
  if (d.sort) filters.push(d.sort === 'price-asc' ? 'Menor preço' : 'Maior preço');
  return filters.filter(Boolean).join(' · ');
}
