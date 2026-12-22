import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { hasAdminImportAccess } from '@/lib/adminReturnSession';
import { batches, type Entry, type Listing } from './importBatches';
import { redirect } from 'next/navigation';

export async function access() {
  const {
    data: { user },
  } = await createClient().auth.getUser();
  if (!user) redirect('/login?next=/mi-cuenta/importar/historico');
  const db = createAdminClient();
  const { data: profile, error } = await db
    .from('profiles')
    .select('role,account_type,professional_plan')
    .eq('id', user.id)
    .single();
  const all = profile?.role === 'admin';
  if (error || !profile || (!all && !['corretor', 'imobiliaria'].includes(profile.account_type)))
    redirect('/mi-cuenta');
  return { db, profile, all, actor: user.id, admin: all || (await hasAdminImportAccess(user.id)) };
}
type Access = Awaited<ReturnType<typeof access>>;
export async function history(ctx: Access, key?: string, onlyOwner?: string) {
  const entries: Entry[] = [];
  const owner = key?.split('/')[0] || onlyOwner;
  if (key && (!owner || !/^[-a-f0-9]{36}$/.test(owner) || (!ctx.all && owner !== ctx.actor))) return [];
  for (let offset = 0; ; offset += 500) {
    let query = ctx.db
      .from('listings')
      .select('id,owner_id,created_at,status,slug')
      .order('id')
      .range(offset, offset + 499);
    if (!ctx.all) query = query.eq('owner_id', ctx.actor);
    else if (owner) query = query.eq('owner_id', owner);
    const { data, error } = await query;
    if (error) throw error;
    entries.push(...data);
    if (data.length < 500) break;
  }
  return batches(entries).filter((g) => !key || g.key === key);
}
export async function details(ctx: Access, key: string) {
  const [group] = await history(ctx, key);
  if (!key || !group) throw Error('Lote indisponível');
  const rows: Listing[] = [];
  for (let i = 0; i < group.rows.length; i += 75) {
    const { data, error } = await ctx.db
      .from('listings')
      .select(
        'id,owner_id,slug,created_at,status,updated_at,images,title,price,description,listing_expires_at,is_paid,payment_status',
      )
      .eq('owner_id', group.owner)
      .in(
        'id',
        group.rows.slice(i, i + 75).map((r) => r.id),
      )
      .order('id');
    if (error) throw error;
    rows.push(...data);
  }
  if (batches(rows).find((g) => g.key === key)?.rows.length !== group.rows.length)
    throw Error('Lote alterado');
  return { group, rows };
}
