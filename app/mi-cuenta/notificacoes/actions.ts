'use server';

import { isApproval, noticeLimit, type Notice } from './notices';
import { markManual } from '@/lib/crmSync.server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

const inbox = '/mi-cuenta/notificacoes';

export async function openBrokerNotification(formData: FormData) {
  const id = String(formData.get('id') ?? '');
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=' + inbox);

  const { data } = await supabase.rpc('get_broker_notifications', { p_limit: noticeLimit });
  const item = data?.items?.find((notice: { id: string }) => notice.id === id);
  if (!item) redirect(inbox);
  const { error } = await supabase.from('broker_notification_reads')
    .upsert({ user_id: user.id, notification_id: id }, { ignoreDuplicates: true });
  if (error) redirect(inbox + '?erro=1');
  revalidatePath('/mi-cuenta', 'layout');
  redirect(item.href);
}

export async function dismissXmlNotice() {
  const db = createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect('/login?next=' + inbox);
  const { data } = await db.from('profiles').select('account_type').eq('id', user.id).single();
  if (!['corretor', 'imobiliaria'].includes(data?.account_type)) redirect(inbox);
  try {
    await markManual(user.id);
  } catch {
    redirect(inbox + '?erro=1');
  }
  revalidatePath('/mi-cuenta', 'layout');
  redirect(inbox);
}

export async function markApprovalsRead(ids: string[]) {
  if (!Array.isArray(ids) || !ids.length || ids.length > noticeLimit) return false;
  const db = createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return false;

  const { data, error } = await db.rpc('get_broker_notifications', { p_limit: noticeLimit });
  if (error || !Array.isArray(data?.items)) return false;
  const requested = new Set(ids);
  const rows = (data.items as Notice[])
    .filter(item => requested.has(item.id) && !item.read && isApproval(item))
    .map(item => ({ user_id: user.id, notification_id: item.id }));
  if (rows.length) {
    const result = await db.from('broker_notification_reads').upsert(rows, { ignoreDuplicates: true });
    if (result.error) return false;
  }
  revalidatePath('/mi-cuenta', 'layout');
  return true;
}
