import { unstable_cache } from 'next/cache';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './supabase/config';

// Never use session cookies or the service role inside a shared cache.
function publicClient() {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (url, init) => fetch(url, { ...init, cache: 'no-store' }) }
  });
}

export const cachedPublicProfiles = unstable_cache(async (ids: string[]) => {
  const { data, error } = await publicClient()
    .rpc('get_public_advertiser_profiles', { profile_ids: ids })
    .select('id,full_name,company_name,account_type,public_slug,profile_image_url,creci,creci_verified');
  if (error || !Array.isArray(data) || !data.length) throw new Error('Public profiles unavailable');
  return data.filter(row => row.account_type === 'corretor' || row.account_type === 'imobiliaria');
}, ['public-professionals-v1', SUPABASE_URL], { revalidate: 600, tags: ['public-professionals'] });

type CatalogRow = Record<string, unknown> & { id: string; updated_at: string | null };

// Only cache public listing content. Approval, contact channels and promotions
// are read live. Version mismatches fall back to the full live RPC.
const publicContent = unstable_cache(async () => {
  const { data, error } = await publicClient().rpc('get_public_approved_listings')
    .select('id,updated_at,slug,title,property_type,transaction,price,price_period,bedrooms,bathrooms,parking,area_sqm,condo_fee,is_pet_friendly,is_furnished,location,neighborhood,community,address_extra,lat,lng,images,description,features,created_at');
  if (error || !Array.isArray(data) || !data.length) throw new Error('Public catalog unavailable');
  return data as CatalogRow[];
}, ['public-listing-content-v1', SUPABASE_URL], { revalidate: 300, tags: ['public-listings'] });

export async function readPublicCatalog(client: import('@supabase/supabase-js').SupabaseClient) {
  try {
    const { data, error } = await client.rpc('get_public_approved_listings')
      .select('id,updated_at,owner_id,contact_name,contact_phone,contact_whatsapp,contact_email,contact_methods,featured_plan,featured_payment_status,featured_starts_at,featured_expires_at');
    if (!error && Array.isArray(data)) {
      if (!data.length) return { data: [], error: null };
      const content = new Map((await publicContent()).map(row => [row.id, row]));
      if (data.every(row => row.updated_at && content.get(row.id)?.updated_at === row.updated_at)) {
        return { data: data.map(row => ({ ...content.get(row.id), ...row })), error: null };
      }
    }
  } catch {
    // Serve live data during cache outages, on older schemas or after edits.
  }
  return client.rpc('get_public_approved_listings');
}
