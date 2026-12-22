import { parse } from 'csv-parse/sync';

export type Entry = { id: string; owner_id: string; created_at: string; slug: string; status: string };
export type Listing = Entry & {
  updated_at: string;
  images: string[];
  price: number;
  title: string;
  description: string;
  listing_expires_at: string | null;
  payment_status: string | null;
  is_paid: boolean;
};
export const labels: Record<string, string> = {
  pending: 'Em análise',
  approved: 'Publicado',
  rejected: 'Rejeitado',
  paused: 'Pausado',
  needs_renewal: 'Renovação necessária',
  expired: 'Vencido',
  sold: 'Vendido',
  rented: 'Alugado',
};
export function batches(rows: Entry[]) {
  const groups = new Map<
    string,
    { key: string; owner: string; date: string; source: string; rows: Entry[]; lines: Set<string> }
  >();
  for (const row of rows) {
    const m = /(?:-potilar-(csv|xml|portal))?-(\d{13})-(\d+)$/.exec(row.slug);
    const crm = /^[\da-f]{8}-[\da-f]{4}-8[\da-f]{3}-a/i.test(row.id) && row.slug.endsWith('-' + row.id);
    if (!crm && (!m || !(Math.abs(Date.parse(row.created_at) - Number(m[2])) < 300000))) continue;
    const source = crm
      ? 'XML automático'
      : m?.[1] === 'csv'
        ? 'Planilha'
        : m?.[1] === 'portal'
          ? 'Outro portal'
          : m?.[1] === 'xml'
            ? 'Link XML'
            : 'Origem não registrada';
    const key = [row.owner_id, row.created_at, crm ? 'crm' : m![2], source].join('/');
    const group = groups.get(key) ?? {
      key,
      owner: row.owner_id,
      date: row.created_at,
      source,
      rows: [] as Entry[],
      lines: new Set<string>(),
    };
    group.rows.push(row);
    group.lines.add(crm ? row.id : m![3]);
    groups.set(key, group);
  }
  return [...groups.values()]
    .filter(
      (g) => g.rows.length === g.lines.size && (g.source !== 'Origem não registrada' || g.rows.length > 1),
    )
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}

export type RequestData = {
  key: string;
  ids: string[];
  action: string;
  value: string;
  description: string;
  price: string;
};
type Patch = Partial<
  Pick<Listing, 'title' | 'description' | 'price' | 'images' | 'status' | 'listing_expires_at'>
>;
export type Change = { id: string; text: string; patch?: Patch };
export function template(rows: Pick<Listing, 'id' | 'images'>[]) {
  return [
    'id;referencia_wj;foto_principal;fotos_adicionais;total_fotos',
    ...rows.map((r) =>
      [r.id, '', r.images[0] || '', r.images.slice(1).join('|'), r.images.length || '']
        .map((s) => '"' + String(s).replace(/"/g, '""') + '"')
        .join(';'),
    ),
  ].join('\r\n');
}

function photos(row: Listing, value: string, total?: string): Change {
  const extra = value
    .split(/[|\r\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const s of extra) {
    let url: URL;
    try {
      url = new URL(s);
    } catch {
      throw Error('URL inválida');
    }
    if (
      !/^https?:$/.test(url.protocol) ||
      url.username ||
      url.password ||
      !url.hostname.includes('.') ||
      /^[\d.]+$/.test(url.hostname) ||
      /[\\\s]/.test(s) ||
      s.length > 2048
    )
      throw Error('URL inválida');
  }
  const images = [...new Set([...row.images, ...extra])];
  if (!extra.length || images.length > 10)
    throw Error('Informe fotos adicionais, até 10 fotos únicas no total');
  if (total && (!/^\d+$/.test(total) || Number(total) !== images.length))
    throw Error('Total de fotos divergente');
  if (images.length <= row.images.length) throw Error('Nenhuma foto nova');
  return {
    id: row.id,
    text: row.title + ' · ' + row.images.length + ' → ' + images.length + ' fotos',
    patch: { images },
  };
}

export function preview(
  input: RequestData,
  rows: Listing[],
  admin: boolean,
  slots: number,
  now = Date.now(),
): Change[] {
  const selected = new Set(input.ids);
  const allowed = new Map(rows.filter((r) => selected.has(r.id)).map((r) => [r.id, r]));
  if (!selected.size || selected.size !== allowed.size) throw Error('Seleção inválida');
  if (input.action === 'csv') {
    if (!/(?:^|[;,\t])\s*"?id"?\s*(?:[;,\t]|$)/i.test(input.value.trim().split(/\r?\n/,1)[0]))
      return [{id:'',text:'Falta a coluna id. Baixe o CSV do lote com os UUIDs da PotiLar.'}];
    const first = input.value.split(/\r?\n/, 1)[0];
    const delimiter = first.includes(';') ? ';' : first.includes('\t') ? '\t' : ',';
    const [header, ...records]: string[][] = parse(input.value, {
      delimiter,
      bom: true,
      trim: true,
      skip_empty_lines: true,
      relax_column_count: true,
    });
    const names = header?.map((s) => s.trim().toLowerCase());
    if (!names?.includes('fotos_adicionais') || new Set(names).size !== names.length || !records.length)
      throw Error('CSV inválido');
    const ids = records.map((r) => r[names.indexOf('id')]?.trim().toLowerCase() || '');
    const seen = new Set<string>();
    const repeated = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) repeated.add(id);
      seen.add(id);
    }
    return records.map((r, i) => {
      const id = ids[i],
        field = (name: string) => r[names.indexOf(name)]?.trim();
      const line =
        'Linha ' + (i + 2) + (field('referencia_wj') ? ' · ref. ' + field('referencia_wj') : '') + ' · ';
      try {
        if (r.length !== names.length) throw Error('Colunas inconsistentes');
        if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))
          throw Error('Informe o UUID interno na coluna id');
        if (repeated.has(id)) throw Error('UUID repetido');
        const row = allowed.get(id);
        if (!row) throw Error('Fora da seleção');
        if (field('foto_principal') && field('foto_principal') !== row.images[0])
          throw Error('Foto principal divergente');
        const change = photos(row, field('fotos_adicionais') || '', field('total_fotos'));
        return { ...change, text: line + change.text };
      } catch (e) {
        return { id, text: line + (e as Error).message };
      }
    });
  }
  return [...allowed.values()].map((row) => {
    const { id, title } = row;
    const patch: Patch = {};
    try {
      if (input.action === 'photos') return photos(row, input.value);
      if (input.action === 'edit') {
        if (input.value.trim()) patch.title = input.value.trim();
        if (input.description.trim()) patch.description = input.description.trim();
        if (input.price) {
          if (!/^\d{1,12}([,.]\d{1,2})?$/.test(input.price)) throw Error('Preço inválido');
          patch.price = Number(input.price.replace(',', '.'));
        }
        if (
          !Object.keys(patch).length ||
          (patch.title && (patch.title.length < 5 || patch.title.length > 120)) ||
          (patch.description && (patch.description.length < 10 || patch.description.length > 10000))
        )
          throw Error('Revise os dados');
      } else if (input.action === 'pause' && row.status === 'approved') patch.status = 'paused';
      else if (input.action === 'resume' && row.status === 'paused') {
        if (
          (row.listing_expires_at && Date.parse(row.listing_expires_at) <= now) ||
          (row.is_paid && row.payment_status !== 'confirmed') ||
          ![null, 'not_required', 'confirmed'].includes(row.payment_status)
        )
          throw Error('Confira pagamento e vencimento');
        if (!admin && !(slots-- > 0)) throw Error('Sem vagas no plano');
        patch.status = 'approved';
      } else if (input.action === 'expiry' && ['approved', 'paused'].includes(row.status)) {
        const end = Date.parse(input.value + 'T23:59:59-03:00');
        if (
          !Number.isFinite(end) ||
          end <= now ||
          (!admin && (!row.listing_expires_at || end > Date.parse(row.listing_expires_at)))
        )
          throw Error('Data fora da validade permitida');
        patch.listing_expires_at = new Date(end).toISOString();
      } else throw Error('Ação indisponível neste estado');
      return {
        id,
        text:
          title +
          ' · ' +
          (patch.status ? labels[patch.status] : patch.listing_expires_at ? input.value : 'Editar dados'),
        patch,
      };
    } catch (e) {
      return { id, text: title + ' · ' + (e as Error).message };
    }
  });
}
