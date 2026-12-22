import { randomUUID } from 'node:crypto';
import { createAdminClient } from './supabase/admin';
import { ownerPages } from './ownerPages.server';
import { ready, store } from './importLock.server';
import { eligible, type Courtesy } from './portfolioCourtesy';
import { batches, type Entry } from './importBatches';
const folder = 'welcome-v1';

export async function readCourtesy(owner: string): Promise<Courtesy | null> {
  if (!(await ready())) return null;
  const list = await store().list(folder, { search: owner });
  if (list.error) throw list.error;
  if (!list.data.some((f) => f.name === owner + '.json')) return null;
  const file = await store().download(folder + '/' + owner + '.json');
  if (file.error) throw file.error;
  const grant: Courtesy = JSON.parse(await file.data.text());
  if (!Number.isFinite(Date.parse(grant.created)) || (grant.end && !Number.isFinite(Date.parse(grant.end))))
    throw Error('Cortesia inválida');
  return grant;
}
export async function saveCourtesy(owner: string, grant: Courtesy, create = false) {
  const { error } = await store().upload(folder + '/' + owner + '.json', Buffer.from(JSON.stringify(grant)), {
    upsert: !create,
    cacheControl: '0',
    contentType: 'application/json',
  });
  if (error) throw error;
}
export async function courtesyOwners() {
  const owners: string[] = [];
  if (!(await ready())) return owners;
  for (let offset = 0; ; offset += 100) {
    const files = await store().list(folder, {
      offset,
      limit: 100,
      sortBy: { column: 'name', order: 'asc' },
    });
    if (files.error) throw files.error;
    for (const f of files.data) if (/^[a-f0-9-]{36}\.json$/.test(f.name)) owners.push(f.name.slice(0, -5));
    if (files.data.length < 100) return owners;
  }
}

// Immutable ID pages stay below the private bucket's 32 KiB object limit.
export async function enroll(owner: string, grant: Courtesy, ids: string[]) {
  if (ids.length <= 5 || new Set(ids).size !== ids.length) throw Error('Lote inválido');
  const prefix = 'welcome-members/' + owner + '/' + randomUUID();
  for (let i = 0; i < ids.length; i += 600) {
    const file = await store().upload(
      prefix + '-' + i + '.json',
      Buffer.from(JSON.stringify(ids.slice(i, i + 600))),
      { upsert: false, contentType: 'application/json' },
    );
    if (file.error) throw file.error;
  }
  grant.members = prefix + ':' + ids.length;
  await saveCourtesy(owner, grant, true);
}
export async function memberIds(grant: Courtesy) {
  if (!grant.members) throw Error('Lote incompleto');
  const [prefix, count] = grant.members.split(':');
  const ids = new Set<string>();
  for (let i = 0; i < Number(count); i += 600) {
    const file = await store().download(prefix + '-' + i + '.json');
    if (file.error) throw file.error;
    for (const id of JSON.parse(await file.data.text())) ids.add(id);
  }
  if (ids.size !== Number(count)) throw Error('Lote incompleto');
  return ids;
}

// Called under the same per-owner lock as the insert. Never retry a committed insert.
export async function registerImport(
  owner: string,
  account: string,
  admin: boolean,
  count: number,
  existing: Entry[],
  created: string,
) {
  if (
    !eligible(
      admin,
      account,
      count,
      batches(existing).some((g) => g.rows.length > 5),
    )
  )
    return;
  try {
    if (await readCourtesy(owner)) return;
    const db = createAdminClient();
    const rows = await ownerPages((from, to) =>
      db
        .from('listings')
        .select('id')
        .eq('owner_id', owner)
        .eq('created_at', created)
        .order('id')
        .range(from, to),
    );
    if (rows.length !== count) throw Error('Lote incompleto');
    await enroll(
      owner,
      { created, end: null, preferred: [] },
      rows.map((r) => r.id),
    );
  } catch (error) {
    console.error('Falha ao registrar cortesia. Confira o histórico de importações.', owner, error);
  }
}
