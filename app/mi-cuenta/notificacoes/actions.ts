'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

const inbox = '/mi-cuenta/notificacoes';

export async function openBrokerNotification(formData: FormData) {
  const id = String(formData.get('id') ?? '');
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=' + inbox);

  const { data } = await supabase.rpc('get_broker_notifications', { p_limit: 100 });
  const item = data?.items?.find((notice: { id: string }) => notice.id === id);
  if (!item) redirect(inbox);
  const { error } = await supabase.from('broker_notification_reads')
    .upsert({ user_id: user.id, notification_id: id }, { ignoreDuplicates: true });
  if (error) redirect(inbox + '?erro=1');
  revalidatePath('/mi-cuenta', 'layout');
  redirect(item.href);
}
