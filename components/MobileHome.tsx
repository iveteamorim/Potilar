'use client';
import { markSearch } from '@/lib/searchIntent';

import { cities } from '@/data/cities';
import { Calendar, Check, ChevronDown, Eye, Heart, Home, KeyRound, MapPin, Menu, MessageCircle, Search, ShieldCheck, SlidersHorizontal, Sparkles, UserRound, X } from 'lucide-react';
import { cleanSearchText } from '@/lib/searchDetails';
import { getPhraseSearchParams } from '@/lib/phraseSearch';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const transactions = [
  { value: 'Compra', label: 'Comprar', Icon: Home },
  { value: 'Aluguel', label: 'Alugar', Icon: KeyRound },
  { value: 'Temporada', label: 'Temporada', Icon: Calendar }
] as const;

const propertyTypes = ['', 'Casa', 'Apartamento', 'Terreno', 'Kitnet/Conjugado', 'Ponto comercial'] as const;
const searchModes = [
  { value: 'quick', label: 'Busca rápida', Icon: SlidersHorizontal },
  { value: 'phrase', label: 'Busca por frase', Icon: Sparkles }
] as const;
const phraseExamples = ['Apartamento perto da praia', 'Casa com piscina', 'Imóvel até R$ 300 mil'];

const menuLinks = [
  { label: 'Início', href: '/' },
  { label: 'Imóveis', href: '/imoveis' },
  { label: 'Anunciar', href: '/anunciar' },
  { label: 'Favoritos', href: '/mi-cuenta/favoritos' },
  { label: 'Corretores / Imobiliárias', href: '/imobiliarias' },
  { label: 'Contato', href: '/contato' },
  { label: 'Financiamento de imóveis', href: '/minha-casa-minha-vida' },
  { label: 'Segurança', href: '/seguranca' }
];

export default function MobileHome() {
  const router = useRouter();
  const pathname = usePathname();
  const [transaction, setTransaction] = useState<(typeof transactions)[number]['value']>('Compra');
  const [propertyType, setPropertyType] = useState('');
  const [city, setCity] = useState('');
  const [searchMode, setSearchMode] = useState<'quick' | 'phrase'>('quick');
  const [phrase, setPhrase] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuOpenedAt = useRef(0);

  function handleSearch(event: {isTrusted:boolean}) {
    if (searchMode === 'phrase') {
      if (phrase.trim()) {
        const params = getPhraseSearchParams(phrase, transaction);
        params.set('searchMode', 'phrase');
        params.set('searchText', cleanSearchText(phrase));
        markSearch(params, 'mobile', event.isTrusted);
        router.push(`/imoveis?${params}`);
      }
      return;
    }

    const params = new URLSearchParams();
    if (propertyType) params.set('propertyType', propertyType);
    if (transaction) params.set('transaction', transaction);
    if (city) params.set('city', city);
    markSearch(params, 'mobile', event.isTrusted);
    router.push(`/imoveis?${params.toString()}`);
  }

  function openChat() {
    router.push('/mi-cuenta/mensagens');
  }

  function openMenu() {
    menuOpenedAt.current = Date.now();
    setMenuOpen(true);
  }

  function closeMenu() {
    if (Date.now() - menuOpenedAt.current < 400) return;
    setMenuOpen(false);
  }

  const nav = [
    { label: 'Inicio', href: '/', icon: Home },
    { label: 'Buscas', href: '/imoveis', icon: Search },
    { label: 'Favoritos', href: '/mi-cuenta/favoritos', icon: Heart },
    { label: 'Chat', href: '/mi-cuenta/mensagens', icon: MessageCircle }
  ];

  return (
    <div className="bg-[#07194A] text-white">
      <div className="flex w-full items-center justify-between gap-3 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6">
        <Link href="/" className="flex min-w-0 items-center" aria-label="Potilar - Imoveis no Rio Grande do Norte">
          <span className="min-w-0">
            <span className="block truncate font-sans text-[1.65rem] font-black leading-none tracking-[-0.04em] max-[359px]:text-[1.4rem] md:text-[2.1rem]">
              <span className="text-white">Poti</span>
              <span style={{ color: '#44B536' }}>Lar</span>
            </span>
            <span className="mt-0.5 block truncate text-[11px] font-medium text-white/75 max-[359px]:text-[10px] md:text-sm">O portal de imóveis do RN</span>
          </span>
        </Link>
        <Link
          href="/mi-cuenta"
          aria-label="Minha conta"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#e7c56a] bg-[#fff6df] text-[#07194A] md:h-14 md:w-14"
        >
          <UserRound className="h-6 w-6 shrink-0 md:h-7 md:w-7" strokeWidth={2.25} aria-hidden="true" />
        </Link>
      </div>

      <div className="relative mx-auto h-52 w-full max-w-xl sm:h-72 md:h-96 md:max-w-none">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: "url('/images/ponta-negra-mobile.jpg')" }}
          role="img"
          aria-label="Ponta Negra, Natal (RN)"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#07194A]/25 via-[#07194A]/10 to-[#07194A]" />
        <div className="absolute inset-x-0 bottom-0 px-4 pb-3 md:px-8 md:pb-6">
          <h1 className="max-w-[18rem] font-sans text-[1.7rem] font-semibold leading-snug tracking-[-0.02em] text-white max-[359px]:max-w-none max-[359px]:text-[1.45rem] md:max-w-3xl md:text-4xl">
            Encontre o seu imóvel no Rio Grande do Norte
          </h1>
        </div>
      </div>

      <form className="mx-auto w-full max-w-xl space-y-4 bg-[#101a40] px-4 pb-5 pt-4 md:max-w-none md:space-y-6 md:px-8 md:pb-8 md:pt-6" onSubmit={(event) => {
        event.preventDefault();
        handleSearch(event);
      }}>
        <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 md:gap-x-10" role="group" aria-label="Modo de busca">
          {searchModes.map(({ value, label, Icon }) => (
            <button
              key={value}
              type="button"
              onClick={() => setSearchMode(value)}
              aria-pressed={searchMode === value}
              className={`inline-flex items-center gap-2 border-b-2 pb-2 text-sm font-bold md:text-lg ${searchMode === value ? 'border-[#C6EF3A] text-[#C6EF3A]' : 'border-transparent text-white/65'}`}
            >
              <Icon className="h-4 w-4 md:h-5 md:w-5" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-1 rounded-2xl border border-white/15 bg-[#0c2458] p-1 md:p-1.5">
          {transactions.map((option) => {
            const selected = transaction === option.value;
            const Icon = option.Icon;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={selected}
                onClick={() => setTransaction(option.value)}
                className={`inline-flex h-11 min-w-0 items-center justify-center gap-1 rounded-xl px-1 text-[13px] font-bold max-[359px]:gap-0.5 max-[359px]:px-0.5 max-[359px]:text-[11px] md:h-14 md:gap-2 md:text-lg ${
                  selected ? 'bg-[#C6EF3A] text-[#07194A]' : 'text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0 max-[359px]:h-3.5 max-[359px]:w-3.5 md:h-5 md:w-5" strokeWidth={2.25} aria-hidden="true" />
                {option.label}
              </button>
            );
          })}
        </div>

        {searchMode === 'quick' ? (
        <div className="grid gap-3 md:grid-cols-2">
        <label className="relative block">
          <span className="sr-only">Tipo de imóvel</span>
          <Home className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/70 md:left-4 md:h-5 md:w-5" aria-hidden="true" />
          <select
            value={propertyType}
            onChange={(event) => setPropertyType(event.target.value)}
            className="h-12 w-full appearance-none rounded-xl border border-white/15 bg-[#0c2458] pl-10 pr-10 text-sm font-semibold text-white outline-none md:h-14 md:pl-12 md:text-base"
          >
            {propertyTypes.map((type) => (
              <option key={type || 'todos'} value={type}>
                {type || 'Imóveis'}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/70 md:right-4 md:h-5 md:w-5" aria-hidden="true" />
        </label>

        <label className="relative block">
          <span className="sr-only">Cidade ou bairro</span>
          <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/70 md:left-4 md:h-5 md:w-5" aria-hidden="true" />
          <input
            list="mobile-rn-cities"
            value={city}
            onChange={(event) => setCity(event.target.value)}
            placeholder="Onde você quer buscar?"
            className="h-12 w-full rounded-xl border border-white/15 bg-[#0c2458] pl-10 pr-4 text-sm font-semibold text-white outline-none placeholder:font-medium placeholder:text-white/45 md:h-14 md:pl-12 md:text-base"
          />
          <datalist id="mobile-rn-cities">
            {cities.map((cityName) => (
              <option key={cityName} value={cityName} />
            ))}
          </datalist>
        </label>
        </div>
        ) : (
          <div className="space-y-3">
            <label htmlFor="mobile-search-phrase" className="block text-sm font-bold md:text-lg">
              Como é o imóvel que você procura?
            </label>
            <textarea
              id="mobile-search-phrase"
              value={phrase}
              onChange={(event) => setPhrase(event.target.value)}
              placeholder="Ex.: Casa com piscina em Natal, 3 quartos, até R$ 400 mil"
              aria-describedby="mobile-search-phrase-hint"
              maxLength={300}
              rows={2}
              className="w-full rounded-xl border border-white/20 bg-transparent p-3 text-base text-white placeholder:text-white/50 focus:border-[#C6EF3A] focus:outline-none"
            />
            <p id="mobile-search-phrase-hint" className="text-sm text-white/65">
              Experimente buscar:
            </p>
            <div className="flex flex-wrap gap-2">
              {phraseExamples.map((example) => (
                <button key={example} type="button" onClick={() => setPhrase(example)} className="rounded-full border border-white/25 px-3 py-2 text-xs text-white/90 hover:border-[#C6EF3A] md:text-sm">
                  {example}
                </button>
              ))}
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={searchMode === 'phrase' && !phrase.trim()}
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#C6EF3A] text-base font-bold text-[#07194A] disabled:opacity-60 md:h-16 md:text-2xl"
        >
          <Search className="h-5 w-5" aria-hidden="true" />
          Buscar imóveis
        </button>

        <Link
          href="/anunciar"
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border border-[#C6EF3A]/80 text-sm font-bold text-[#C6EF3A] md:h-14 md:text-base"
        >
          + Publique seu anúncio
        </Link>

        <div className="grid grid-cols-3 gap-2 pt-2 text-center">
          {[
            { label: '2 anúncios grátis', Icon: Check },
            { label: 'Mais visibilidade', Icon: Eye },
            { label: 'Leads exclusivos', Icon: ShieldCheck }
          ].map(({ label, Icon }) => (
            <div key={label} className="px-1">
              <Icon className="mx-auto h-5 w-5 text-[#C6EF3A]" aria-hidden="true" />
              <p className="mt-1 text-[11px] font-semibold leading-tight text-white/85 max-[359px]:text-[10px] md:text-sm">{label}</p>
            </div>
          ))}
        </div>
      </form>

      <nav
        className="fixed inset-x-0 bottom-0 z-50 border-t border-white/10 bg-[#091A49] pb-[env(safe-area-inset-bottom)]"
        aria-label="Navegação principal"
      >
        <div className="mx-auto grid w-full max-w-xl grid-cols-5">
          {nav.map((item) => {
            const active = item.label === 'Chat' ? pathname.startsWith('/mi-cuenta/mensagens') : item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
            const Icon = item.icon;
            const className = `flex min-h-11 min-w-0 flex-col items-center justify-center gap-1 px-0.5 py-2 text-[11px] font-semibold max-[359px]:text-[10px] ${active ? 'text-[#C6EF3A]' : 'text-white/70'}`;
            if (item.label === 'Chat') {
              return (
                <button key={item.label} type="button" onClick={openChat} className={className}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {item.label}
                </button>
              );
            }
            return (
              <Link key={item.label} href={item.href} className={className}>
                <Icon className="h-5 w-5" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={openMenu}
            className="flex min-h-11 min-w-0 flex-col items-center justify-center gap-1 px-0.5 py-2 text-[11px] font-semibold text-white/70 max-[359px]:text-[10px]"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
            Menu
          </button>
        </div>
      </nav>

      {menuOpen &&
        createPortal(
          <div className="fixed inset-0 z-[2000]">
            <button type="button" className="absolute inset-0 bg-slate-950/60" aria-label="Fechar menu" onClick={closeMenu} />
            <aside className="absolute bottom-0 right-0 top-0 z-10 flex w-[min(100%,20rem)] flex-col bg-[#EAF3FF] text-slate-900 shadow-2xl">
              <div className="flex items-center justify-between border-b border-[#091A49]/10 px-4 py-4">
                <p className="text-lg font-black tracking-[-0.04em]">
                  <span className="text-[#07194A]">Poti</span>
                  <span style={{ color: '#44B536' }}>Lar</span>
                </p>
                <button type="button" onClick={() => setMenuOpen(false)} className="inline-flex h-11 w-11 items-center justify-center" aria-label="Fechar menu">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="grid gap-1 overflow-y-auto p-3">
                {menuLinks.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className="rounded-xl px-3 py-3 text-base font-semibold text-slate-800"
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            </aside>
          </div>,
          document.body
        )}
    </div>
  );
}
