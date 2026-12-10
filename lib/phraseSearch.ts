import { cities } from '@/data/cities';

const propertyTypes = [
  ['Ponto comercial', /\bpontos? comercia(?:l|is)\b/],
  ['Kitnet/Conjugado', /\b(?:kitnets?|conjugados?)\b/],
  ['Apartamento', /\bapartamentos?\b/],
  ['Terreno', /\bterrenos?\b/],
  ['Casa', /\bcasas?\b/]
] as const;

function normalize(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

const cityPatterns = cities
  .map((name) => ({ name, normalized: normalize(name) }))
  .sort((a, b) => b.normalized.length - a.normalized.length)
  .map(({ name, normalized }) => ({
    name,
    pattern: new RegExp(`\\b${normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`)
  }));

export function getPhraseSearchParams(phrase: string, transaction: string) {
  const params = new URLSearchParams({ transaction });
  let text = normalize(phrase);

  const bedrooms = text.match(/\b(\d+)\s*(?:quartos?|dormitorios?)\b/);
  if (bedrooms) {
    params.set('bedrooms', bedrooms[1]);
    text = text.replace(bedrooms[0], ' ');
  }

  const price = text.match(/(?:\b(?:ate|por)\s+|\br\$\s*)(?:r\$\s*)?(\d+(?:\.\d{3})*(?:,\d+)?)(?:\s*(milhao|milhoes|mil)\b)?/)
    ?? text.match(/\b(\d+(?:\.\d{3})*(?:,\d+)?)\s*(milhao|milhoes|mil)\b/)
    ?? text.match(/\b(\d{1,3}(?:\.\d{3})+|\d{4,})(?:,\d+)?\b/);
  if (price) {
    const multiplier = price[2] === 'mil' ? 1000 : price[2] ? 1000000 : 1;
    const amount = Number(price[1].replace(/\./g, '').replace(',', '.')) * multiplier;
    if (Number.isFinite(amount) && amount > 0) params.set('maxPrice', String(amount));
    text = text.replace(price[0], ' ');
  }

  const type = propertyTypes.find(([, pattern]) => pattern.test(text));
  if (type) {
    params.set('propertyType', type[0]);
    text = text.replace(type[1], ' ');
  }

  // The beach name can match a neighborhood without requiring "praia" in the listing.
  text = text.replace(/\bpraia\s+(?:de|da|do)\s+(?=[a-z])/g, ' ');

  const city = cityPatterns.find(({ pattern }) => pattern.test(text));
  if (city) {
    params.set('city', city.name);
    text = text.replace(city.pattern, ' ');
  }

  const keywords = text.match(/[a-z0-9]+/g)?.filter((word) => !/^(?:a|as|o|os|um|uma|de|da|do|das|dos|em|no|na|com|e|imovel|imoveis|quero|procuro|perto)$/.test(word));
  if (keywords?.length) params.set('q', keywords.join(' '));
  return params;
}
