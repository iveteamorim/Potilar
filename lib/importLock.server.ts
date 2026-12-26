import { createAdminClient } from './supabase/admin';
const bucket = 'potilar-private-crm';
export const store = () => createAdminClient().storage.from(bucket);
export async function ready(create = false) {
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

export async function locked<T>(owner: string, work: () => Promise<T>) {
  const files = store();
  const lock = 'locks/' + owner;
  const acquire = () => files.upload(lock, '1', { upsert: false, contentType: 'text/plain' });
  async function inspect() {
    const result = await files.list('locks', { search: owner });
    if (result.error) throw Error('xml_storage');
    return result.data.find((f) => f.name === owner);
  }
  async function release(id: string) {
    if (!id) throw Error('xml_storage');
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt) await new Promise(resolve => setTimeout(resolve, 200 * attempt));
      try {
        // A timed-out DELETE may already have succeeded. Never retry against a replacement.
        const current = await inspect();
        if (!current || current.id !== id) return;
        const removed = await files.remove([lock]);
        if (!removed.error && (await inspect())?.id !== id) return;
      } catch {
        // Recheck the object before trying again, including after transport errors.
      }
    }
    throw Error('xml_lock_cleanup');
  }
  let acquired = await acquire();
  if (acquired.error) {
    const old = await inspect();
    if (!old?.id) throw Error('xml_storage');
    const created = Date.parse(old.created_at ?? '');
    if (!Number.isFinite(created) || Date.now() - created < 600000) throw Error('xml_busy');
    await release(old.id);
    acquired = await acquire();
    if (acquired.error) throw Error((await inspect()) ? 'xml_busy' : 'xml_storage');
  }
  const id = acquired.data.id;
  if (!id) throw Error('xml_storage');
  try {
    return await work();
  } finally {
    // Do not turn a committed import into a failed one that the caller may resubmit.
    await release(id).catch(() => console.error('xml_lock_cleanup'));
  }
}

export async function withImportLock<T>(owner: string, work: () => Promise<T>) {
  await ready(true);
  return locked(owner, work);
}
