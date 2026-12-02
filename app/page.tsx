import HeroSearch from '@/components/HeroSearch';
import MobileHome from '@/components/MobileHome';
import PwaInstallBanner from '@/components/PwaInstallBanner';
import FeaturedCarousel from '@/components/FeaturedCarousel';
import PropertyMap from '@/components/PropertyMapLoader';
import MobilePropertyMapToggle from '@/components/MobilePropertyMapToggle';
import { ArrowRight, Filter, Heart, Home, KeyRound, LayoutGrid, MapPin, Palmtree, ShieldCheck } from 'lucide-react';
import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { fetchApprovedListingRows } from '@/lib/fetchApprovedListings';
import { listingRowToProperty } from '@/lib/listings';
import { enrichPublicListings } from '@/lib/advertiserProfiles';
import { loadHomeFeaturedListings } from '@/lib/homeFeaturedListings';
import { orderListingsForDisplay } from '@/lib/propertyOrdering';
import type { Property } from '@/data/properties';
import Link from 'next/link';
import { getFreeListingLimit } from '@/lib/plans';
import { POTILAR_DEFINITION } from '@/lib/siteIdentity';
import agencyMatchImage from '@/components/ayudamosencontrarimobiliaria.jpg';
import NewsShareButtons from '@/components/NewsShareButtons';
import { BASE_URL } from '@/lib/config';
import { dedupeNewsArticles, fallbackNewsArticles, formatNewsDate, getNewsImageUrl, sanitizeNewsArticle, withUniqueNewsImages, type NewsArticle } from '@/data/news';


export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: {
    absolute: 'Potilar | Imóveis no Rio Grande do Norte'
  },
  description:
    'A Potilar é o portal de imóveis do Rio Grande do Norte. Encontre e anuncie casas, apartamentos, terrenos, pontos comerciais, aluguéis e temporada no RN.',
  alternates: {
    canonical: '/'
  }
};

type PublicListingRow = {
  id: string;
  owner_id?: string | null;
  slug?: string | null;
  title: string;
  property_type: Property['propertyType'];
  transaction: Property['transaction'];
  price: number;
  price_period?: Property['pricePeriod'] | null;
  bedrooms: number;
  bathrooms: number;
  parking: number;
  location: string;
  neighborhood?: string | null;
  community?: string | null;
  address_extra?: string | null;
  lat: number;
  lng: number;
  images: string[];
  featured_plan?: '7_days' | '30_days' | 'super_30_days' | null;
  featured_payment_status?: 'not_requested' | 'pix_pending' | 'confirmed' | null;
  featured_starts_at?: string | null;
  featured_expires_at?: string | null;
  contact_name?: string | null;
  contact_phone?: string | null;
  contact_whatsapp?: string | null;
  contact_email?: string | null;
  contact_methods?: string[] | null;
  description: string;
  features: string[];
  created_at?: string | null;
  updated_at?: string | null;
};

function toProperty(listing: PublicListingRow) {
  return listingRowToProperty({
    ...listing,
    owner_id: listing.owner_id ?? null,
    featured_plan: listing.featured_plan ?? null,
    featured_payment_status: listing.featured_payment_status ?? null,
    featured_starts_at: listing.featured_starts_at ?? null,
    featured_expires_at: listing.featured_expires_at ?? null,
    contact_name: listing.contact_name ?? null,
    contact_phone: listing.contact_phone ?? null,
    contact_whatsapp: listing.contact_whatsapp ?? null,
    contact_email: listing.contact_email ?? null,
    contact_methods: listing.contact_methods ?? []
  });
}

async function getApprovedListings(): Promise<Property[]> {
  try {
    const supabase = createClient();
    const data = await fetchApprovedListingRows(supabase, { withContact: false });
    const properties = orderListingsForDisplay((data as unknown as PublicListingRow[]).map(toProperty));
    try {
      return await enrichPublicListings(supabase, properties);
    } catch {
      return properties;
    }
  } catch {
    return [];
  }
}

type NewsRow = {
  slug: string;
  category: string;
  title: string;
  excerpt: string;
  content: string;
  image_url: string | null;
  source_name: string | null;
  source_url: string | null;
  published_at: string | null;
};

function newsRowToArticle(row: NewsRow): NewsArticle {
  const isOldAiDraft = row.excerpt.includes('Rascunho para revisao') || row.content.includes('Rascunho gerado automaticamente');

  return sanitizeNewsArticle({
    slug: row.slug,
    category: row.category,
    title: row.title,
    excerpt: isOldAiDraft
      ? `${row.title}. Entenda por que esse tema pode influenciar o mercado imobiliário no Rio Grande do Norte.`
      : row.excerpt,
    content: row.content.split('\n').filter(Boolean),
    imageUrl: getNewsImageUrl(row.category, row.image_url, row.slug),
    sourceName: row.source_name,
    sourceUrl: row.source_url,
    publishedAt: row.published_at
  });
}

async function getHomeNews(): Promise<NewsArticle[]> {
  try {
    const supabase = createClient();
    const rpc = await supabase.rpc('get_public_published_news');

    if (!rpc.error && rpc.data?.length) {
      return withUniqueNewsImages(dedupeNewsArticles((rpc.data as NewsRow[]).map(newsRowToArticle))).slice(0, 3);
    }

    const { data, error } = await supabase
      .from('news_articles')
      .select('slug,category,title,excerpt,content,image_url,source_name,source_url,published_at')
      .eq('status', 'published')
      .order('published_at', { ascending: false })
      .limit(3);

    if (error || !data?.length) return fallbackNewsArticles.slice(0, 3);
    return withUniqueNewsImages(dedupeNewsArticles((data as NewsRow[]).map(newsRowToArticle))).slice(0, 3);
  } catch {
    return fallbackNewsArticles.slice(0, 3);
  }
}

export default async function HomePage() {
  const approvedListings = await getApprovedListings();
  const newsArticles = await getHomeNews();
  const supabase = createClient();
  let featured = await loadHomeFeaturedListings(supabase, approvedListings);
  try {
    featured = await enrichPublicListings(supabase, featured);
  } catch {
    // Keep the dedicated featured set even if advertiser enrichment fails.
  }

  return (
    <main className="bg-[#EAF3FF] desktop:bg-white">
      <div className="desktop:hidden">
        <MobileHome />
      </div>
      <div className="hidden desktop:block">
        <HeroSearch />
      </div>

      <section className="hidden border-b border-sand-200 bg-white py-8 dark:border-slate-800 dark:bg-slate-950 desktop:block">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 sm:px-6 md:grid-cols-[1fr_auto] md:items-center">
          <div className="hidden md:block">
            <h2 className="mt-2 text-2xl font-semibold leading-tight text-slate-950 dark:text-white sm:text-3xl">
              Tem um imóvel no Rio Grande do Norte?
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300">
              {`Publique até ${getFreeListingLimit()} anúncios grátis na Potilar.`}
            </p>
          </div>
          <div className="space-y-2 text-center sm:text-left">
            <Link
              href="/anunciar"
              className="inline-flex w-full items-center justify-center rounded-2xl bg-ocean-700 px-6 py-4 text-sm font-bold text-white shadow-soft transition hover:bg-ocean-800 sm:w-auto"
            >
              Anunciar imóvel grátis
            </Link>
            <Link
              href="/quero-anunciar"
              className="block text-xs font-semibold text-ocean-700 underline-offset-4 hover:underline dark:text-ocean-300"
            >
              Quero ajuda para anunciar meu imóvel
            </Link>
          </div>
        </div>
      </section>

      <section className="bg-[#EAF3FF] px-4 pb-5 pt-5 dark:bg-slate-950 sm:px-6 sm:pb-6 sm:pt-16 desktop:bg-white desktop:px-8 desktop:pb-8 desktop:pt-20">
        <div className="mx-auto max-w-6xl">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">
              <span className="text-[#091A49] dark:text-white desktop:hidden">Destaques no RN</span>
              <span className="hidden desktop:inline">
                Imóveis em destaque
                {featured.length > 0 ? (
                  <span className="ml-2 text-base font-medium text-slate-500 dark:text-slate-400">
                    {featured.length}
                  </span>
                ) : null}
              </span>
            </h2>
            <Link
              href="/imoveis"
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-blue-700 px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 sm:px-5"
            >
              Ver todos
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
          {featured.length > 0 ? (
            <FeaturedCarousel items={featured} />
          ) : approvedListings.length > 0 ? (
            <div className="glass-card mt-6 p-6 text-sm text-slate-600 dark:text-slate-300">
              Nenhum imóvel em destaque no momento.
            </div>
          ) : (
            <div className="glass-card mt-6 p-6 text-sm text-slate-600 dark:text-slate-300">
              Nenhum imóvel publicado ainda.
            </div>
          )}
          <div className="mt-4 rounded-2xl border border-slate-200 bg-[#f1f4f8] px-5 py-4 dark:border-slate-800 dark:bg-slate-900 sm:px-7">
            <div className="grid gap-5 sm:grid-cols-3 sm:gap-8">
              {[
                { title: 'Imóveis verificados', text: 'Mais segurança para você', Icon: Home },
                { title: 'Contato direto', text: 'Fale direto com o anunciante', Icon: ShieldCheck },
                { title: 'Imóveis em todo o RN', text: 'Das praias ao interior', Icon: MapPin }
              ].map(({ title, text, Icon }) => (
                <div key={title} className="flex items-center gap-3">
                  <Icon className="h-9 w-9 shrink-0 text-ocean-800 dark:text-ocean-200" strokeWidth={1.75} aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold leading-tight text-ocean-900 dark:text-sand-50">{title}</p>
                    <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="bg-[#EAF3FF] px-4 pb-4 pt-6 dark:bg-slate-950 sm:px-6 sm:pb-16 sm:pt-8 desktop:bg-white desktop:px-8 desktop:pb-24 desktop:pt-10">
        <div className="mx-auto grid max-w-6xl items-center gap-0 desktop:grid-cols-[1.25fr_0.75fr]">
          <div className="overflow-hidden border border-sand-200 bg-sand-100 dark:border-slate-800 dark:bg-slate-900">
            <img
              src={agencyMatchImage.src}
              alt="Sala de imóvel preparada para venda"
              className="h-[300px] w-full object-cover object-[50%_30%] sm:h-[380px]"
            />
          </div>
          <div className="border border-sand-200 bg-white p-7 shadow-[0_18px_45px_rgba(15,23,42,0.12)] dark:border-slate-800 dark:bg-slate-900 desktop:-ml-12">
            <h2 className="text-2xl font-semibold leading-tight text-ocean-700 dark:text-ocean-300 sm:text-3xl">
              Recomendamos as imobiliárias mais adequadas para vender ou alugar seu imóvel
            </h2>
            <p className="mt-4 text-base leading-7 text-slate-600 dark:text-slate-300">
              A Potilar ajuda você a divulgar o anúncio e encontrar corretores ou imobiliárias do RN quando precisar de
              apoio profissional.
            </p>
            <Link href="/anunciar" className="mt-6 inline-flex text-base font-bold text-ocean-700 hover:text-ocean-900">
              Anunciar meu imóvel
            </Link>
          </div>
        </div>
      </section>

      <section className="bg-[#EAF3FF] px-4 pb-10 pt-4 dark:bg-slate-950 sm:px-6 sm:py-14 desktop:bg-white desktop:px-8 desktop:py-12">
        <div className="mx-auto grid max-w-6xl gap-8 desktop:grid-cols-[1fr_1.2fr]">
          <div className="hidden md:block">
            <h2 className="hidden text-3xl font-semibold text-ocean-700 dark:text-ocean-300 md:block">
              Busca por mapa
            </h2>
            <p className="mt-0 text-3xl font-semibold leading-tight text-ocean-700 dark:text-ocean-300 md:mt-4 md:text-2xl md:text-slate-900 md:dark:text-white">
              Encontre imóveis pela região que você procura.
            </p>
            <p className="mt-4 hidden text-sm text-slate-600 dark:text-slate-300 md:block">
              Veja os anúncios publicados no Rio Grande do Norte e use a localização para comparar cidades, bairros e
              oportunidades com mais clareza.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <Link
                href="/imoveis#mapa"
                className="inline-flex h-10 items-center gap-2 rounded-full bg-[#10243e] px-[18px] text-[13px] font-semibold text-white"
              >
                <LayoutGrid className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden="true" />
                Todos
              </Link>
              <Link
                href="/imoveis?transaction=Compra#mapa"
                className="inline-flex h-10 items-center gap-2 rounded-full border border-[#d7dee8] bg-white px-[18px] text-[13px] font-semibold text-[#10243e] dark:border-slate-700 dark:bg-slate-900 dark:text-sand-50"
              >
                <Home className="h-3.5 w-3.5 text-[#ef8f1f]" strokeWidth={2.25} aria-hidden="true" />
                Comprar
              </Link>
              <Link
                href="/imoveis?transaction=Aluguel#mapa"
                className="inline-flex h-10 items-center gap-2 rounded-full border border-[#d7dee8] bg-white px-[18px] text-[13px] font-semibold text-[#10243e] dark:border-slate-700 dark:bg-slate-900 dark:text-sand-50"
              >
                <KeyRound className="h-3.5 w-3.5 text-[#2bb8c7]" strokeWidth={2.25} aria-hidden="true" />
                Alugar
              </Link>
              <Link
                href="/imoveis?transaction=Temporada#mapa"
                className="inline-flex h-10 items-center gap-2 rounded-full border border-[#d7dee8] bg-white px-[18px] text-[13px] font-semibold text-[#10243e] dark:border-slate-700 dark:bg-slate-900 dark:text-sand-50"
              >
                <Palmtree className="h-3.5 w-3.5 text-[#7a9a7a]" strokeWidth={2.25} aria-hidden="true" />
                Temporada
              </Link>
            </div>
            <div className="mt-8 grid grid-cols-3 gap-4">
              {[
                {
                  title: 'Explore por localização',
                  text: 'Veja imóveis no mapa e nas proximidades.',
                  Icon: MapPin,
                  wrap: 'bg-[#e7f4fb]',
                  icon: 'text-[#3aa3d9]'
                },
                {
                  title: 'Compare oportunidades',
                  text: 'Encontre o imóvel ideal mais rápido.',
                  Icon: Filter,
                  wrap: 'bg-[#eaf6ec]',
                  icon: 'text-[#4f853a]'
                },
                {
                  title: 'Salve seus favoritos',
                  text: 'Guarde imóveis que você gosta.',
                  Icon: Heart,
                  wrap: 'bg-[#fff3dc]',
                  icon: 'text-[#ef8f1f]'
                }
              ].map(({ title, text, Icon, wrap, icon }) => (
                <div key={title} className="flex items-start gap-2.5">
                  <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${wrap}`}>
                    <Icon className={`h-4 w-4 ${icon}`} strokeWidth={2} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold leading-tight text-[#10243e] dark:text-sand-50">{title}</p>
                    <p className="mt-0.5 text-[12px] leading-snug text-slate-500 dark:text-slate-400">{text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="hidden md:block">
            <PropertyMap items={approvedListings} height="360px" />
          </div>
        </div>
        <div className="mx-auto mt-0 max-w-6xl md:hidden">
          <h2 className="mb-4 text-3xl font-semibold text-ocean-700 dark:text-ocean-300">
            Busca por mapa
          </h2>
          <MobilePropertyMapToggle items={approvedListings} height="360px" closedLabel="Abrir mapa" />
        </div>
      </section>

      <section className="bg-[#EAF3FF] px-4 pb-12 pt-6 dark:bg-slate-950 sm:px-6 sm:pb-16 sm:pt-10 desktop:bg-white desktop:px-8 desktop:pb-16 desktop:pt-8">
        <div className="mx-auto max-w-6xl">
          <div className="border-b border-sand-200 pb-4 dark:border-slate-800">
            <h2 className="text-3xl font-semibold text-slate-950 dark:text-white">
              Potilar <span className="text-slate-500">notícias</span>
            </h2>
            <p className="mt-3 text-base text-slate-600 dark:text-slate-300">
              Notícias e orientações sobre mercado imobiliário, aluguel e compra no RN.
            </p>
            <nav
              aria-label="Categorias de notícias"
              className="mt-5 flex flex-nowrap items-center gap-8 overflow-x-auto text-sm font-bold text-slate-600 dark:text-slate-300"
            >
              <Link href="/noticias?tema=mercado-imobiliario" className="whitespace-nowrap border-b-4 border-ocean-700 pb-3 text-ocean-700">
                Imobiliário
              </Link>
              <Link href="/noticias?tema=financiamento" className="whitespace-nowrap pb-3 transition hover:text-ocean-700">
                Financiamento
              </Link>
              <Link href="/noticias?tema=temporada" className="whitespace-nowrap pb-3 transition hover:text-ocean-700">
                Temporada
              </Link>
            </nav>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {newsArticles.map((article) => (
              <article key={article.slug} className="relative border border-sand-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                <img src={article.imageUrl} alt="" className="h-44 w-full object-cover" />
                <NewsShareButtons
                  slug={article.slug}
                  title={article.title}
                  url={`${BASE_URL}/noticias/${article.slug}`}
                  surface="card"
                  variant="icon"
                  className="absolute right-2 top-2 z-10"
                />
                <div className="p-5">
                  {formatNewsDate(article.publishedAt) && (
                    <p className="mb-3 text-xs font-bold uppercase tracking-[0.16em] text-ocean-600">
                      {formatNewsDate(article.publishedAt)}
                    </p>
                  )}
                  <h3 className="text-xl font-semibold leading-snug text-slate-950 dark:text-white">{article.title}</h3>
                  <Link href={`/noticias/${article.slug}`} className="mt-6 inline-flex text-base font-bold text-ocean-700">
                    Ler mais
                  </Link>
                </div>
              </article>
            ))}
          </div>

          <div className="mt-8 text-center">
            <Link href="/noticias" className="text-lg font-bold text-ocean-700">
              Ver mais notícias imobiliárias
            </Link>
          </div>
        </div>
      </section>

      <section className="border-y border-transparent bg-[#EAF3FF] py-6 dark:border-slate-800 dark:bg-slate-950 desktop:border-sand-200 desktop:bg-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-sm font-semibold text-slate-950 dark:text-white">Sobre a Potilar</h2>
          <p className="mt-2 max-w-4xl text-sm leading-7 text-slate-600 dark:text-slate-300">{POTILAR_DEFINITION}</p>
        </div>
      </section>

      <section className="section-padding bg-[#EAF3FF] dark:bg-slate-950 desktop:bg-white">
        <div className="mx-auto max-w-6xl rounded-3xl bg-ocean-700 px-6 py-10 text-white shadow-soft">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h3 className="text-2xl font-semibold">Quer divulgar seu imóvel?</h3>
              <p className="mt-2 text-sm text-sand-100">Publique seu anúncio e fale diretamente com interessados.</p>
            </div>
            <Link href="/anunciar" className="inline-flex rounded-full bg-white px-6 py-3 text-sm font-semibold text-ocean-700">
              Anunciar meu imóvel
            </Link>
          </div>
        </div>
      </section>
      <div className="h-16 bg-[#EAF3FF] desktop:hidden" aria-hidden="true" />
      <PwaInstallBanner />
    </main>
  );
}
