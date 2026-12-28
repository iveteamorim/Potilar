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
  // Database time and a unique token prevent late cleanup from releasing another job.
  const db = createAdminClient();
  const token = globalThis.crypto.randomUUID();
  const lease = (release: boolean) => db.rpc('import_lease', {
    p_owner: owner, p_token: token, p_release: release,
  });
  const result = await lease(false);
  if (result.error || typeof result.data !== 'boolean') throw Error('xml_storage');
  if (!result.data) throw Error('xml_busy');
  try {
    return await work();
  } finally {
    // Cleanup must never mask the import outcome. Abandoned leases expire automatically.
    let released = false;
    for (let attempt = 0; attempt < 3 && !released; attempt++) {
      if (attempt) await new Promise(resolve => setTimeout(resolve, 200 * attempt));
      try {
        released = !(await lease(true)).error;
      } catch {
        // Retry with the same token after transport errors.
      }
    }
    if (!released) console.error('xml_lease_cleanup');
  }
}

export async function withImportLock<T>(owner: string, work: () => Promise<T>) {
  await ready(true);
  return locked(owner, work);
}
