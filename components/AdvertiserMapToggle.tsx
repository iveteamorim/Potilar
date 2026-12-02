'use client';

import { useId, useState } from 'react';
import { ChevronDown, MapPin } from 'lucide-react';
import type { Property } from '@/data/properties';
import PropertyMap from '@/components/PropertyMapLoader';
import MapModalButton from '@/components/MapModalButton';

type Props = {
  items: Property[];
  desktop?: boolean;
};

export default function AdvertiserMapToggle({ items, desktop = false }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);

  return (
    <div className={desktop ? undefined : "rounded-xl border border-sand-200 bg-white dark:border-slate-800 dark:bg-slate-900"}>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className={desktop
          ? "inline-flex h-14 w-full items-center justify-center gap-2 border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-900 transition hover:border-ocean-300 hover:bg-ocean-50 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:hover:bg-slate-900"
          : "flex min-h-12 w-full items-center gap-2 rounded-xl px-4 text-left font-semibold text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ocean-700 dark:text-white"}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
      >
        <MapPin className="h-4 w-4" aria-hidden="true" />
        {desktop ? (open ? 'Ocultar mapa' : 'Ver no mapa') : 'Mapa'}
        {!desktop && <ChevronDown className={`ml-auto h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />}
      </button>

      {open && (
        <div
          id={id}
          className={desktop ? "relative mt-4 scroll-mt-28 overflow-hidden border border-sand-200 bg-white dark:border-slate-800" : "relative scroll-mt-28 overflow-hidden rounded-b-xl border-t border-sand-200 dark:border-slate-800"}
        >
          {items.length > 0 ? (
            <>
              <PropertyMap items={items} height={desktop ? "220px" : "320px"} mapActive />
              <MapModalButton items={items} floating />
            </>
          ) : (
            <p className="p-4 text-sm text-slate-600 dark:text-slate-300">Nenhum im&oacute;vel dispon&iacute;vel no mapa.</p>
          )}
        </div>
      )}
    </div>
  );
}
