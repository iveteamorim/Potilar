'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { Bath, BedDouble, Building2, Camera, Car, CheckCircle2, ChevronLeft, ChevronRight, Flag, Mail, MapPin, MessageCircle, PawPrint, Phone, Ruler, Share2 } from 'lucide-react';
import type { Property } from '@/data/properties';
import { formatListingDateLabel } from '@/lib/dateLabels';
import { formatPropertyCardTitle, getCleanPropertyTitle } from '@/lib/displayTitle';
import { BASE_URL } from '@/lib/config';
import { getListingHref } from '@/lib/listingUrls';
import { getPublicProfilePath } from '@/lib/publicProfile';
import { showsDestaquePresentation } from '@/lib/legacyHomeFeatured';
import { usesResidentialLayoutFields } from '@/lib/propertyTypes';
import FavoriteButton from './FavoriteButton';
import ListingMessageButton from './ListingMessageButton';
import PropertyCardMoreMenu, { type PropertyCardMoreMenuItem } from './PropertyCardMoreMenu';

function formatPrice(value: number) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0
  }).format(value);
}

function formatPropertyPrice(property: Property) {
  if (property.price <= 0) return 'Sob consulta';
  const price = formatPrice(property.price);
  if (property.transaction !== 'Temporada' || !property.pricePeriod) return price;
  return `${price}/${property.pricePeriod}`;
}

function cleanPhone(value?: string) {
  return value?.replace(/\D/g, '') ?? '';
}

function getListingReportCode(listingId: string) {
  return `POT-${listingId.replace(/^user-/, '').slice(0, 8).toUpperCase()}`;
}

function isProfessionalAdvertiser(property: Property) {
  return ['corretor', 'imobiliaria'].includes(property.advertiserAccountType ?? '');
}

function AdvertiserContactLine({
  property,
  compact = false,
  profileCard = false
}: {
  property: Property;
  compact?: boolean;
  profileCard?: boolean;
}) {
  if (!isProfessionalAdvertiser(property)) {
    return (
      <div className="mb-2.5 min-w-0">
        <span className="block truncate text-sm font-semibold leading-tight text-slate-800 dark:text-slate-100">
          Particular
        </span>
        <span className="mt-0.5 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
          Anunciante particular
        </span>
      </div>
    );
  }

  const isAgency = property.advertiserAccountType === 'imobiliaria';
  const displayName =
    property.advertiserDisplayName?.trim() || (isAgency ? 'Imobiliária' : 'Corretor');
  const roleLabel = isAgency ? 'Imobiliária' : 'Corretor de imóveis';
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
  const avatarSize = profileCard ? 'h-9 w-9' : compact ? 'h-8 w-8' : 'h-9 w-9';

  const avatar = (
    <span
      className={`relative flex ${avatarSize} shrink-0 items-center justify-center overflow-hidden rounded-full bg-sand-100 text-[10px] font-bold text-ocean-800 dark:bg-slate-800 dark:text-ocean-200`}
    >
      {property.advertiserImageUrl ? (
        <img
          src={property.advertiserImageUrl}
          alt=""
          className={isAgency ? 'h-full w-full object-contain p-1' : 'h-full w-full object-cover'}
        />
      ) : isAgency ? (
        <Building2 className="h-4 w-4 text-slate-400" aria-hidden="true" />
      ) : initials ? (
        <span aria-hidden="true">{initials}</span>
      ) : (
        <Building2 className="h-4 w-4 text-slate-400" aria-hidden="true" />
      )}
    </span>
  );

  const content = (
    <>
      <span className="relative shrink-0">
        {avatar}
        {profileCard && property.advertiserCreciVerified && (
          <CheckCircle2 className="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-full bg-white fill-green-600 text-white" aria-hidden="true" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`flex min-w-0 items-center gap-1 leading-tight text-slate-800 dark:text-slate-100 ${profileCard ? "text-sm font-bold" : "text-sm font-semibold"}`}>
          <span className="truncate">{displayName}</span>
          {(!profileCard || property.advertiserCreciVerified) && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 fill-[#2f80ed] text-white" aria-label="Verificado" />}
        </span>
        <span className={`mt-0.5 block font-medium text-slate-500 dark:text-slate-400 ${profileCard ? "text-xs" : "text-[11px]"}`}>
          {roleLabel}{profileCard && property.advertiserCreci && ` • ${/^creci\b/i.test(property.advertiserCreci) ? property.advertiserCreci : "CRECI " + property.advertiserCreci}`}
        </span>
      </span>
      {property.advertiserPublicSlug ? (
        <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" aria-hidden="true" />
      ) : null}
    </>
  );

  const className = profileCard ? 'mb-2 flex min-w-0 items-center gap-2' : 'mb-2.5 flex min-w-0 items-center gap-2.5';

  if (!property.advertiserPublicSlug) {
    return <div className={className}>{content}</div>;
  }

  return (
    <Link
      href={getPublicProfilePath(property.advertiserPublicSlug)}
      className={`${className} transition hover:opacity-80`}
      aria-label={`Ver página de ${displayName}`}
      onClick={(event) => event.stopPropagation()}
    >
      {content}
    </Link>
  );
}

export default function PropertyCard({
  property,
  variant = 'grid',
  panelPreview = false,
  unoptimizedImages = false,
  panelHref,
  panelActions
}: {
  property: Property;
  variant?: 'grid' | 'horizontal' | 'compact' | 'public-profile';
  /** Vista interna do painel do anunciante: sem favorito nem contacto publico. */
  panelPreview?: boolean;
  unoptimizedImages?: boolean;
  panelHref?: string;
  panelActions?: ReactNode;
}) {
  const [imageIndex, setImageIndex] = useState(0);
  const isUserListing = property.id.startsWith('user-');
  const images = property.images.length > 0 ? property.images : ['/og-home.svg'];
  const image = images[imageIndex] ?? images[0];
  const displayTitle = getCleanPropertyTitle(property);
  const cardTitle = formatPropertyCardTitle(displayTitle);
  const imageAlt = `Anuncio de ${property.propertyType.toLowerCase()} em ${property.location}: ${displayTitle}`;
  const isSuperFeatured = property.isFeatured && property.featuredPlan === 'super_30_days';
  const showDestaquePresentation = showsDestaquePresentation(property);
  const cardClassName = isSuperFeatured
    ? 'group relative flex h-full w-full flex-col overflow-hidden rounded-xl border-2 border-violet-500 bg-white shadow-[0_18px_60px_rgba(15,23,42,0.11)] transition hover:-translate-y-[2px] hover:shadow-[0_28px_76px_rgba(15,23,42,0.17)] dark:border-violet-400 dark:bg-slate-900'
    : showDestaquePresentation
      ? 'group relative flex h-full w-full flex-col overflow-hidden rounded-xl border-2 border-[#ef8f1f] bg-white shadow-[0_18px_60px_rgba(15,23,42,0.11)] transition hover:-translate-y-[2px] hover:shadow-[0_28px_76px_rgba(15,23,42,0.17)] dark:border-sun-400 dark:bg-slate-900'
      : 'group relative flex h-full w-full flex-col overflow-hidden rounded-xl border border-sand-200 bg-white shadow-[0_18px_60px_rgba(15,23,42,0.11)] transition hover:-translate-y-[3px] hover:shadow-[0_28px_76px_rgba(15,23,42,0.17)] dark:border-slate-800 dark:bg-slate-900';
  const featuredBadgeClassName = isSuperFeatured
    ? 'rounded-full bg-violet-600 px-2.5 py-0.5 text-[11px] font-semibold text-white'
    : 'rounded-full bg-sun-500 px-2.5 py-0.5 text-[11px] font-semibold text-white';
  const featuredLabel = isSuperFeatured ? 'Super destaque' : 'Destaque';
  const dateLabel = formatListingDateLabel(property.createdAt, property.updatedAt);
  const showLayoutSpecs = usesResidentialLayoutFields(property.propertyType);
  const extraFeatureTags = !showLayoutSpecs ? property.features.slice(0, 2) : [];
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
  const phoneSource =
    property.contactPhone || (contactMethods.includes('phone') ? property.contactWhatsapp : undefined);
  const whatsappNumber = cleanPhone(whatsappSource);
  const phoneNumber = cleanPhone(phoneSource);
  const emailAddress = property.contactEmail?.trim();
  const detailUrl = `${BASE_URL}${getListingHref(property)}`;
  const whatsappMessage = `Ola, vi este imovel na PotiLar e tenho interesse: ${displayTitle}. Ainda esta disponivel? ${detailUrl}`;
  const whatsappHref =
    contactMethods.includes('whatsapp') && whatsappNumber
      ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(whatsappMessage)}`
      : null;
  const phoneHref = contactMethods.includes('phone') && phoneNumber ? `tel:+${phoneNumber}` : null;
  const emailHref =
    contactMethods.includes('email') && emailAddress
      ? `mailto:${emailAddress}?subject=${encodeURIComponent(`Interesse no anúncio: ${displayTitle}`)}`
      : null;
  const reportHref = `/contato?assunto=${encodeURIComponent(`Denunciar anúncio ${getListingReportCode(property.id)}`)}&url=${encodeURIComponent(detailUrl)}`;
  const hasPotilarChat = Boolean(property.ownerId) && !panelPreview;
  const hasContactActions = !panelPreview && (hasPotilarChat || Boolean(whatsappHref || phoneHref || emailHref));
  const showAdvertiserLine = !panelPreview;
  const isPublicProfile = variant === 'public-profile';
  const isHorizontal = variant === 'horizontal' || isPublicProfile;
  const isCompact = variant === 'compact';
  const isPanelCard = panelPreview && isHorizontal;
  const cardShellClassName = isPublicProfile
    ? 'group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-sand-200 bg-white p-2 shadow-md dark:border-slate-800 dark:bg-slate-900 md:grid md:grid-cols-[minmax(0,30%)_minmax(0,1fr)] md:items-stretch'
    : isHorizontal
    ? `${isPanelCard ? cardClassName.replace('h-full ', '') : cardClassName} md:grid ${isPanelCard ? '!overflow-visible !transform-none p-1.5 [&:has(details[open])]:z-20 md:grid-cols-[minmax(0,32%)_minmax(0,1fr)]' : 'md:grid-cols-[minmax(200px,32%)_1fr]'} md:items-stretch`
    : cardClassName;
  const imageClassName = isPublicProfile
    ? 'relative aspect-[16/9] w-full overflow-hidden rounded-xl md:aspect-auto md:h-full md:min-h-[13rem] md:rounded-r-none'
    : isHorizontal
    ? isPanelCard
      ? 'relative h-44 w-full overflow-hidden rounded-lg md:col-start-1 md:h-56 md:self-start'
      : 'relative h-44 w-full overflow-hidden md:col-start-1 md:h-full md:min-h-[10.75rem]'
    : isCompact
      ? 'relative aspect-[8/5] w-full shrink-0 overflow-hidden'
      : 'relative h-60 w-full overflow-hidden lg:h-64';
  const favoriteButtonClassName = isPublicProfile ? 'h-9 w-9 bg-white shadow-sm' : isCompact
    ? 'h-8 w-8 shadow-md'
    : isHorizontal
      ? 'h-9 w-9 shadow-md'
      : 'h-10 w-10 shadow-md';
  const listingIdForChat = property.id.startsWith('user-') ? property.id.replace(/^user-/, '') : property.id;
  const bodyPaddingClassName = isPublicProfile ? 'gap-2 px-3 py-2.5 md:px-4' : isPanelCard
    ? 'min-w-0 gap-2 p-3 md:p-4'
    : isHorizontal
      ? hasContactActions
        ? 'gap-2 px-3 pt-3 md:px-4 md:pt-4'
        : 'gap-2 p-3 md:p-4'
    : isCompact
      ? 'gap-1.5 p-3'
      : 'gap-3 p-5';
  const titleClassName = isPublicProfile ? 'text-lg lg:text-xl' : isPanelCard
    ? 'text-xl font-bold md:text-2xl xl:text-3xl'
    : isHorizontal
      ? 'text-lg md:text-xl'
    : isCompact
      ? 'text-base'
      : 'text-xl';
  const priceClassName = isPublicProfile ? 'text-xl lg:text-2xl' : isPanelCard
    ? 'text-2xl md:text-3xl xl:text-4xl'
    : isHorizontal
      ? 'text-xl md:text-[1.35rem]'
      : isCompact
        ? 'text-[1.15rem]'
        : 'text-[1.7rem]';
  const specsClassName = isPublicProfile ? 'mt-1.5 gap-x-4 gap-y-1 text-xs sm:text-sm' : isPanelCard
    ? 'mt-3 gap-x-5 gap-y-2 text-sm'
    : isHorizontal
    ? 'mt-1.5 gap-x-4 gap-y-1 text-xs'
    : isCompact
      ? 'mt-1.5 gap-x-3 gap-y-1 text-xs'
      : 'mt-3 gap-x-5 gap-y-2 text-sm';
  const tagsClassName = isHorizontal ? 'mt-1.5' : isCompact ? 'mt-2' : 'mt-3';
  const priceSectionClassName = isPublicProfile ? 'border-t border-sand-200 pt-2 dark:border-slate-800' : isPanelCard
    ? 'border-t border-sand-100 pt-2 dark:border-slate-800'
    : isHorizontal
    ? 'mt-0 border-t border-sand-100 pt-2.5 dark:border-slate-800'
    : isCompact
      ? 'border-t border-sand-100 pt-2 dark:border-slate-800'
      : 'border-t border-sand-100 pt-4 dark:border-slate-800';
  const contactButtonClassName = isCompact || isHorizontal
    ? 'gap-1 px-1.5 py-1.5 text-[11px]'
    : 'gap-1.5 px-2 py-2 text-xs';
  const primaryContactClassName = isPublicProfile
    ? 'inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold'
    : isHorizontal
    ? `inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg font-semibold ${contactButtonClassName}`
    : `inline-flex min-w-0 flex-1 items-center justify-center whitespace-nowrap rounded-lg font-semibold ${contactButtonClassName}`;

  async function shareListing() {
    const shareText = `Olha este imóvel na Potilar: ${displayTitle}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: displayTitle, text: shareText, url: detailUrl });
        return;
      }
    } catch {
      return;
    }
    try {
      await navigator.clipboard.writeText(detailUrl);
    } catch {
      window.open(`https://wa.me/?text=${encodeURIComponent(`${shareText} ${detailUrl}`)}`, '_blank', 'noopener,noreferrer');
    }
  }

  const phoneInPrimary = Boolean(phoneHref && !whatsappHref);
  const emailInPrimary = Boolean(emailHref && !whatsappHref && !phoneHref);
  const moreMenuItems: PropertyCardMoreMenuItem[] = [
    phoneHref && !phoneInPrimary
      ? { key: 'phone', href: phoneHref, label: 'Ligar', icon: Phone }
      : null,
    emailHref && !emailInPrimary
      ? { key: 'email', href: emailHref, label: 'Enviar e-mail', icon: Mail }
      : null,
    { key: 'share', label: 'Compartilhar anúncio', icon: Share2, onClick: () => void shareListing() },
    { key: 'report', href: reportHref, label: 'Denunciar anúncio', icon: Flag }
  ].filter(Boolean) as PropertyCardMoreMenuItem[];

  function showPreviousImage(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    setImageIndex((current) => (current === 0 ? images.length - 1 : current - 1));
  }

  function showNextImage(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    setImageIndex((current) => (current + 1) % images.length);
  }

  const contactRow = (
    <div className={isPublicProfile ? "flex min-w-0 flex-wrap items-center gap-2" : "flex min-w-0 items-center gap-1.5"}>
      {hasPotilarChat && (
        <ListingMessageButton
          listingId={listingIdForChat}
          ownerId={property.ownerId!}
          title={displayTitle}
          label="Chat"
          buttonClassName={`${primaryContactClassName} border border-ocean-200 bg-white text-ocean-700 transition hover:bg-ocean-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800`}
        />
      )}
      {whatsappHref ? (
        <a
          href={whatsappHref}
          target="_blank"
          rel="noreferrer"
          className={`${primaryContactClassName} bg-green-600 text-white transition hover:bg-green-700`}
        >
          <MessageCircle className={`${isCompact || isHorizontal ? 'h-3.5 w-3.5' : 'h-4 w-4'}`} aria-hidden="true" />
          WhatsApp
        </a>
      ) : null}
      {phoneHref && (isPublicProfile || !whatsappHref) ? (
        <a
          href={phoneHref}
          className={`${primaryContactClassName} border border-ocean-200 bg-white text-ocean-700 transition hover:bg-ocean-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800`}
        >
          <Phone className={`${isCompact || isHorizontal ? 'h-3.5 w-3.5' : 'h-4 w-4'}`} aria-hidden="true" />
          Ligar
        </a>
      ) : null}
      {emailHref && (isPublicProfile || (!whatsappHref && !phoneHref)) ? (
        <a
          href={emailHref}
          className={`${primaryContactClassName} border border-ocean-200 bg-white text-ocean-700 transition hover:bg-ocean-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800`}
        >
          <Mail className={`${isCompact || isHorizontal ? 'h-3.5 w-3.5' : 'h-4 w-4'}`} aria-hidden="true" />
          Email
        </a>
      ) : null}
      <PropertyCardMoreMenu items={moreMenuItems} compact={!isPublicProfile && (isCompact || isHorizontal)} profileCard={isPublicProfile} />
    </div>
  );

  const contactActions = hasContactActions || showAdvertiserLine ? (
    <div
      className={
        isPublicProfile
          ? 'mt-auto border-t border-sand-200 pt-2 dark:border-slate-800'
          : isHorizontal
          ? 'mt-2 border-t border-sand-100 pt-2.5 dark:border-slate-800'
          : isCompact
            ? 'mt-auto border-t border-sand-100 p-2.5 dark:border-slate-800'
            : 'mt-auto border-t border-sand-100 p-4 dark:border-slate-800'
      }
    >
      {showAdvertiserLine ? <AdvertiserContactLine property={property} compact={isCompact || isHorizontal} profileCard={isPublicProfile} /> : null}
      {hasContactActions ? contactRow : null}
    </div>
  ) : null;

  const imageBlock = (
    <div className={imageClassName}>
        {image.startsWith('data:') || image.startsWith('blob:') ? (
          <img src={image} alt={imageAlt} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
        ) : (
          <Image src={image} alt={imageAlt} unoptimized={unoptimizedImages} fill className="object-cover transition duration-500 group-hover:scale-105" />
        )}
        {panelHref && <Link href={panelHref} aria-label={'Abrir ficha: ' + cardTitle} className="absolute inset-0 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ocean-600" />}
        {!panelPreview && (
          <div className={isPublicProfile ? "absolute right-3 top-3 z-20" : "absolute right-2 top-2 z-20"}>
            <FavoriteButton
              propertyId={property.id}
              title={displayTitle}
              variant="icon"
              floatingClassName={favoriteButtonClassName}
            />
          </div>
        )}
        <div className={`absolute left-3 top-3 flex flex-wrap items-center ${isCompact ? 'gap-1 pr-10' : 'gap-1.5 pr-12'}`}>
          {showDestaquePresentation && (
            <span className={featuredBadgeClassName}>
              {featuredLabel}
            </span>
          )}
          <span className={`bg-sun-500 font-bold text-white ${isPublicProfile ? 'rounded-md px-2 py-1 text-xs' : isCompact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs'}`}>
            {property.transaction}
          </span>
          <span className={`bg-white/95 font-bold text-slate-800 ${isPublicProfile ? 'rounded-md px-2 py-1 text-xs' : isCompact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-xs'}`}>
            {property.propertyType}
          </span>
        </div>
        <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-slate-950/70 px-2 py-0.5 text-[11px] font-semibold text-white">
          <Camera className="h-3 w-3" aria-hidden="true" />
          {imageIndex + 1}/{images.length}
        </span>
        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={showPreviousImage}
              className={`absolute left-2 top-1/2 flex -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-slate-800 shadow-sm transition hover:bg-white ${
                isPublicProfile ? 'h-8 w-8' : isCompact ? 'h-6 w-6' : 'h-7 w-7'
              }`}
              aria-label="Ver foto anterior"
            >
              <ChevronLeft className={isCompact ? 'h-3.5 w-3.5' : 'h-4 w-4'} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={showNextImage}
              className={`absolute right-2 top-1/2 flex -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-slate-800 shadow-sm transition hover:bg-white ${
                isPublicProfile ? 'h-8 w-8' : isCompact ? 'h-6 w-6' : 'h-7 w-7'
              }`}
              aria-label="Ver próxima foto"
            >
              <ChevronRight className={isCompact ? 'h-3.5 w-3.5' : 'h-4 w-4'} aria-hidden="true" />
            </button>
          </>
        )}
      </div>
  );

  const detailsBlock = (
    <>
        <div>
          <h3 className={`${titleClassName} line-clamp-2 leading-snug ${isPublicProfile ? "font-bold text-blue-900 dark:text-blue-200" : "font-semibold text-ocean-700 dark:text-ocean-200"}`}>
            {cardTitle}
          </h3>
          <p
            className={`${isPublicProfile ? 'mt-1.5 text-sm' : isHorizontal ? 'mt-1 text-xs' : isCompact ? 'mt-1 text-xs' : 'mt-1.5 text-sm'} flex items-center gap-1.5 text-slate-500 dark:text-slate-400`}
          >
            <MapPin className={`${isHorizontal ? 'h-3.5 w-3.5' : 'h-4 w-4'} shrink-0`} />
            {property.location}, RN
          </p>
          {dateLabel && (
            <p className={`${isHorizontal || isCompact ? 'mt-0.5' : 'mt-1'} text-[11px] font-medium text-slate-400 dark:text-slate-500`}>
              {dateLabel}
            </p>
          )}
        </div>
        <div className={priceSectionClassName}>
          <span className={`block ${priceClassName} font-bold leading-tight ${isPublicProfile ? 'text-slate-900 dark:text-sand-50' : 'text-ocean-800 dark:text-sand-50'}`}>
            {formatPropertyPrice(property)}
          </span>
          <div className={`${specsClassName} flex flex-wrap items-center font-semibold text-slate-500 dark:text-slate-400`}>
            {showLayoutSpecs && (isPanelCard || property.bedrooms > 0) && (
              <span className="inline-flex items-center gap-1">
                <BedDouble className="h-4 w-4" />
                {property.bedrooms}
              </span>
            )}
            {showLayoutSpecs && (isPanelCard || property.bathrooms > 0) && (
              <span className="inline-flex items-center gap-1">
                <Bath className="h-4 w-4" />
                {property.bathrooms}
              </span>
            )}
            {(property.parking > 0 || (isPanelCard && showLayoutSpecs)) && (
              <span className="inline-flex items-center gap-1">
                <Car className="h-4 w-4" />
                {property.parking}
              </span>
            )}
            {property.areaSqm && (
              <span className="inline-flex items-center gap-1">
                <Ruler className="h-4 w-4" />
                {property.areaSqm} m²
              </span>
            )}
            {!showLayoutSpecs && (
              <span>{property.propertyType}</span>
            )}
          </div>
          {!isPanelCard && (showLayoutSpecs
            ? property.condoIncluded || property.isFurnished || property.isPetFriendly
            : extraFeatureTags.length > 0) && (
            <div className={`${tagsClassName} flex flex-wrap gap-1.5`}>
              {showLayoutSpecs ? (
                <>
                  {property.condoIncluded && (
                    <span className="rounded-full bg-ocean-50 px-2.5 py-1 text-[11px] font-semibold text-ocean-700 dark:bg-ocean-950/40 dark:text-ocean-200">
                      Condomínio incluso
                    </span>
                  )}
                  {property.isFurnished && (
                    <span className="rounded-full bg-sand-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      Mobiliado
                    </span>
                  )}
                  {property.isPetFriendly && (
                    <span className="rounded-full bg-sand-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      {isPublicProfile && <PawPrint className="mr-1 inline-block h-3.5 w-3.5" aria-hidden="true" />} Aceita pet
                    </span>
                  )}
                </>
              ) : (
                extraFeatureTags.map((feature) => (
                  <span
                    key={feature}
                    className="rounded-full bg-sand-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {feature}
                  </span>
                ))
              )}
            </div>
          )}
        </div>
    </>
  );

  const content = (
    <>
      {imageBlock}
      <div className={`flex flex-1 flex-col ${bodyPaddingClassName}`}>{detailsBlock}</div>
    </>
  );

  if (isHorizontal) {
    const detailsColumn = (
      <div className={`flex min-h-0 flex-col ${isPanelCard ? '' : 'h-full'} ${bodyPaddingClassName} md:col-start-2`}>
        {isUserListing && !panelHref ? (
          detailsBlock
        ) : (
          <Link href={panelHref ?? getListingHref(property)} className="block">
            {detailsBlock}
          </Link>
        )}
        {contactActions}
        {panelActions ? <div className="flex flex-wrap items-center gap-2 pt-1">{panelActions}</div> : null}
      </div>
    );

    return (
      <article className={cardShellClassName}>
        {imageBlock}
        {detailsColumn}
      </article>
    );
  }

  if (isUserListing) {
    return (
      <article className={cardShellClassName}>
        {content}
        {contactActions}
      </article>
    );
  }

  return (
    <article className={cardShellClassName}>
      <Link href={getListingHref(property)} className="flex min-h-0 flex-1 flex-col">
        {content}
      </Link>
      {contactActions}
    </article>
  );
}

