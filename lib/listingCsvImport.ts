import { slugify } from '@/lib/slugify';

export type ImportRow = {
  title: string;
  propertyType: string;
  transaction: string;
  price: number;
  city: string;
  neighborhood: string | null;
  bedrooms: number;
  bathrooms: number;
  parking: number;
  areaSqm: number | null;
  description: string;
  images: string[];
};

export const ALLOWED_PROPERTY_TYPES = ['Casa', 'Apartamento', 'Terreno', 'Kitnet/Conjugado', 'Ponto comercial'];
export const ALLOWED_TRANSACTIONS = ['Compra', 'Aluguel', 'Temporada'];

export function parseCsvLine(line: string, separator: string) {
  const values: string[] = [];
  let current = '';
  let insideQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];

    if (char === '"' && next === '"') {
      current += '"';
      index += 1;
      continue;
    }

    if (char === '"') {
      insideQuotes = !insideQuotes;
      continue;
    }

    if (char === separator && !insideQuotes) {
      values.push(current.trim());
      current = '';
      continue;
    }

    current += char;
  }

  values.push(current.trim());
  return values;
}

export function parseNumber(value: string, fallback = 0) {
  const normalized = value.replace(/\./g, '').replace(',', '.').replace(/[^\d.-]/g, '');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function normalizeChoice(value: string, allowed: string[], fallback: string) {
  const normalized = slugify(value);
  return allowed.find((item) => slugify(item) === normalized) ?? fallback;
}

export function getListingCsvSeparator(firstLine: string) {
  const separators = ['\t', ';', ','];
  return separators.find(separator => parseCsvLine(firstLine, separator).length >= 5)
    ?? separators.find(separator => parseCsvLine(firstLine, separator).length > 1)
    ?? ',';
}

export function parseListingCsv(csv: string): ImportRow[] {
  const lines = csv
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const separator = getListingCsvSeparator(lines[0] ?? '');
  const rows = lines[0]?.toLowerCase().includes('titulo') ? lines.slice(1) : lines;

  return rows
    .map((line) => {
      const [
        title,
        propertyType,
        transaction,
        price,
        city,
        neighborhood,
        bedrooms,
        bathrooms,
        parking,
        areaSqm,
        description,
        images
      ] = parseCsvLine(line, separator);

      return {
        title: title?.trim(),
        propertyType: normalizeChoice(propertyType ?? '', ALLOWED_PROPERTY_TYPES, 'Casa'),
        transaction: normalizeChoice(transaction ?? '', ALLOWED_TRANSACTIONS, 'Aluguel'),
        price: Math.max(0, Math.round(parseNumber(price ?? '0'))),
        city: city?.trim(),
        neighborhood: neighborhood?.trim() || null,
        bedrooms: Math.max(0, Math.round(parseNumber(bedrooms ?? '0'))),
        bathrooms: Math.max(0, Math.round(parseNumber(bathrooms ?? '0'))),
        parking: Math.max(0, Math.round(parseNumber(parking ?? '0'))),
        areaSqm: areaSqm ? Math.max(0, parseNumber(areaSqm)) : null,
        description: description?.trim(),
        images: (images ?? '')
          .split('|')
          .map((url) => url.trim())
          .filter((url) => /^https?:\/\//i.test(url))
      };
    })
    .filter((row) => row.title && row.city && row.description);
}

