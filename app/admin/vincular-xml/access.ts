import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';

export async function adminOnly() {
  const db = createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect('/login?next=/admin/vincular-xml');
  const { data } = await db.from('profiles').select('role').eq('id', user.id).single();
  if (data?.role !== 'admin') redirect('/mi-cuenta');
}
