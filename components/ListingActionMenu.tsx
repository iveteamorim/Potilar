'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { ChevronDown, MoreHorizontal, Trash2 } from 'lucide-react';

export default function ListingActionMenu({ kind, children }: {
  kind: 'highlight' | 'more';
  children: ReactNode;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);

  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (menu.current?.open && event.target instanceof Node && !menu.current.contains(event.target)) {
        menu.current.open = false;
      }
    }

    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, []);

  return (
    <details ref={menu} className="relative"
      onKeyDown={event => {
        if (event.key === 'Escape' && menu.current?.open) {
          menu.current.open = false;
          summary.current?.focus();
        }
      }}>
      <summary ref={summary} aria-label={kind === 'more' ? 'Mais ações do anúncio' : undefined}
        className="inline-flex min-h-10 cursor-pointer list-none items-center gap-2 whitespace-nowrap rounded-xl border border-ocean-300 px-3 py-2 text-sm font-bold text-ocean-800 hover:bg-ocean-50 dark:border-slate-700 dark:text-ocean-200 dark:hover:bg-slate-800 [&::-webkit-details-marker]:hidden">
        {kind === 'highlight'
          ? <>Destacar anúncio <ChevronDown className="h-4 w-4" aria-hidden="true" /></>
          : <MoreHorizontal className="h-5 w-5" aria-hidden="true" />}
      </summary>
      <div className="absolute right-0 top-full z-30 mt-2 min-w-44 divide-y divide-sand-100 rounded-xl border border-sand-200 bg-white p-1 shadow-lg dark:divide-slate-800 dark:border-slate-700 dark:bg-slate-900 sm:left-auto sm:right-0">
        {children}
      </div>
    </details>
  );
}

export function ConfirmListingDeleteButton() {
  return (
    <button type="submit" onClick={event => {
      if (!window.confirm('Excluir este anúncio permanentemente?')) event.preventDefault();
    }} className="flex w-full items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-semibold text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950">
      <Trash2 className="h-4 w-4" aria-hidden="true" /> Excluir anúncio
    </button>
  );
}
