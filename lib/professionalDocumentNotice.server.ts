import 'server-only';

import { hasPendingProfessionalDocuments } from '@/lib/adminCreatedBroker';
import { createAdminClient } from '@/lib/supabase/admin';

export async function hasProfessionalDocumentNotice(
  user: Parameters<typeof hasPendingProfessionalDocuments>[0] & { id: string },
  profile: { account_type: string | null; creci: string | null }
) {
  if (hasPendingProfessionalDocuments(user, profile.account_type)) return true;
  if (profile.account_type !== 'corretor') return false;
  if (!profile.creci?.trim()) return true;

  try {
    const { data } = await createAdminClient().from('profiles').select('advertiser_document')
      .eq('id', user.id).maybeSingle();
    return Boolean(data && !data.advertiser_document?.trim());
  } catch {
    return false;
  }
}
