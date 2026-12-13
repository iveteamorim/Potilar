import { searchDetails } from './searchDetails';
import { headers } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/admin';

const searchFilters = [
  'q', 'city', 'transaction', 'propertyType', 'minPrice', 'maxPrice',
  'bedrooms', 'bathrooms', 'parking', 'minArea', 'petFriendly', 'furnished',
  'condoIncluded', 'virtualTour', 'saleMode'
];

export async function recordSearchOutcome(
  params: Record<string, string | string[] | undefined>,
  resultCount: number | null
) {
  const phrase = params.searchMode === 'phrase';
  if (!phrase && !searchFilters.some((key) => typeof params[key] === 'string' && params[key] !== '')) return;

  const requestHeaders = headers();
  if (
    requestHeaders.has('next-router-prefetch') ||
    requestHeaders.get('sec-purpose')?.includes('prefetch') ||
    requestHeaders.get('purpose')?.includes('prefetch')
  ) return;

  try {
    const { error } = await createAdminClient()
      .from('search_events')
      .insert({
        mode: phrase ? 'phrase' : 'filters',
        outcome: resultCount === null ? 'error' : resultCount === 0 ? 'empty' : 'results',
        result_count: resultCount,
        search_details: searchDetails(params)
      })
      .abortSignal(AbortSignal.timeout(1000));
    if (error) console.warn('[Potilar] Falha ao registrar busca:', error.code);
  } catch {
    // Recording a search must not prevent results from rendering.
  }
}
