import type { Metadata } from 'next';
import AnunciarForm from '@/components/AnunciarForm';
import styles from './listing.module.css';
import Link from 'next/link';
import { resolveCityPrefill } from '@/lib/cityPages';
import { PLANS, getFreeListingLimit, getLaunchPromoDeadlineLabel, isLaunchPromoActive } from '@/lib/plans';
import { isPropertyType } from '@/lib/propertyTypes';
import { createClient } from '@/lib/supabase/server';

export function generateMetadata(): Metadata {
  const promoActive = isLaunchPromoActive();
  const freeLimit = getFreeListingLimit();
  const promoDeadline = getLaunchPromoDeadlineLabel();
  const title = 'Anunciar imóvel grátis no Rio Grande do Norte';
  const description = promoActive
    ? `Anuncie imóvel grátis no Rio Grande do Norte (RN). Até ${freeLimit} anúncios grátis por 60 dias na Potilar, promoção até ${promoDeadline}. Casas, apartamentos, terrenos e temporada com contato direto.`
    : `Anuncie imóvel grátis no Rio Grande do Norte (RN). Até ${freeLimit} anúncios grátis por 60 dias na Potilar. Casas, apartamentos, terrenos e temporada com contato direto.`;

  return {
    title,
    description,
    keywords: [
      'anunciar imóvel grátis',
      'anunciar imóveis grátis',
      'anunciar imóvel grátis RN',
      'anunciar casa Rio Grande do Norte',
      'portal imóveis RN',
      'Potilar'
    ],
    alternates: {
      canonical: '/anunciar'
    },
    openGraph: {
      title: `${title} | Potilar`,
      description,
      url: '/anunciar',
      type: 'website',
      locale: 'pt_BR'
    }
  };
}

const VALID_REFERRALS = new Set(['arthur', 'isis']);

function normalizeReferral(ref?: string) {
  const value = ref?.trim().toLowerCase();
  return value && VALID_REFERRALS.has(value) ? value : '';
}

export default async function AnunciarPage({
  searchParams
}: {
  searchParams?: { ref?: string; cidade?: string; imovel?: string };
}) {
  let isAuthenticated = false;
  let defaultName = '';
  let defaultPhone = '';
  let defaultEmail = '';
  let defaultDocument = '';
  let accountType = 'particular';
  let isAdmin = false;
  const referralCode = normalizeReferral(searchParams?.ref);
  const defaultCity = resolveCityPrefill(searchParams?.cidade);
  const requestedPropertyType = searchParams?.imovel ?? '';
  const defaultPropertyType = isPropertyType(requestedPropertyType) ? requestedPropertyType : '';

  try {
    const supabase = createClient();
    const {
      data: { user }
    } = await supabase.auth.getUser();
    isAuthenticated = Boolean(user);

    if (user) {
      defaultEmail = user.email ?? '';
      const { data: profile } = await supabase
        .from('profiles')
        .select('full_name,phone,account_type,advertiser_document,role')
        .eq('id', user.id)
        .single();

      defaultName = profile?.full_name ?? '';
      defaultPhone = profile?.phone ?? '';
      defaultDocument = profile?.advertiser_document ?? '';
      accountType = profile?.account_type ?? 'particular';
      isAdmin = profile?.role === 'admin';
    }
  } catch {
    isAuthenticated = false;
  }

  const freeLimit = getFreeListingLimit();

  return (
    <main className={styles.page}>
      <div>
        <header className={styles.intro}>
          <h1>Anunciar imóvel grátis no Rio Grande do Norte</h1>
          {accountType === 'particular' && (
            <p>Publique até {freeLimit} anúncios grátis por {PLANS.listing.standardDurationDays} dias.</p>
          )}
          <div>Casas, apartamentos, terrenos e imóveis de temporada {defaultCity ? `em ${defaultCity}, RN` : 'em todo o RN'}.</div>
        </header>
        {isAuthenticated ? (
          <div>
            <AnunciarForm
              referralCode={referralCode}
              defaultName={defaultName}
              defaultPhone={defaultPhone}
              defaultEmail={defaultEmail}
              defaultDocument={defaultDocument}
              accountType={accountType}
              isAdmin={isAdmin}
              defaultCity={defaultCity}
              defaultPropertyType={defaultPropertyType}
            />
          </div>
        ) : (
          <div className="glass-card mx-auto w-full max-w-3xl space-y-4 p-6 text-center sm:p-8">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Crie sua conta para anunciar</h2>
            <p className="mx-auto max-w-2xl text-sm leading-7 text-slate-600 dark:text-slate-300">
              Para publicar e gerenciar seus anúncios, entre ou crie uma conta gratuita. Depois, clique em Anunciar imóvel dentro de Minha conta.
            </p>
            <Link href="/login" className="inline-flex w-full justify-center rounded-2xl bg-[#C6EF3A] px-5 py-3 text-sm font-bold text-[#07194A] desktop:bg-ocean-600 desktop:font-semibold desktop:text-white">
              Entrar ou criar conta
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}

