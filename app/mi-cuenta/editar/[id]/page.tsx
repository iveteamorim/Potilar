import BackToPanel from '@/app/mi-cuenta/BackToPanel';
import { isPortfolioManagerEmail } from '@/lib/portfolioManagerEmail';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import ListingEditorForm from '@/components/listing-editor/ListingEditorForm';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = {
  title: 'Editar anúncio | Potilar'
};

const LISTING_SELECT =
  'id,publication_kind,title,property_type,transaction,price,price_period,bedrooms,bathrooms,parking,area_sqm,location,neighborhood,community,address_extra,description,features,images,video_url,tour_url,condo_included,is_pet_friendly,is_furnished,contact_name,contact_phone,contact_whatsapp,contact_email,contact_methods';
const LISTING_SELECT_FALLBACK =
  'id,title,property_type,transaction,price,bedrooms,bathrooms,parking,area_sqm,location,neighborhood,community,address_extra,description,features,images,contact_name,contact_phone,contact_whatsapp,contact_email,contact_methods';

export default async function EditOwnerListingPage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) redirect('/login?next=/mi-cuenta');

  let { data, error } = await supabase
    .from('listings')
    .select(LISTING_SELECT)
    .eq('id', params.id)
    .eq('owner_id', user.id)
    .single();

  if (error) {
    const fallback = await supabase
      .from('listings')
      .select(LISTING_SELECT_FALLBACK)
      .eq('id', params.id)
      .eq('owner_id', user.id)
      .single();

    data = fallback.data
        ? {
          ...fallback.data,
          publication_kind: null,
          price_period: null,
          video_url: null,
          tour_url: null,
          condo_included: false,
          is_pet_friendly: false,
          is_furnished: false
        }
      : null;
  }

  if (!data) notFound();
  const { data: owner } = await supabase.from('profiles').select('account_type')
    .eq('id', user.id).maybeSingle();

  return (
    <main className="section-padding">
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <BackToPanel />
          <h1 className="mt-4 text-3xl font-semibold text-slate-900 dark:text-white">Editar anúncio</h1>
        </div>
        <ListingEditorForm accountType={owner?.account_type ?? 'particular'} listing={isPortfolioManagerEmail(data.contact_email)
          ? { ...data, contact_email: null, contact_methods: data.contact_methods?.filter((method: string) => method !== 'email') }
          : data} backHref="/mi-cuenta?secao=anuncios#anuncios" />
      </div>
    </main>
  );
}
