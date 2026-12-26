import { SaxesParser } from 'saxes';
import { createHash } from 'node:crypto';
import ipaddr from 'ipaddr.js';

export function publicHost(host: string) {
  const name = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (ipaddr.isValid(name)) return ipaddr.parse(name).range() === 'unicast' && !name.includes(':');
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(name) && !/\.(localhost|local|internal)$/.test(name);
}

export function checkedUrl(raw: string) {
  const url = new URL(raw);
  if (
    !['https:', 'http:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.port ||
    !publicHost(url.hostname) ||
    raw.length > 4096
  )
    throw Error('xml_url');
  return url;
}

function norm(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}
function number(raw: string) {
  const value = raw.replace(/^R\$\s*/, '').replace(/\s/g, '');
  if (!/^[\d.,]+$/.test(value)) return 0;
  const n = Number(
    value.includes(',')
      ? value.replace(/\./g, '').replace(',', '.')
      : value.replace(/\.(?=\d{3}(?:\.|$))/g, ''),
  );
  return Number.isFinite(n) ? n : 0;
}

type Fields = Map<string, string>;
function record(fields: Fields, images: string[]) {
  const get = (...keys: string[]) => keys.map((k) => fields.get(k)).find(Boolean) || '';
  const code = get('listingid', 'codigoimovel', 'codigo', 'referencia', 'reference', 'id', 'guid');
  const status = norm(get('status', 'situacao', 'listingstatus', 'statusimovel', 'situacaoimovel'));
  const removed =
    /^(vendid[oa]|alugad[oa]|locad[oa]|inativ[oa]|retirad[oa]|sold|rented|inactive|removed|unavailable|indisponivel)$/.test(
      status,
    );
  const city = get('cidade', 'city', 'localidade');
  const kind = norm(get('propertytype', 'tipoimovel', 'tipo', 'type', 'categoria'));
  const property_type = /apartment|apartamento|apto/.test(kind)
    ? 'Apartamento'
    : /terreno|land|lote/.test(kind)
      ? 'Terreno'
      : /kitnet|studio/.test(kind)
        ? 'Kitnet/Conjugado'
        : /commercial|comercial|loja|sala/.test(kind)
          ? 'Ponto comercial'
          : 'Casa';
  const deal = norm(get('transactiontype', 'finalidade', 'operacao', 'transaction'));
  const transaction = /temporada/.test(deal)
    ? 'Temporada'
    : /venda|sale|compra/.test(deal)
      ? 'Compra'
      : /alug|rent|locac/.test(deal) || fields.has('rentalprice')
        ? 'Aluguel'
        : 'Compra';
  const rawPrice = get(
    ...(transaction === 'Compra' ? ['listprice', 'valorvenda'] : ['rentalprice', 'valoraluguel', 'valorlocacao']),
    'price', 'valor', 'preco',
  );
  const price = Math.round(number(rawPrice));
  const onRequest = /^(?:(?:preco|valor) )?(?:sob consulta|a consultar|consulte|on request)$/.test(norm(rawPrice))
    || /^(?:R\$\s*)?0+(?:[.,]0+)?$/i.test(rawPrice);
  const count = (...keys: string[]) => {
    const raw = get(...keys);
    return /^\d+(?:[.,]0+)?$/.test(raw) ? number(raw) : null;
  };
  const title = get('title', 'titulo') || property_type + ' em ' + city;
  return {
    code,
    removed,
    validPrice: onRequest || (price > 0 && price <= 2147483647),
    values: {
      title,
      price,
      images: [...new Set(images)].slice(0, 15),
      location: city,
      property_type,
      transaction,
      description: get('description', 'descricao') || title,
      neighborhood: get('neighborhood', 'bairro') || null,
      bedrooms: count('bedrooms', 'quartos', 'dormitorios'),
      bathrooms: count('bathrooms', 'banheiros'),
      parking: count('garage', 'garagem', 'vagas', 'parkingspaces', 'parking'),
      area_sqm: number(get('livingarea', 'areautil', 'area')) || null,
    },
  };
}

export function parseCrm(xml: string, mode: 'sync' | 'once' = 'sync') {
  const parser = new SaxesParser();
  const stack: string[] = [];
  const records: ReturnType<typeof record>[] = [];
  const codes = new Set<string>();
  let fields: Fields = new Map(),
    images: string[] = [],
    depth = 0,
    text = '';
  parser.on('doctype', () => {
    throw Error('xml_invalid');
  });
  parser.on('opentag', (tag) => {
    const key = norm(tag.name.split(':').pop()!);
    stack.push(key);
    if (stack.length > 64) throw Error('xml_invalid');
    text = '';
    if (!depth && /^(listing|imovel|property|item|ad|anuncio)$/.test(key)) {
      depth = stack.length;
      fields = new Map();
      images = [];
      if (tag.attributes.id) fields.set('id', String(tag.attributes.id));
    }
  });
  parser.on('text', (part) => {
    text += part;
  });
  parser.on('cdata', (part) => {
    text += part;
  });
  parser.on('closetag', () => {
    const key = stack.pop()!;
    const value = text.trim();
    text = '';
    if (!depth) return;
    if (stack.length < depth) {
      const row = record(fields, images);
      if (mode === 'sync' && (!row.code || row.code.length > 180 || codes.has(row.code))) throw Error('xml_id');
      codes.add(row.code);
      if (!row.removed && (!row.values.location || !row.validPrice)) throw Error('xml_invalid');
      records.push(row);
      depth = 0;
    } else if (value) {
      if (
        /^(image|imagem|foto|photo|urlarquivo|urlfoto|item|url)$/.test(key) &&
        (key !== 'url' ||
          stack.some((k) => /foto|image|media|photo/.test(k)) ||
          /\.(jpg|jpeg|webp|png)(\?|$)/i.test(value)) &&
        /^https?:\/\//i.test(value)
      )
        images.push(checkedUrl(value).href);
      if (
        (!['id', 'codigo', 'status', 'situacao'].includes(key) || stack.length === depth) &&
        !fields.has(key)
      )
        fields.set(key, value);
    }
  });
  parser.write(xml).close();
  if (!records.length) throw Error('xml_empty');
  return records;
}

export function xmlReview(xml: string, url: string, mode: 'once' | 'sync', owner: string) {
  const rows = parseCrm(xml, mode);
  const active = rows.filter(row => !row.removed);
  const digest = createHash('sha256')
    .update(JSON.stringify([owner, checkedUrl(url).href, mode]))
    .update(JSON.stringify(rows)).digest('hex');
  return {
    rows, active,
    summary: {
      digest, total: rows.length, inactive: rows.length - active.length,
      onRequest: active.filter(row => row.values.price === 0).length,
      noPhotos: active.filter(row => !row.values.images.length).length,
      sample: active.slice(0, 5).map(({values: v}) => ({
        title: v.title.slice(0, 120), city: v.location.slice(0, 70), price: v.price,
        bedrooms: v.bedrooms, bathrooms: v.bathrooms, photos: v.images.length,
      })),
    },
  };
}

// Stable, owner- and feed-scoped UUID even after a timeout between insertion and saving the report.
export function crmId(owner: string, source: string, code: string) {
  const h = createHash('sha256')
    .update(JSON.stringify([owner, source, code]))
    .digest('hex');
  return [h.slice(0, 8), h.slice(8, 12), '8' + h.slice(13, 16), 'a' + h.slice(17, 20), h.slice(20, 32)].join(
    '-',
  );
}

export function crmPatch(
  current: { status: string; price: number; images: string[] },
  removed: boolean,
  values: { price: number; images: string[] },
) {
  if (!['approved', 'pending'].includes(current.status)) return null;
  if (removed) return { status: 'paused' };
  const photos = values.images.length && JSON.stringify(values.images) !== JSON.stringify(current.images);
  if (!photos && Number(current.price) === values.price) return null;
  return { price: values.price, ...(photos ? { images: values.images } : {}) };
}
