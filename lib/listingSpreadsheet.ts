import { parse } from 'csv-parse/sync';

export const MAX_CSV_ROWS = 120;

function key(text = '') {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

const operations = new Map([
  ['venda', 'Compra'], ['compra', 'Compra'], ['a venda', 'Compra'], ['sale', 'Compra'],
  ['aluguel', 'Aluguel'], ['locacao', 'Aluguel'], ['temporada', 'Temporada']
]);
const types = ['Casa', 'Apartamento', 'Terreno', 'Kitnet/Conjugado', 'Ponto comercial'];

function numberValue(value = '') {
  const clean = value.replace(/^R\$\s*/i, '').trim();
  if (!clean) return 0;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(clean)) return Number(clean.replace(/\./g, '').replace(',', '.'));
  return /^\d+([.,]\d+)?$/.test(clean) ? Number(clean.replace(',', '.')) : NaN;
}

function readRow(cells: string[], index: number) {
  const [title, type, operation, priceText, city, neighborhood, rooms, baths, spots, area, description, photos = ''] = cells;
  const propertyType = types.find(t => key(t) === key(type)) ?? '';
  const transaction = operations.get(key(operation)) ?? '';
  const onRequest = /^sob\s+consulta$/.test(key(priceText));
  const price = onRequest ? 0 : Math.round(numberValue(priceText));
  const [bedrooms, bathrooms, parking, areaSqm] = [rooms, baths, spots, area].map(numberValue);
  const images = photos.split('|').map(url => url.trim()).filter(Boolean);
  const errors: string[] = [];
  if (cells.length < 11 || cells.length > 12) errors.push('Confira as colunas e o separador');
  if (!title || !city || !description) errors.push('Informe título, cidade e descrição');
  if (!transaction) errors.push('Use Venda, Aluguel ou Temporada');
  if (!propertyType) errors.push('Confira o tipo de imóvel');
  if (!onRequest && (!Number.isSafeInteger(price) || price <= 0)) errors.push('Informe um preço positivo ou "Sob consulta"');
  if (![bedrooms, bathrooms, parking].every(Number.isSafeInteger) || !Number.isFinite(areaSqm)) errors.push('Confira quartos, banheiros, vagas e área');
  if (images.some(image => {
    try {
      const url = new URL(image);
      return !['https:', 'http:'].includes(url.protocol) || !!url.username || !!url.password;
    } catch { return true; }
  })) errors.push('Confira os links das fotos');
  return {
    id: index + 1, errors,
    listing: { title, propertyType, transaction, price, city, neighborhood: neighborhood || null,
      bedrooms, bathrooms, parking, areaSqm: area ? areaSqm : null, description, images }
  };
}

export function parseSpreadsheet(csv: string, unlimited = false) {
  const input = csv.replace(/^\uFEFF/, '').replace(/^(?:[ ]*\r?\n)+/, '');
  const first = input.split(/\r?\n/, 1)[0].replace(/"(?:[^"]|"")*"/g, '');
  const delimiter = first.includes('\t') ? '\t' : first.split(';').length >= 11 ? ';' : ',';
  let cells: string[][];
  try {
    cells = parse(input, { delimiter, trim: true, skip_empty_lines: true, relax_column_count: true });
  } catch {
    return { rows: [], error: 'Confira as aspas e o separador da planilha.' };
  }
  if (key(cells[0]?.[0]) === 'titulo' && key(cells[0]?.[1]) === 'tipo') cells.shift();
  const rows = cells.map(readRow);
  const error = !unlimited && rows.length > MAX_CSV_ROWS ? 'Envie até 120 imóveis por vez.' :
    rows.some(row => row.errors.length) ? 'Corrija as linhas indicadas antes de importar.' : '';
  return { rows, error };
}
