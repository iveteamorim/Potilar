'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { localDay } from '@/lib/agencyContract.server';

export async function saveContract(form: FormData) {
  const {data:{user}} = await createClient().auth.getUser();
  if (!user) redirect('/login');
  const db = createAdminClient();
  const admin = await db.from('profiles').select('role').eq('id',user.id).single();
  if (admin.data?.role !== 'admin') redirect('/mi-cuenta');
  const field = (name:string) => String(form.get(name) ?? '').trim();
  const id = field('owner');
  const page = '/admin/planos-personalizados?owner=' + encodeURIComponent(id);
  const agency = await db.from('profiles').select('account_type,professional_plan').eq('id',id).single();
  if (agency.data?.account_type !== 'imobiliaria') redirect('/admin/planos-personalizados');
  const slots = Number(field('slots'));
  const highlights = Number(field('highlights'));
  const days = Number(field('days'));
  const price = field('price').replace(',','.');
  const monthly_cents = Math.round(Number(price)*100);
  const valid_until = field('valid_until');
  const enabled = field('state') === 'active';
  if (!['active','inactive'].includes(field('state')) || !Number.isInteger(slots) || slots<81 || slots>100000 ||
    !field('highlights') || !Number.isInteger(highlights) || highlights<0 || highlights>slots ||
    ![7,15,30].includes(days) || !/^\d{1,8}(\.\d{1,2})?$/.test(price) || monthly_cents<1 || monthly_cents>2147483647 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(valid_until) || (enabled && valid_until<localDay())) redirect(page+'&result=invalid');
  if (enabled) {
    const retail = await db.from('professional_plan_subscriptions').select('user_id')
      .eq('user_id',id).in('status',['pending','active','past_due']).limit(1);
    if (retail.error || retail.data?.length || agency.data.professional_plan) redirect(page+'&result=conflict');
  }
  const values = { slots, highlights, days, monthly_cents, valid_until, enabled, changed_by:user.id, version:randomUUID() };
  const table = db.from('agency_contracts');
  const result = field('version')
    ? await table.update(values).eq('owner_id',id).eq('version',field('version')).select('owner_id').single()
    : await table.insert({...values,owner_id:id}).select('owner_id').single();
  if (result.error) redirect(page+'&result=error');
  revalidatePath('/mi-cuenta','layout');
  revalidatePath('/admin/planos-personalizados');
  redirect(page+'&result=ok');
}
