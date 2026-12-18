'use client';
import { markSearch } from '@/lib/searchIntent';

import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { PROPERTY_TYPES } from '@/lib/propertyTypes';
import { ChevronDown } from 'lucide-react';
import { cities } from '@/data/cities';

export type Filters = {
  code: string;
  neighborhood: string;
  community: string;
  q: string;
  propertyType: string;
  transaction: string;
  city: string;
  sort: string;
  minPrice: string;
  maxPrice: string;
  bedrooms: string;
  bathrooms: string;
  parking: string;
  minArea: string;
  petFriendly: string;
  furnished: string;
  condoIncluded: string;
  virtualTour: string;
};

const defaultFilters: Filters = {
  code: '', neighborhood: '', community: '',
  q: '',
  propertyType: '',
  transaction: '',
  city: '',
  sort: '',
  minPrice: '',
  maxPrice: '',
  bedrooms: '',
  bathrooms: '',
  parking: '',
  minArea: '',
  petFriendly: '',
  furnished: '',
  condoIncluded: '',
  virtualTour: ''
};

export default function PropertyFilters({ locations, children }: { locations: string[][]; children?: React.ReactNode }) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  const initial = useMemo(() => {
    return {
      propertyType: searchParams.get('propertyType') ?? '',
      code: searchParams.get('code') ?? '',
      neighborhood: searchParams.get('neighborhood') ?? '',
      community: searchParams.get('community') ?? '',
      q: searchParams.get('q') ?? '',
      transaction: searchParams.get('transaction') ?? '',
      city: searchParams.get('city') ?? '',
      sort: searchParams.get('sort') ?? '',
      minPrice: searchParams.get('minPrice') ?? '',
      maxPrice: searchParams.get('maxPrice') ?? '',
      bedrooms: searchParams.get('bedrooms') ?? '',
      bathrooms: searchParams.get('bathrooms') ?? '',
      parking: searchParams.get('parking') ?? '',
      minArea: searchParams.get('minArea') ?? '',
      petFriendly: searchParams.get('petFriendly') ?? '',
      furnished: searchParams.get('furnished') ?? '',
      condoIncluded: searchParams.get('condoIncluded') ?? '',
      virtualTour: searchParams.get('virtualTour') ?? ''
    } satisfies Filters;
  }, [searchParams]);

  const [filters, setFilters] = useState<Filters>(initial);

  useEffect(() => {
    setFilters(initial);
  }, [initial]);

  function pushParams(nextFilters: Filters, trusted: boolean) {
    const params = new URLSearchParams(searchParams.toString());
    params.delete('searchMode');
    params.delete('searchText');
    Object.entries(nextFilters).forEach(([key, value]) => {
      const trimmed = value.trim();
      if (trimmed) {
        params.set(key, trimmed);
      } else {
        params.delete(key);
      }
    });
    params.delete('page');
    markSearch(params, 'filters', trusted);
    router.push(`${pathname}?${params.toString()}`);
  }

  function updateParam(key: keyof Filters, value: string, trusted: boolean) {
    const nextFilters = { ...filters, code: '', [key]: value };
    if (key === 'city') nextFilters.neighborhood = '';
    if (key === 'city' || key === 'neighborhood') nextFilters.community = '';
    setFilters(nextFilters);
    pushParams(nextFilters, trusted);
  }


  function clearFilters() {
    const preservedTransaction = filters.transaction;
    const nextFilters = { ...defaultFilters, transaction: preservedTransaction };
    setFilters(nextFilters);
    const params = new URLSearchParams();
    if (preservedTransaction) params.set('transaction', preservedTransaction);
    router.push(params.toString() ? `${pathname}?${params.toString()}` : pathname);
  }

  const [showMap, setShowMap] = useState(false);
  const [byCode, setByCode] = useState(Boolean(initial.code));
  useEffect(() => setByCode(Boolean(initial.code)), [initial.code]);

  const cityRows = locations.filter(([city]) => !filters.city ||
    city.localeCompare(filters.city, 'pt-BR', { sensitivity: 'base' }) === 0);
  const neighborhoods = cityRows.map(row => row[1]);
  const communities = cityRows.filter(row => !filters.neighborhood || row[1] === filters.neighborhood).map(row => row[2]);

  function dropdown(key: keyof Filters, label: string, values: readonly string[], labels: Record<string,string> = {}) {
    const choices = Array.from(new Set([...values, filters[key]].filter(Boolean)));
    if (key === 'community' || key === 'neighborhood') choices.sort((a,b) => a.localeCompare(b,'pt-BR'));
    return (
      <label className="relative block">
        <select aria-label={label} value={filters[key]} disabled={!choices.length}
          className="h-11 w-full appearance-none rounded-md border border-slate-300 bg-transparent pl-3 pr-9 disabled:opacity-60 dark:border-slate-600 dark:bg-slate-900"
          onChange={event => updateParam(key, event.target.value, event.isTrusted)}>
          <option value="">{label}</option>
          {choices.map(value => <option key={value} value={value}>{labels[value] || value}</option>)}
        </select>
        <ChevronDown aria-hidden className="pointer-events-none absolute right-3 top-3 size-5 text-slate-400" />
      </label>
    );
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white text-[15px] text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
      <div className="grid grid-cols-2 gap-1">
        {['Busca','Código'].map((title,i) => (
          <button type="button" key={title} aria-pressed={byCode === Boolean(i)} onClick={() => setByCode(Boolean(i))}
            className={byCode === Boolean(i) ? 'h-12 font-semibold text-ocean-700 dark:text-ocean-300' : 'h-12 rounded-t-lg border-b border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800'}>
            {title}
          </button>
        ))}
      </div>
      {children && !byCode && (
        <div className="border-b border-slate-200 dark:border-slate-700">
          <label className="flex cursor-pointer items-center gap-3 px-5 py-4">
            <input type="checkbox" className="size-5 accent-ocean-700" checked={showMap} onChange={event => setShowMap(event.target.checked)} />
            Buscar no mapa
          </label>
          {showMap && children}
        </div>
      )}
      <form className="grid min-w-0 gap-4 p-5" onSubmit={event => {
        event.preventDefault();
        pushParams(byCode ? {...defaultFilters, code: filters.code.trim()} : {...filters, code:''}, event.isTrusted);
      }}>
        {byCode ? (
          <label className="grid gap-2">Código do anúncio
            <input required pattern=".*\S.*" placeholder="Ex. POT-1234ABCD" className="h-11 w-full rounded-md border border-slate-300 bg-transparent px-3"
              value={filters.code} onChange={e => setFilters({...filters, code:e.target.value})} />
          </label>
        ) : <>
          {dropdown('transaction','Finalidade',['Compra','Aluguel','Temporada'],{Compra:'Comprar',Aluguel:'Alugar'})}
          {dropdown('propertyType','Tipo de imóvel',PROPERTY_TYPES)}
          {dropdown('city','Cidade',cities)}
          {dropdown('neighborhood','Bairro',neighborhoods)}
          {dropdown('community','Condomínios',communities)}
          <fieldset className="min-w-0">
            <legend className="mb-2">Quartos</legend>
            <div className="grid grid-cols-4 divide-x divide-slate-300 overflow-hidden rounded-md border border-slate-300 dark:divide-slate-600 dark:border-slate-600">
              {['1','2','3','4'].map(n => (
                <button key={n} type="button" aria-pressed={filters.bedrooms === n}
                  className="h-11 hover:bg-ocean-50 aria-pressed:bg-ocean-700 aria-pressed:text-white dark:hover:bg-ocean-800"
                  onClick={e => updateParam('bedrooms',filters.bedrooms === n ? '' : n,e.isTrusted)}>{n}+</button>
              ))}
            </div>
          </fieldset>
          <fieldset className="min-w-0">
            <legend className="mb-2">{filters.transaction === 'Compra' ? 'Valor de venda' : filters.transaction === 'Aluguel' ? 'Valor do aluguel' : 'Valor do imóvel'}</legend>
            <div className="grid grid-cols-[52px_minmax(0,1fr)] overflow-hidden rounded-md border border-slate-300 dark:border-slate-600">
              <span className="row-span-2 grid place-items-center border-r dark:border-slate-600">R$</span>
              {(['minPrice','maxPrice'] as const).map((key,i) => (
                <input key={key} type="number" min="0" step="any" inputMode="decimal" aria-label={i ? 'Valor máximo' : 'Valor mínimo'}
                  placeholder={i ? 'Máximo' : 'Mínimo'} className="h-11 min-w-0 bg-transparent px-3 last:border-t dark:border-slate-600"
                  value={filters[key]} onChange={e => setFilters({...filters,[key]:e.target.value})} />
              ))}
            </div>
          </fieldset>
          <details>
            <summary className="cursor-pointer font-semibold text-ocean-700 dark:text-ocean-300">Mais filtros</summary>
            <div className="mt-3 grid gap-3">
              {dropdown('bathrooms','Banheiros',['1','2','3'],{'1':'1+','2':'2+','3':'3+'})}
              {dropdown('parking','Vagas de garagem',['1','2'],{'1':'1+','2':'2+'})}
              <input aria-label="Área mínima" type="number" min="0" placeholder="Área mínima (m²)" className="h-11 w-full rounded-md border bg-transparent px-3"
                value={filters.minArea} onChange={e => setFilters({...filters,minArea:e.target.value})} />
              {([['petFriendly','Aceita pet'],['furnished','Mobiliado'],['condoIncluded','Condomínio incluso'],['virtualTour','Com tour virtual 3D']] as const).map(([key,title]) => (
                <label key={key} className="flex items-center gap-2">
                  <input type="checkbox" checked={filters[key] === '1'} onChange={e => updateParam(key,e.target.checked ? '1' : '',e.isTrusted)} />
                  {title}
                </label>
              ))}
            </div>
          </details>
        </>}
        <button type="submit" className="h-12 rounded-lg bg-ocean-700 font-bold text-white hover:bg-ocean-800">{byCode ? 'Buscar por código' : 'Buscar imóveis'}</button>
        <button type="button" onClick={clearFilters} className="text-sm hover:underline">Limpar filtros</button>
      </form>
    </div>
  );
}
