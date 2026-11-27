import { createAdminClient } from '@/lib/supabase/admin';
import { PUBLIC_ADVERTISER_PROFILE_SELECT, type PublicAdvertiserProfileRow } from '@/lib/fetchPublicAdvertiserProfile';

type PreparedBrokerPortfolio = {
  slug: string;
  display_name: string;
  creci: string | null;
  photo_url: string | null;
  owner_id: string | null;
};

export async function getPreparedBrokerPortfolio(slug: string): Promise<PreparedBrokerPortfolio | null> {
  try {
    const { data } = await createAdminClient().from('broker_portfolios')
      .select('slug,display_name,creci,photo_url,owner_id').eq('slug', slug).limit(1);
    return data?.[0] ?? null;
  } catch {
    return null;
  }
}

export async function getPreparedBrokerProfile(portfolio: PreparedBrokerPortfolio): Promise<PublicAdvertiserProfileRow> {
  let owner: PublicAdvertiserProfileRow | null = null;
  if (portfolio.owner_id) {
    const { data } = await createAdminClient().from('profiles').select(PUBLIC_ADVERTISER_PROFILE_SELECT)
      .eq('id', portfolio.owner_id).in('account_type', ['corretor', 'imobiliaria']).limit(1);
    owner = data?.[0] ?? null;
  }

  return {
    ...owner,
    id: portfolio.owner_id ?? '',
    company_name: owner?.company_name || portfolio.display_name,
    public_slug: portfolio.slug,
    account_type: owner?.account_type || 'corretor',
    creci: owner?.creci || portfolio.creci,
    creci_verified: Boolean(owner?.creci && owner.creci_verified),
    profile_image_url: owner?.profile_image_url || portfolio.photo_url
  };
}
