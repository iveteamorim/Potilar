export function canRequestPrice(type?: string | null) {
  return type === 'corretor' || type === 'imobiliaria';
}

export function listingPrice(text: string, onRequest: boolean, type?: string | null) {
  if (onRequest) return canRequestPrice(type) ? 0 : null;
  const amount = text.trim().replace(/^R\$\s*/i, '');
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,00)?$/.test(amount)) return null;
  const price = Number(amount.replace(/,00$/, '').replaceAll('.', ''));
  return price > 0 && price <= 2147483647 ? price : null;
}
