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

export async function withImportLock<T>(owner: string, work: () => Promise<T>) {
  await ready(true);
  return locked(owner, work);
}
