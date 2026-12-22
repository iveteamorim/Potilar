'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ChevronRight, FolderOpen, Plus } from 'lucide-react';

export type MobileBrokerListing = {
  id: string;
  title: string;
  location: string;
  image: string | null;
  status: string;
  statusLabel: string;
};

type MobileBrokerPanelProps = {
  firstName: string;
  roleLabel: string;
  photoUrl: string | null;
  publicPath: string | null;
  profilePath: string;
  canCreate: boolean;
  canImport: boolean;
  listings: MobileBrokerListing[];
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] ?? 'P').toUpperCase();
}

export default function MobileBrokerPanel({
  firstName,
  roleLabel,
  photoUrl,
  publicPath,
  profilePath,
  canCreate,
  canImport,
  listings,
}: MobileBrokerPanelProps) {
  const [tab, setTab] = useState<'published' | 'drafts'>('published');
  const visible = listings.filter((listing) => (tab === 'drafts' ? listing.status === 'draft' : listing.status === 'approved'));

  return (
    <div className="min-h-screen bg-[#F6F4F0] text-[#0B1B4A] desktop:hidden">
      <div className="px-5">
        <Link href={profilePath} className="mt-3 flex items-center gap-3">
          <span className="block h-16 w-16 shrink-0 overflow-hidden rounded-full bg-[#E7E2D8]">
            {photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photoUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-lg font-bold">{initials(firstName)}</span>
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-2xl font-bold tracking-tight">Olá, {firstName}</span>
            <span className="mt-0.5 block text-sm text-slate-500">{roleLabel}</span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
        </Link>


        {canCreate ? (
          <Link
            href="/anunciar"
            className="mt-5 flex h-14 items-center justify-center gap-2 rounded-2xl bg-[#07194A] text-base font-bold text-white"
          >
            <Plus className="h-5 w-5" strokeWidth={2.5} />
            Novo anúncio
          </Link>
        ) : (
          <Link
            href={profilePath}
            className="mt-5 flex h-14 items-center justify-center rounded-2xl bg-[#07194A] text-base font-bold text-white"
          >
            Completar cadastro
          </Link>
        )}

        {publicPath ? (
          <Link href={publicPath} className="mt-4 flex items-center justify-center gap-2 text-sm font-semibold text-[#1D4ED8]">
            Ver minha página pública
            <ExternalMark />
          </Link>
        ) : null}

        <div id="meus-anuncios" className="mt-8 flex items-end justify-between gap-3">
          <p className="font-sans text-2xl font-bold tracking-tight">Meus anúncios</p>
          <Link href="/mi-cuenta?secao=anuncios" className="text-sm font-semibold text-[#1D4ED8]">
            Ver todos
          </Link>
        </div>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => setTab('published')}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${tab === 'published' ? 'bg-[#44B536] text-white' : 'border border-slate-200 bg-white text-slate-600'}`}
          >
            Publicados
          </button>
          <button
            type="button"
            onClick={() => setTab('drafts')}
            className={`rounded-full px-4 py-2 text-sm font-semibold ${tab === 'drafts' ? 'bg-[#44B536] text-white' : 'border border-slate-200 bg-white text-slate-600'}`}
          >
            Rascunhos
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {visible.length === 0 ? (
            <div className="rounded-3xl bg-white px-4 py-8 text-center text-sm text-slate-500 shadow-sm">
              {tab === 'drafts' ? 'Nenhum rascunho por enquanto.' : 'Nenhum anúncio publicado por enquanto.'}
            </div>
          ) : (
            visible.map((listing) => (
              <article key={listing.id} className="flex gap-3 rounded-3xl bg-white p-3 shadow-sm">
                <div className="h-24 w-28 shrink-0 overflow-hidden rounded-2xl bg-[#E7E2D8]">
                  {listing.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={listing.image} alt="" className="h-full w-full object-cover" />
                  ) : null}
                </div>
                <div className="flex min-w-0 flex-1 flex-col">
                  <p className="line-clamp-2 font-sans text-base font-bold leading-tight">{listing.title}</p>
                  {listing.location ? <p className="mt-1 truncate text-sm text-slate-500">{listing.location}</p> : null}
                  <span className="mt-2 inline-flex w-fit rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                    {listing.statusLabel}
                  </span>
                  <Link href={`/mi-cuenta/editar/${listing.id}`} className="mt-auto self-end pt-2 text-sm font-bold text-[#1D4ED8]">
                    Editar
                  </Link>
                </div>
              </article>
            ))
          )}
        </div>

        {canImport ? (
          <Link href="/mi-cuenta/importar" className="mt-4 flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-4 text-base font-bold shadow-sm">
            <FolderOpen className="h-5 w-5" strokeWidth={1.75} />
            <span className="flex-1">Gerenciar carteira</span>
            <ChevronRight className="h-5 w-5 text-slate-400" />
          </Link>
        ) : null}
      </div>


    </div>
  );
}

function ExternalMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M14 5h5v5" />
      <path d="M19 5l-9 9" />
      <path d="M10 6H6v12h12v-4" />
    </svg>
  );
}
