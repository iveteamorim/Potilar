'use server';

import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

export async function completeBrokerProfile(formData: FormData) {
  const { data: { user } } = await createClient().auth.getUser();
  if (!user?.email_confirmed_at) redirect('/login?next=/mi-cuenta/ativar-corretor');

  const cpf = String(formData.get('cpf') ?? '').replace(/[.\s-]/g, '');
  const creci = String(formData.get('creci') ?? '').trim();
  if (!/^\d{11}$/.test(cpf) || !/^[a-zA-Z0-9/ -]{3,24}$/.test(creci)) {
    redirect('/mi-cuenta/ativar-corretor?erro=validacao');
  }
  const admin = createAdminClient();
  const { data: portfolio } = await admin.from('broker_portfolios').select('slug')
    .eq('owner_id', user.id).maybeSingle();
  if (!portfolio) redirect('/mi-cuenta');

  const cpfResult = await admin.rpc('is_valid_cpf', { input: cpf });
  if (!cpfResult.data) redirect('/mi-cuenta/ativar-corretor?erro=validacao');

  const { error } = await admin.from('profiles')
    .update({ advertiser_document: cpf, creci, account_type: 'corretor', creci_verified: false })
    .eq('id', user.id).eq('role', 'owner').eq('account_type', 'particular');
  if (error) redirect('/mi-cuenta/ativar-corretor?erro=validacao');
  redirect('/mi-cuenta#anuncios');
}
