import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PropertyCard from '@/components/PropertyCard';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { fetchOwnerPublicListings } from '@/lib/fetchApprovedListings';
import { listingRowToProperty, type ListingRow } from '@/lib/listings';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Vitrine de corretor | Potilar' };

export default async function BrokerShowcase({ params }: {params: {slug: string}}) {
  const admin = createAdminClient();
  const { slug } = await params;
  const { data: portfolios, error } = await admin.from('broker_portfolios').select('slug,display_name,owner_id')
    .eq('slug', slug).limit(1);
  if (error) {
    console.error('[Broker showcase] Read failed', slug, error.code, error.message);
    throw new Error('Não foi possível carregar a vitrine.');
  }
  const [data] = portfolios;
  if (!data) notFound();

  const { data: members } = await admin.from('broker_portfolio_listings')
    .select('listing_id,listings!inner(status)').eq('portfolio_slug', slug).eq('listings.status', 'approved');
  const ids = new Set((members ?? []).map(member => member.listing_id));
  const rows = data.owner_id && ids.size ? await fetchOwnerPublicListings(createClient(), data.owner_id) : [];
  const properties = (rows as unknown as ListingRow[])
    .filter(row => ids.has(row.id))
    .map(row => listingRowToProperty({ ...row, owner_id: data.owner_id }));
  return <main className="mx-auto max-w-6xl space-y-6 p-6">
    <h1 className="text-3xl font-bold">{data.display_name}</h1>
    {properties.length ? <div className="grid gap-4 md:grid-cols-2">
      {properties.map(property => <PropertyCard key={property.id} property={property} variant="horizontal" />)}
    </div> : <p>Ainda não há imóveis publicados nesta vitrine.</p>}
  </main>;
}
