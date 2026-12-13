import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';

export async function hasProfessionalDocumentNotice(
  user: { id: string },
  profile: { account_type: string | null; creci: string | null }
) {
  if (profile.account_type !== 'corretor' && profile.account_type !== 'imobiliaria') return false;
  if (!profile.creci?.trim()) return true;

  try {
    const { data } = await createAdminClient().from('profiles').select('advertiser_document')
      .eq('id', user.id).maybeSingle();
    return Boolean(data && !data.advertiser_document?.trim());
  } catch {
    return false;
  }
}
