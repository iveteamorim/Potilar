import { createHmac, timingSafeEqual } from 'node:crypto';
import { searchDetails } from './searchDetails';
import { classify, duplicateWindow, searchKey, sources } from './searchMeasurement';
import { createAdminClient } from '@/lib/supabase/admin';

function sign(value: string) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return '';
  return createHmac('sha256', key)
    .update('potilar-search-v2:' + value)
    .digest('hex');
}

// Rendering is read-only. Only a matching interaction can submit this signed result.
export function searchReceipt(params: Parameters<typeof searchDetails>[0], count: number | null) {
  const details = searchDetails(params);
  const key = searchKey(details);
  if (key === '[]' || params.page) return null;
  const value = JSON.stringify({
    details,
    count,
    mode: params.searchMode === 'phrase' ? 'phrase' : 'filters',
    at: Date.now(),
  });
  const signature = sign(value);
  return signature ? { value, signature, fingerprint: sign('query:' + key).slice(0, 32) } : null;
}

const recent = new Map<string, number>();
export async function recordInteraction(input: Record<string, unknown>, headers: Headers) {
  const { value, signature, visitor, source, trusted, webdriver } = input;
  if (
    typeof value !== 'string' ||
    value.length > 5000 ||
    typeof signature !== 'string' ||
    !/^[a-f0-9]{64}$/.test(signature) ||
    typeof visitor !== 'string' ||
    !/^[a-f0-9-]{36}$/.test(visitor) ||
    !sources.some((s) => s === source) ||
    typeof trusted !== 'boolean' ||
    typeof webdriver !== 'boolean'
  )
    return;
  const expected = sign(value);
  if (!expected || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return;
  const { details, count, mode, at } = JSON.parse(value);
  const now = Date.now();
  if (at > now + 5000 || now - at > 30 * 60_000) return;
  const { origin, reason } = classify(
    headers.get('user-agent') || '',
    webdriver,
    trusted,
    headers.get('sec-fetch-site') === 'same-origin',
  );
  const id = sign('visitor:' + visitor).slice(0, 32);
  const key = id + sign(searchKey(details));
  if ((recent.get(key) || 0) > now) return;
  for (const [k, until] of recent) {
    if (until > now && recent.size < 4096) break;
    recent.delete(k);
  }
  recent.set(key, now + duplicateWindow);
  const { error } = await createAdminClient()
    .from('search_events')
    .insert({
      mode,
      outcome: count === null ? 'error' : count === 0 ? 'empty' : 'results',
      result_count: count,
      search_details: {
        ...details,
        _version: '2',
        _origin: origin,
        _reason: reason,
        _source: source,
        _visitor: id,
      },
    })
    .abortSignal(AbortSignal.timeout(2000));
  if (error) {
    recent.delete(key);
    throw Error('search_insert');
  }
}
