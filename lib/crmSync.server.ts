import {ownerPages} from './ownerPages.server';
import { publicContactEmail } from '@/lib/publicContactEmail';
import { cache } from 'react';
import { createHash } from 'node:crypto';
import { comparePortfolio, confirmPairs, type Links } from './crmLinks';
import { createAdminClient } from './supabase/admin';
import { getListingCapacitySnapshot } from './listingCapacity.server';
import { slugify } from './slugify';
import { downloadXml } from './crmDownload';
import { crmPatch, checkedUrl, crmId, parseCrm } from './crmXml';

const bucket = 'potilar-private-crm';
const store = () => createAdminClient().storage.from(bucket);
const path = (owner: string) => 'feeds/' + owner + '.json';
type Feed = { links?: Links; linkedOnly?: boolean; url: string; at: string; message: string; error: boolean };
async function ready(create = false) {
  const storage = createAdminClient().storage;
  const { data, error } = await storage.getBucket(bucket);
  if (data && !data.public) return true;
  if (!data && /not found/i.test(error?.message || '')) {
    if (!create) return false;
    const result = await storage.createBucket(bucket, { public: false, fileSizeLimit: 32768 });
    if (!result.error) return true;
  }
  throw Error('xml_storage');
}

async function read(owner: string): Promise<Feed | null> {
  const list = await store().list('feeds', { search: owner });
  if (list.error) throw Error('xml_storage');
  if (!list.data.some((f) => f.name === owner + '.json')) return null;
  const { data, error } = await store().download(path(owner));
  if (error) throw Error('xml_storage');
  return JSON.parse(await data.text());
}

async function write(owner: string, feed: Feed) {
  const { error } = await store().upload(path(owner), Buffer.from(JSON.stringify(feed)), {
    upsert: true,
    contentType: 'application/json',
    cacheControl: '0',
  });
  if (error) throw Error('xml_storage');
}

const manualPath = (owner: string) => 'manual/' + owner;

export const needsXmlNotice = cache(async (owner: string, type?: string | null) => {
  if (type !== 'corretor' && type !== 'imobiliaria') return false;
  try {
    if (!(await ready())) return true;
    const [feeds, manual] = await Promise.all([
      store().list('feeds', { search: owner }),
      store().list('manual', { search: owner }),
    ]);
    if (feeds.error || manual.error) return false;
    return !feeds.data.some(f => f.name === owner + '.json') && !manual.data.some(f => f.name === owner);
  } catch {
    return false;
  }
});

export async function markManual(owner: string) {
  await ready(true);
  await locked(owner, async () => {
    if (await read(owner)) return;
    const { error } = await store().upload(manualPath(owner), Buffer.from('1'), { upsert: true });
    if (error) throw Error('xml_storage');
  });
}

export async function feedSummary(owner: string) {
  if (!(await ready())) return null;
  const feed = await read(owner);
  return (
    feed && {
      linkedOnly: !!feed.linkedOnly,
      host: checkedUrl(feed.url).hostname,
      at: feed.at,
      message: feed.message,
      error: feed.error,
    }
  );
}

export async function feedOwners() {
  const owners: string[] = [];
  if (!(await ready())) return owners;
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await store().list('feeds', {
      limit: 100,
      offset,
      sortBy: { column: 'name', order: 'asc' },
    });
    if (error) throw Error('xml_storage');
    for (const entry of data)
      if (/^[a-f0-9-]{36}\.json$/.test(entry.name)) owners.push(entry.name.slice(0, -5));
    if (data.length < 100) return owners;
  }
}

async function applyFeed(owner: string, url: string, feed: Feed | null, asAdmin: boolean) {
  const db = createAdminClient();
  const { data: profile, error } = await db
    .from('profiles')
    .select('role,account_type,professional_plan,full_name,company_name,phone,email')
    .eq('id', owner)
    .single();
  if (error || !profile || (profile.role !== 'admin' && !['imobiliaria', 'corretor'].includes(profile.account_type))) throw Error('professional');
  const email = publicContactEmail(profile.email);
  const xml = await downloadXml(url);
  const rows = parseCrm(xml);
  const source = checkedUrl(url).href;
  const existing = await ownerPages((from, to) => db
    .from('listings')
    .select('id,title,location,neighborhood,price,images,status,transaction')
    .eq('owner_id', owner)
    .order('id').range(from, to));
  const byId = new Map(existing.map((row) => [row.id, row]));
  const importableSlots = asAdmin || profile.role === 'admin' ? Infinity : (await getListingCapacitySnapshot(owner, profile)).importableSlots;
  const additions = [];
  let updated = 0,
    paused = 0,
    skipped = 0;
  const changes: Array<() => Promise<void>> = [];
  for (const { code, values, removed } of rows) {
    const key = crmId(owner, source, code);
    const id = feed?.links?.[key] || key;
    const current = byId.get(id);
    if (!current) {
      if (removed || feed?.linkedOnly || feed?.links?.[key]) continue;
      // Do not assume ownership of older manual, CSV or one-off XML imports.
      const duplicate = existing.some(
        (item) =>
          slugify(item.title) === slugify(values.title) &&
          slugify(item.location) === slugify(values.location) &&
          item.transaction === values.transaction &&
          slugify(item.neighborhood || '') === slugify(values.neighborhood || ''),
      );
      if (duplicate || additions.length >= importableSlots) {
        skipped++;
        continue;
      }
      additions.push({
        ...values,
        id,
        owner_id: owner,
        slug: slugify(values.title + '-' + id),
        status: 'pending',
        publication_kind: 'free',
        payment_status: 'not_required',
        features: [],
        contact_name: profile.company_name || profile.full_name || 'Anunciante',
        contact_phone: profile.phone,
        contact_whatsapp: profile.phone,
        contact_email: email ?? null,
        contact_methods: profile.phone ? ['whatsapp'] : email ? ['email'] : [],
      });
      continue;
    }
    const patch = crmPatch(current, removed, values);
    if (!patch) continue;
    changes.push(async () => {
      const saved = await db
        .from('listings')
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq('owner_id', owner)
        .eq('id', id)
        .eq('status', current.status)
        .select('id')
        .single();
      if (saved.error) throw Error('xml_storage');
      if (removed) paused++;
      else updated++;
    });
  }
  for (let i = 0; i < changes.length; i += 6) {
    const results = await Promise.allSettled(changes.slice(i, i + 6).map((change) => change()));
    if (results.some((r) => r.status === 'rejected')) throw Error('xml_storage');
  }
  if (additions.length) {
    const inserted = await db.from('listings').insert(additions);
    if (inserted.error) throw Error('xml_storage');
  }
  return (
    additions.length +
    ' para revisão · ' +
    updated +
    ' atualizados · ' +
    paused +
    ' pausados · ' +
    skipped +
    ' ignorados por limite ou possível duplicidade'
  );
}

export async function syncOwner(owner: string, action: 'connect' | 'run' | 'disconnect', raw = '', asAdmin = false) {
  if (!(await ready(action === 'connect'))) throw Error('xml_storage');
  return locked(owner, async () => {
    const files = store();
    if (action === 'disconnect') {
      if ((await files.remove([path(owner), manualPath(owner)])).error) throw Error('xml_storage');
      return;
    }
    const current = await read(owner);
    if (action === 'connect' && current) throw Error('xml_busy');
    const url = current?.url || raw;
    if (!url) throw Error('xml_url');
    checkedUrl(url);
    const at = new Date().toISOString();
    let message: string;
    try {
      message = await applyFeed(owner, url, current, asAdmin);
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      const issue = ['xml_id', 'xml_size', 'xml_url', 'xml_storage', 'xml_empty', 'professional'].includes(
        code,
      )
        ? code
        : 'xml_invalid';
      if (current) await write(owner, { ...current, url, at, message: issue, error: true });
      throw Error(issue);
    }
    await write(owner, { ...current, url, at, message, error: false });
  });
}
async function locked<T>(owner: string, work: () => Promise<T>) {
  const files = store();
  const lock = 'locks/' + owner;
  const acquire = () => files.upload(lock, Buffer.from('1'), { upsert: false });
  if ((await acquire()).error) {
    const result = await files.list('locks', { search: owner });
    const old = result.data?.find((f) => f.name === owner);
    if (!old?.created_at || Date.now() - Date.parse(old.created_at) < 600000) throw Error('xml_busy');
    await files.remove([lock]);
    if ((await acquire()).error) throw Error('xml_busy');
  }
  try {
    return await work();
  } finally {
    await files.remove([lock]);
  }
}

async function compare(owner: string, raw: string, feed: Feed | null) {
  const db = createAdminClient();
  const profile = await db.from('profiles').select('account_type').eq('id', owner).single();
  if (!['corretor', 'imobiliaria'].includes(profile.data?.account_type)) throw Error('profile');
  const url = checkedUrl(feed?.url || raw).href;
  const entries = parseCrm(await downloadXml(url)).map((row) => ({
    ...row,
    key: crmId(owner, url, row.code),
  }));
  const data = await ownerPages((from, to) => db
    .from('listings')
    .select('id,title,location,neighborhood,property_type,transaction,price,area_sqm,bedrooms,images,status')
    .eq('owner_id', owner)

    .order('id').range(from, to));
  const links = feed?.links || {};
  const digest = createHash('sha256')
    .update(JSON.stringify([owner, url, !!feed, links, entries, data]))
    .digest('hex');
  return {
    ...comparePortfolio(data, entries, links),
    digest,
    host: new URL(url).hostname,
    linkedOnly: feed?.linkedOnly ?? !feed,
  };
}
export async function previewLinks(owner: string, url: string) {
  return compare(owner, url, (await ready()) ? await read(owner) : null);
}
export async function saveLinks(owner: string, raw: string, digest: string, pairs: [string, string][]) {
  await ready(true);
  return locked(owner, async () => {
    const feed = await read(owner);
    const view = await compare(owner, raw, feed);
    if (view.digest !== digest) throw Error('stale');
    const links = confirmPairs(view, pairs, feed?.links || {});
    const url = feed?.url || checkedUrl(raw).href;
    await write(owner, {
      url,
      linkedOnly: view.linkedOnly,
      links,
      at: new Date().toISOString(),
      error: false,
      message: pairs.length + ' vínculo(s) confirmado(s). Atualização na próxima sincronização.',
    });
  });
}

export async function withImportLock<T>(owner:string, work:()=>Promise<T>) {
  await ready(true);
  return locked(owner, work);
}
