import { feedOwners, syncOwner } from '@/lib/crmSync.server';
import { revalidatePath } from 'next/cache';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function GET(request: Request) {
  if (
    !process.env.CRON_SECRET ||
    request.headers.get('authorization') !== 'Bearer ' + process.env.CRON_SECRET
  )
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  const owners = await feedOwners();
  let failed = 0;
  async function worker() {
    while (owners.length) {
      const owner = owners.shift();
      if (!owner) return;
      try {
        await syncOwner(owner, 'run');
      } catch (error) {
        const code = error instanceof Error ? error.message : '';
        const known = ['xml_busy', 'xml_storage', 'xml_lock_cleanup', 'xml_invalid', 'xml_empty',
          'xml_url', 'xml_size', 'xml_id', 'professional'];
        console.error('sync-xml', known.includes(code) ? code : 'unexpected');
        failed++;
      }
    }
  }
  const total = owners.length;
  await Promise.all(Array.from({ length: Math.min(4, total) }, worker));
  if (total) revalidatePath('/mi-cuenta', 'layout');
  return Response.json({ total, failed }, { status: failed ? 503 : 200 });
}
