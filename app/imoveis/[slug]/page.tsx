import { publicContactEmail } from '@/lib/publicContactEmail';
import { createAdminClient } from '@/lib/supabase/admin';
import { whatsappHrefFor } from '@/lib/contactPhone';
import { cache } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Bath, BedDouble, Box, Car, CheckCircle2, Flag, Lock, Mail, MapPin, MessageCircle, Phone, PlayCircle, Ruler, ShieldCheck } from 'lucide-react';
import { BASE_URL } from '@/lib/config';
import { notFound } from 'next/navigation';
import PropertyMap from '@/components/PropertyMapLoader';
import PropertyGallery from '@/components/PropertyGallery';
import PropertyCard from '@/components/PropertyCard';
import ShareButtons from '@/components/ShareButtons';
import FavoriteButton from '@/components/FavoriteButton';
import ListingViewTracker from '@/components/ListingViewTracker';
import ListingPrecoJustoSection from '@/components/ListingPrecoJustoSection';
import WhatsAppStatLink from '@/components/WhatsAppStatLink';
import ListingMessageButton from '@/components/ListingMessageButton';
import { getPublicProfilePath } from '@/lib/publicProfile';
import { properties, type Property } from '@/data/properties';
import { createClient } from '@/lib/supabase/server';
import { fetchPublicListingDetail } from '@/lib/fetchApprovedListings';
import { listingRowToProperty, PUBLIC_LISTING_SELECT_WITH_CONTACT } from '@/lib/listings';
import { enrichPublicListings, getAdvertiserContactProfile } from '@/lib/advertiserProfiles';
import { getCleanPropertyTitle } from '@/lib/displayTitle';
import { usesResidentialLayoutFields } from '@/lib/propertyTypes';
import { getCityPagePath } from '@/lib/cityPages';
import { getCitySeoIntentPath, SEO_INTENT_PAGES } from '@/lib/seoIntentPages';

const LISTING_SELECT = `owner_id,${PUBLIC_LISTING_SELECT_WITH_CONTACT}`;
export const dynamic = 'force-dynamic';

function cleanPhone(value?: string) {
  return value?.replace(/\D/g, '') ?? '';
}

function formatPublishedOn(value?: string) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('pt-BR').format(date);
}

function formatMemberSince(value?: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const month = new Intl.DateTimeFormat('pt-BR', { month: 'short' }).format(date).replace('.', '');
  return `Membro desde ${month}/${date.getFullYear()}`;
}

function getListingBreadcrumb(property: Property) {
  const intentLabel =
    property.transaction === 'Compra'
      ? `${property.propertyType} para venda`
      : property.transaction === 'Aluguel'
        ? `${property.propertyType} para alugar`
        : `${property.propertyType} para temporada`;
  const intentPage = SEO_INTENT_PAGES.find(
    (page) =>
      (page.transaction === property.transaction && (!page.propertyType || page.propertyType === property.propertyType)) ||
      (property.transaction === 'Temporada' && page.slug === 'imoveis-para-temporada')
  );

  return {
    city: property.location,
    intentLabel,
    cityHref: getCityPagePath(property.location),
    intentHref: intentPage ? getCitySeoIntentPath(property.location, intentPage.slug) : getCityPagePath(property.location)
  };
}

function WhatsAppGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
      <path d="M12.04 2C6.58 2 2.15 6.4 2.15 11.83c0 1.74.46 3.44 1.33 4.95L2 22l5.38-1.41a10.02 10.02 0 0 0 4.66 1.18h.01c5.46 0 9.89-4.4 9.89-9.84C21.94 6.4 17.5 2 12.04 2zm5.76 14.18c-.24.68-1.4 1.25-1.93 1.33-.49.07-1.1.1-1.78-.11-.41-.13-.94-.31-1.62-.6-2.85-1.23-4.7-4.1-4.84-4.29-.14-.19-1.15-1.53-1.15-2.92 0-1.39.73-2.07.99-2.35.26-.28.56-.35.75-.35h.54c.17 0 .4-.07.63.48.24.56.81 1.97.88 2.12.07.14.12.31.02.5-.09.19-.14.31-.27.48-.14.17-.29.37-.41.5-.14.14-.28.29-.12.56.16.28.7 1.16 1.51 1.88 1.04.93 1.92 1.22 2.2 1.36.28.14.44.12.6-.07.16-.19.7-.81.89-1.09.19-.28.37-.23.63-.14.26.09 1.64.77 1.92.91.28.14.47.21.54.33.07.12.07.68-.17 1.36z" />
    </svg>
  );
}

function getListingCode(listingId: string) {
  return `POT-${listingId.slice(0, 8).toUpperCase()}`;
}

function getPublicFirstName(value?: string) {
  return value?.trim().split(/\s+/)[0] || '';
}

// Share the read between metadata and page rendering within this request only.
const getProperty = cache(async function getProperty(slug: string): Promise<Property | null> {
  const normalizedSlug = decodeURIComponent(slug).toLowerCase();
  const staticProperty = properties.find((item) => item.slug === normalizedSlug || item.id === normalizedSlug);
  if (staticProperty) return staticProperty;

  try {
    const supabase = createClient();
    const data = await fetchPublicListingDetail(supabase, slug, { withContact: true });

    if (!data) return null;
    let videoUrl = data.video_url ?? null;
    let tourUrl = data.tour_url ?? null;

    if ((!videoUrl || !tourUrl) && data.id) {
      const mediaResult = await supabase.from('listings').select('video_url,tour_url').eq('id', data.id).maybeSingle();
      if (!mediaResult.error && mediaResult.data) {
        videoUrl = videoUrl ?? mediaResult.data.video_url ?? null;
        tourUrl = tourUrl ?? mediaResult.data.tour_url ?? null;
      }
    }

    const methods = Array.isArray(data.contact_methods) ? data.contact_methods : [];
    const allowFallback = methods.includes('email') ||
      (!methods.length && !data.contact_phone && !data.contact_whatsapp);
    let email = publicContactEmail(typeof data.contact_email === 'string' ? data.contact_email : null, methods);
    if (!email && typeof data.owner_id === 'string' && allowFallback) {
      try {
        const owner = await createAdminClient().auth.admin.getUserById(data.owner_id);
        email = publicContactEmail(owner.data.user?.user_metadata?.public_listing_email);
      } catch {
        // A missing optional contact must not prevent the listing from loading.
      }
    }

    return listingRowToProperty({
      ...data,
      contact_email: email ?? null,
      video_url: videoUrl,
      tour_url: tourUrl,
      owner_id: data.owner_id ?? null,
      area_sqm: data.area_sqm ?? null,
      condo_fee: data.condo_fee ?? null,
      condo_included: data.condo_included ?? false,
      is_pet_friendly: data.is_pet_friendly ?? false,
      is_furnished: data.is_furnished ?? false,
      price_period: data.price_period ?? null,
      featured_starts_at: data.featured_starts_at ?? null,
      featured_expires_at: data.featured_expires_at ?? null,
      created_at: data.created_at ?? null,
      updated_at: data.updated_at ?? null
    } as Parameters<typeof listingRowToProperty>[0]);
  } catch {
    return null;
  }
});

async function getAdvertiserProfile(ownerId?: string) {
  if (!ownerId) return null;

  try {
    const supabase = createClient();
    const profile = await getAdvertiserContactProfile(supabase, ownerId);
    if (!profile) return null;

    const { data } = await supabase.from('profiles').select('created_at').eq('id', ownerId).maybeSingle();

    return {
      ...profile,
      created_at: data?.created_at ?? null
    };
  } catch {
    return null;
  }
}

async function getAdvertiserListings(property: Property): Promise<Property[]> {
  if (!property.ownerId) return [];

  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('listings')
      .select(LISTING_SELECT)
      .eq('owner_id', property.ownerId)
      .eq('status', 'approved')
      .neq('id', property.id)
      .order('created_at', { ascending: false })
      .limit(3);

    if (error) return [];
    const listings = ((data ?? []) as any[]).map((listing) => listingRowToProperty(listing));
    return enrichPublicListings(supabase, listings);
  } catch {
    return [];
  }
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const property = await getProperty(params.slug);

  if (!property) return { title: 'Imóvel não encontrado' };
  const displayTitle = getCleanPropertyTitle(property);

  return {
    title: displayTitle,
    description: property.description,
    alternates: {
      canonical: `${BASE_URL}/imoveis/${property.slug}`
    },
    openGraph: {
      title: `${displayTitle} | Potilar`,
      description: property.description,
      type: 'article',
      url: `${BASE_URL}/imoveis/${property.slug}`,
      images: [
        {
          url: property.images[0],
          alt: displayTitle
        }
      ]
    },
    twitter: {
      card: 'summary_large_image',
      title: `${displayTitle} | Potilar`,
      description: property.description
    }
  };
}

export default async function PropertyDetailPage({ params }: { params: { slug: string } }) {
  const property = await getProperty(params.slug);

  if (!property) return notFound();

  const advertiserListings = await getAdvertiserListings(property);
  const advertiserProfile = await getAdvertiserProfile(property.ownerId);
  const displayTitle = getCleanPropertyTitle(property);
  const similar = advertiserListings.length > 0 ? advertiserListings : properties.filter((item) => item.id !== property.id).slice(0, 3);
  const contactPhone = property.contactPhone || property.contactWhatsapp;
  const contactMethods =
    property.contactMethods && property.contactMethods.length > 0
      ? property.contactMethods
      : [
          property.contactWhatsapp ? 'whatsapp' : '',
          property.contactPhone ? 'phone' : '',
          property.contactEmail ? 'email' : ''
        ].filter(Boolean);
  const whatsappSource =
    property.contactWhatsapp || (contactMethods.includes('whatsapp') ? property.contactPhone : undefined);
  const phoneNumber = cleanPhone(contactPhone);
  const contactName = getPublicFirstName(property.contactName) || 'Anunciante';
  const advertiserDisplayName = advertiserProfile?.company_name || advertiserProfile?.full_name || contactName;
  const hasAdvertiserContact = Boolean(property.contactPhone || property.contactWhatsapp || property.contactEmail);
  const isSuperFeatured = property.isFeatured && property.featuredPlan === 'super_30_days';
  const publishedOn = formatPublishedOn(property.createdAt);
  const memberSince = formatMemberSince((advertiserProfile as { created_at?: string | null } | null)?.created_at);
  const breadcrumb = getListingBreadcrumb(property);
  const detailUrl = `${BASE_URL}/imoveis/${property.slug}`;
  const whatsappMessage = `Olá, vi este imóvel na PotiLar e tenho interesse: ${displayTitle}. Ainda está disponível? ${detailUrl}`;
  const whatsappHref = contactMethods.includes('whatsapp') ? whatsappHrefFor(whatsappSource, whatsappMessage) : null;
  const reportHref = `/contato?assunto=${encodeURIComponent(`Denunciar anúncio ${getListingCode(property.id)}`)}&url=${encodeURIComponent(detailUrl)}`;
  const locationDetails = [property.neighborhood, property.community].filter(Boolean).join(' · ');

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Residence',
    name: displayTitle,
    description: property.description,
    address: {
      '@type': 'PostalAddress',
      addressLocality: property.location,
      addressRegion: 'RN'
    },
    offers: property.price === 0 ? undefined : {
      '@type': 'Offer',
      price: property.price,
      priceCurrency: 'BRL',
      availability: 'https://schema.org/InStock'
    }
  };

  const specIcons = [
    usesResidentialLayoutFields(property.propertyType) && property.bedrooms > 0 && {
      Icon: BedDouble,
      label: `${property.bedrooms} quarto${property.bedrooms > 1 ? 's' : ''}`
    },
    usesResidentialLayoutFields(property.propertyType) && property.bathrooms > 0 && {
      Icon: Bath,
      label: `${property.bathrooms} banheiro${property.bathrooms > 1 ? 's' : ''}`
    },
    property.parking > 0 && {
      Icon: Car,
      label: `${property.parking} vaga${property.parking > 1 ? 's' : ''}`
    },
    property.areaSqm && {
      Icon: Ruler,
      label: `${property.areaSqm} m²`
    }
  ].filter(Boolean) as Array<{ Icon: typeof BedDouble; label: string }>;
  const condoLabel = usesResidentialLayoutFields(property.propertyType)
    ? property.condoFee
      ? `Condomínio ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(property.condoFee)}`
      : 'Condomínio não informado'
    : null;
  const toolbarItemClass =
    'inline-flex flex-col items-center gap-1.5 text-center text-[11px] font-semibold text-slate-600 transition hover:text-ocean-800 dark:text-slate-300';
  const advertiserHref = advertiserProfile?.public_slug ? getPublicProfilePath(advertiserProfile.public_slug) : null;
  const advertiserImageUrl = advertiserProfile?.profile_image_url?.trim() || property.advertiserImageUrl?.trim() || '';
  const advertiserAccountType = advertiserProfile?.account_type ?? property.advertiserAccountType;
  const isAgencyAdvertiser = advertiserAccountType === 'imobiliaria';
  const advertiserRole = isAgencyAdvertiser
    ? 'Imobiliária'
    : advertiserAccountType === 'corretor'
      ? 'Corretor de imóveis'
      : 'Proprietário particular';
  const [advertiserInitial = 'A'] = (advertiserHref ? advertiserDisplayName : contactName).trim();
  const advertiserAvatar = advertiserImageUrl ? (
    <img
      src={advertiserImageUrl}
      alt={advertiserDisplayName}
      className={isAgencyAdvertiser ? 'max-h-full max-w-full object-contain' : 'h-full w-full object-cover'}
    />
  ) : (
    <span aria-hidden="true" className="grid h-full w-full place-items-center rounded-full bg-[#DFE9F5] text-xl font-bold uppercase text-ocean-950 dark:bg-slate-800 dark:text-slate-100">
      {advertiserInitial}
    </span>
  );
  const advertiserIdentityClass = 'flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full';
  const contactCard = (
    <div className="space-y-3">
      <section className="space-y-3 rounded-xl border border-slate-100 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h3 className="text-sm font-bold text-ocean-950 dark:text-white">
          {hasAdvertiserContact ? 'Contato do anunciante' : 'Contato Potilar'}
        </h3>
        <div className="flex items-center gap-3">
          {advertiserHref ? (
            <Link
              href={advertiserHref}
              className={advertiserIdentityClass}
              aria-label={`Ver página de ${advertiserDisplayName}`}
            >
              {advertiserAvatar}
            </Link>
          ) : (
            <div className={advertiserIdentityClass}>{advertiserAvatar}</div>
          )}
          <div className="min-w-0 border-l border-slate-100 pl-2.5 dark:border-slate-800">
            {advertiserHref ? (
              <Link href={advertiserHref} className="block text-xs font-bold text-ocean-950 hover:underline dark:text-white">
                {advertiserDisplayName}
              </Link>
            ) : (
              <p className="text-xs font-bold text-ocean-950 dark:text-white">{contactName}</p>
            )}
            <p className="text-[11px] font-medium text-slate-700 dark:text-slate-300">{advertiserRole}</p>
            <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-agreste-700 dark:text-agreste-200">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              Anunciante verificado
            </p>
            {memberSince && <p className="mt-1 text-xs font-medium text-slate-500">{memberSince}</p>}
          </div>
        </div>

        <div className="grid gap-2">
          {whatsappHref && (
            <WhatsAppStatLink
              listingId={property.id}
              href={whatsappHref}
              className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-[#008c3b] px-3 text-xs font-bold text-white transition hover:bg-[#007832]"
            >
              <WhatsAppGlyph />
              WhatsApp
            </WhatsAppStatLink>
          )}
          {property.ownerId && (
            <ListingMessageButton
              listingId={property.id}
              ownerId={property.ownerId}
              title={displayTitle}
              buttonClassName="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-ocean-700 px-3 text-xs font-bold text-ocean-800 transition hover:bg-ocean-50 dark:border-ocean-300 dark:text-ocean-100 dark:hover:bg-slate-800"
            />
          )}
          {!hasAdvertiserContact && !property.ownerId && (
            <Link
              href="/contato"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-ocean-800 px-4 py-3.5 text-sm font-bold text-white"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              Falar pelo formulario
            </Link>
          )}
          {property.contactPhone && phoneNumber && (
            <a href={`tel:+${phoneNumber}`} className="inline-flex min-h-7 items-center justify-center gap-1.5 text-xs font-semibold text-ocean-700 dark:text-ocean-200">
              <Phone className="h-3 w-3" aria-hidden="true" />
              Telefone
            </a>
          )}
          {property.contactEmail && (
            <a
              href={`mailto:${property.contactEmail}?subject=${encodeURIComponent(`Interesse no anúncio ${property.title}`)}`}
              className="inline-flex items-center justify-center gap-2 text-sm font-semibold text-ocean-700"
            >
              <Mail className="h-4 w-4" aria-hidden="true" />
              Email
            </a>
          )}
        </div>

      </section>

      <div className="grid grid-cols-4 gap-2 rounded-xl border border-sand-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <ShareButtons title={displayTitle} url={detailUrl} toolbar />
        <a href="/seguranca" className={toolbarItemClass}>
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          Dicas de segurança
        </a>
        <a href={reportHref} className={`${toolbarItemClass} text-red-600 hover:text-red-700`}>
          <Flag className="h-5 w-5" aria-hidden="true" />
          Denunciar anúncio
        </a>
      </div>

      <div className="flex gap-3 rounded-xl border border-agreste-200 bg-agreste-50 p-4 dark:border-agreste-800 dark:bg-agreste-950/30">
        <Lock className="mt-0.5 h-5 w-5 flex-shrink-0 text-agreste-600" aria-hidden="true" />
        <div>
          <p className="text-sm font-bold text-agreste-800 dark:text-agreste-100">Negocie com segurança</p>
          <p className="mt-1 text-xs leading-5 text-agreste-700 dark:text-agreste-200">
            Nunca faça pagamentos antes de visitar o imóvel e confirmar os dados.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <main className="px-4 py-5 sm:px-6 desktop:px-8 desktop:py-7">
      <ListingViewTracker listingId={property.id} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="mx-auto max-w-6xl">
        <nav className="mb-5 flex flex-wrap items-center gap-1 text-sm text-slate-500">
          <Link href="/" className="hover:text-ocean-800">Início</Link>
          <span>›</span>
          <Link href="/imoveis" className="hover:text-ocean-800">Rio Grande do Norte</Link>
          <span>›</span>
          <Link href={breadcrumb.cityHref} className="hover:text-ocean-800">{breadcrumb.city}</Link>
          <span>›</span>
          <Link href={breadcrumb.intentHref} className="font-semibold text-slate-700 hover:text-ocean-800 dark:text-slate-200">
            {breadcrumb.intentLabel}
          </Link>
        </nav>
        <div className="grid gap-7 desktop:grid-cols-[minmax(0,1fr)_340px] desktop:items-start">
          <div className="min-w-0 overflow-x-clip space-y-7">
            <PropertyGallery images={property.images} />
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-md bg-green-100 px-2.5 py-1 text-xs font-bold text-green-800">
              Publicado
            </span>
            {publishedOn && <span className="text-sm text-slate-500">Publicado em {publishedOn}</span>}
            {property.isFeatured && (
              <span className={`rounded-md px-2.5 py-1 text-xs font-semibold text-white ${isSuperFeatured ? 'bg-violet-600' : 'bg-sun-500'}`}>
                {isSuperFeatured ? 'Super destaque' : 'Destaque'}
              </span>
            )}
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
            <div className="min-w-0">
              <h1 className="font-display text-[1.6rem] leading-snug text-ocean-950 dark:text-white sm:text-[1.9rem]">
                {displayTitle}
              </h1>
              <p className="mt-1.5 inline-flex items-center gap-2 text-sm text-slate-500">
                <MapPin className="h-4 w-4" aria-hidden="true" />
                {property.location}, RN
                {locationDetails ? ` · ${locationDetails}` : ''}
              </p>
            </div>
            <div className="shrink-0 sm:text-right">
              <div className="flex items-center gap-3 sm:justify-end">
                <p className="text-[1.35rem] font-bold leading-none text-ocean-950 dark:text-white sm:text-[1.65rem]">
                  {property.price === 0 ? 'Sob consulta' : new Intl.NumberFormat('pt-BR', {
                    style: 'currency', currency: 'BRL', maximumFractionDigits: 0
                  }).format(property.price)}
                  {property.price > 0 && property.transaction === 'Temporada' && property.pricePeriod ? (
                    <span className="text-sm font-medium text-slate-400"> / {property.pricePeriod}</span>
                  ) : null}
                  {property.price > 0 && property.transaction === 'Aluguel' ? <span className="text-sm font-medium text-slate-400"> / mês</span> : null}
                </p>
                <FavoriteButton propertyId={property.id} title={displayTitle} variant="icon" />
              </div>
              {condoLabel && <p className="mt-1.5 text-sm text-slate-400">{condoLabel}</p>}
            </div>
          </div>
          {specIcons.length > 0 && (
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600 dark:text-slate-300">
              {specIcons.map((item) => (
                <span key={item.label} className="inline-flex items-center gap-2">
                  <item.Icon className="h-4 w-4 text-ocean-600" aria-hidden="true" />
                  {item.label}
                </span>
              ))}
            </div>
          )}
          {property.addressExtra && (
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
              Referencia: {property.addressExtra}
            </p>
          )}
        </div>
        <ListingPrecoJustoSection property={property} />
        <section className="space-y-4">
          <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">{property.description}</p>
          {property.features.length > 0 && (
            <ul className="grid gap-2 text-sm text-slate-600 dark:text-slate-300 sm:grid-cols-2">
              {property.features.map((feature) => (
                <li key={feature} className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-ocean-500" />
                  {feature}
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
            Código do anúncio: {getListingCode(property.id)}
          </p>
          <div className="desktop:hidden">
            {contactCard}
          </div>
          <div className="flex flex-wrap gap-3">
            {property.videoUrl && (
              <a
                href={property.videoUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-2xl border border-ocean-200 bg-ocean-50 px-5 py-3 text-sm font-semibold text-ocean-800 transition hover:border-ocean-400 hover:bg-ocean-100 dark:border-ocean-900 dark:bg-ocean-950/40 dark:text-ocean-100"
              >
                <PlayCircle className="h-4 w-4" aria-hidden="true" />
                Ver vídeo do imóvel
              </a>
            )}
            {property.tourUrl && (
              <a
                href="#tour-virtual"
                className="inline-flex items-center gap-2 rounded-2xl border border-violet-200 bg-violet-50 px-5 py-3 text-sm font-semibold text-violet-800 transition hover:border-violet-400 hover:bg-violet-100 dark:border-violet-900 dark:bg-violet-950/40 dark:text-violet-100"
              >
                <Box className="h-4 w-4" aria-hidden="true" />
                Ver tour virtual 3D
              </a>
            )}
          </div>
        </section>
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">Mapa do entorno</h2>
            <a
              href={`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${property.lat},${property.lng}`}
              className="rounded-full border border-ocean-200 px-4 py-2 text-xs font-semibold text-ocean-700"
            >
              Ver no Street View
            </a>
          </div>
          <PropertyMap items={[property]} height="320px" center={[property.lat, property.lng]} zoom={13} />
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            A localização exata deve ser confirmada diretamente com o anunciante antes de visitar ou negociar.
          </p>
        </section>
        {property.tourUrl && (
          <section id="tour-virtual" className="scroll-mt-24 space-y-4">
            <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">Tour virtual 3D</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Explore o imóvel em 360° antes de agendar uma visita presencial.
            </p>
            <div className="aspect-video w-full overflow-hidden rounded-3xl border border-sand-200 bg-sand-50 dark:border-slate-800 dark:bg-slate-900">
              <iframe
                title="Tour virtual 3D do imóvel"
                src={property.tourUrl}
                className="h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                loading="lazy"
              />
            </div>
          </section>
        )}
        <section>
          <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">
            {advertiserListings.length > 0 ? 'Outros anúncios deste anunciante' : 'Imóveis similares'}
          </h2>
          <div className="mt-6 grid gap-6 md:grid-cols-3">
            {similar.map((item) => (
              <PropertyCard key={item.id} property={item} variant={advertiserListings.length > 0 ? 'compact' : 'grid'} />
            ))}
          </div>
        </section>
          </div>
          <aside className="hidden min-w-0 desktop:sticky desktop:top-24 desktop:block">
            {contactCard}
          </aside>
        </div>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-50 border-t border-sand-200 bg-white/95 p-3 shadow-[0_-12px_30px_rgba(15,23,42,0.12)] backdrop-blur md:hidden">
        <div className="mx-auto flex max-w-md gap-2">
          {whatsappHref && (
            <a
              href={whatsappHref}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-green-600 px-4 py-3 text-sm font-semibold text-white"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              WhatsApp
            </a>
          )}
          {property.contactPhone && phoneNumber && (
            <a
              href={`tel:+${phoneNumber}`}
              className="inline-flex items-center justify-center rounded-2xl border border-ocean-200 px-4 py-3 text-sm font-semibold text-ocean-700"
              aria-label="Ligar para anunciante"
            >
              <Phone className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
          {property.ownerId && (
            <ListingMessageButton listingId={property.id} ownerId={property.ownerId} title={displayTitle} />
          )}
        </div>
      </div>
    </main>
  );
}
