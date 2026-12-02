'use server';

import { isPreparedAgency, isPreparedBroker } from '@/lib/adminCreatedBroker';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

const credentialsPath = '/mi-cuenta/perfil';

export async function saveProfessionalCredentials(formData: FormData) {
  const { data: { user } } = await createClient().auth.getUser();
  if (!user?.email_confirmed_at) redirect('/login?next=/mi-cuenta/perfil');

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles')
    .select('account_type,role,creci,advertiser_document').eq('id', user.id).maybeSingle();
  if (!profile || profile.role !== 'owner') redirect(credentialsPath);

  const pendingBroker = profile.account_type === 'particular';
  if (pendingBroker) {
    const { data: portfolio } = await admin.from('broker_portfolios').select('slug')
      .eq('owner_id', user.id).maybeSingle();
    if (!portfolio && !isPreparedBroker(user)) redirect(credentialsPath);
  } else if (!['corretor', 'imobiliaria'].includes(profile.account_type)) {
    redirect(credentialsPath);
  }

  const isAgency = profile.account_type === 'imobiliaria' || isPreparedAgency(user);
  const document = String(formData.get('document') ?? '').trim().replace(/[.\s/-]/g, '');
  const creci = String(formData.get('creci') ?? '').trim();
  const invalid = credentialsPath + '?documentos=invalidos#documentos';
  if (!(isAgency ? /^\d{14}$/ : /^\d{11}$/).test(document)
    || creci.length < 3 || creci.length > 40) redirect(invalid);

  const { data: validDocument } = await admin.rpc(isAgency ? 'is_valid_cnpj' : 'is_valid_cpf', { input: document });
  if (validDocument !== true) redirect(invalid);

  const { data: saved, error } = await admin.from('profiles')
    .update({
      advertiser_document: document,
      creci,
      ...(isAgency ? { account_type: 'imobiliaria' } : pendingBroker ? { account_type: 'corretor' } : {}),
      ...(pendingBroker || creci !== profile.creci || document !== (profile.advertiser_document ?? '').replace(/[^\d]/g, '') ? { creci_verified: false, creci_verified_at: null } : {})
    })
    .eq('id', user.id).eq('role', 'owner').eq('account_type', profile.account_type)
    .select('id').maybeSingle();
  if (error || !saved) redirect(invalid);

  revalidatePath('/mi-cuenta', 'layout');
  redirect(credentialsPath + '?documentos=salvos#documentos');
}
