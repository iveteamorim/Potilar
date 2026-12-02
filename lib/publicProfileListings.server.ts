import { getDemoProfessionalListings } from '@/data/demoProfessionalProfiles';
import { enrichPublicListings } from '@/lib/advertiserProfiles';
import { fetchOwnerPublicListings } from '@/lib/fetchApprovedListings';
import { listingRowToProperty, type ListingRow } from '@/lib/listings';
import { orderListingsForDisplay } from '@/lib/propertyOrdering';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import type { Property } from '@/data/properties';

export async function getProfileListings(ownerId: string, portfolioSlug?: string) {
  const demoListings = getDemoProfessionalListings(ownerId);
  if (demoListings.length > 0) {
    return orderListingsForDisplay(demoListings);
  }

  const supabase = createClient();
  let rows = await fetchOwnerPublicListings(supabase, ownerId);

  if (rows.length === 0) {
    try {
      const admin = createAdminClient();
      rows = await fetchOwnerPublicListings(admin, ownerId);
    } catch {
      // Service role not configured in this environment.
    }
  }

  let properties = orderListingsForDisplay(
    (rows as unknown as ListingRow[]).map((row) => listingRowToProperty({ ...row, owner_id: ownerId }))
  );

  if (portfolioSlug && properties.length) {
    const { data: members } = await createAdminClient().from('broker_portfolio_listings')
      .select('listing_id,listings!inner(status)').eq('portfolio_slug', portfolioSlug).eq('listings.status', 'approved');
    const ids = new Set((members ?? []).map(member => member.listing_id));
    properties = properties.filter(property => ids.has(property.id));
  }

  try {
    return await enrichPublicListings(supabase, properties);
  } catch {
    return properties;
  }
}

export function getPublicProfileBanner(banner: string | null | undefined, listings: readonly Property[]) {
  return banner || listings.find((property) => property.images[0])?.images[0] || '/og-home.svg';
}
