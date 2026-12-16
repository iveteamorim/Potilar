import { searchDetails } from './searchDetails';
import { duplicateWindow, searchKey, type SearchSource } from './searchMeasurement';

type Intent = { key: string; source: SearchSource; at: number; trusted: boolean; webdriver: boolean };
let pending: Intent | undefined;
let memoryId = '';
const recent = new Map<string, number>();

export function markSearch(params: URLSearchParams, source: SearchSource, trusted: boolean) {
  try {
    pending = undefined;
    if (document.visibilityState !== 'visible' || params.has('page')) return;
    const key = searchKey(searchDetails(Object.fromEntries(params)));
    if (key === '[]') return;
    pending = { key, source, trusted, webdriver: navigator.webdriver === true, at: Date.now() };
    window.dispatchEvent(new Event('potilar-search-intent'));
  } catch {
    /* Measurement must never interrupt navigation. */
  }
}

function browserId() {
  if (!memoryId) memoryId = crypto.randomUUID();
  try {
    const saved = JSON.parse(localStorage.getItem('potilar-search-browser') || 'null');
    if (saved?.until > Date.now() && /^[a-f0-9-]{36}$/.test(saved.id)) return saved.id as string;
    memoryId = crypto.randomUUID();
    localStorage.setItem(
      'potilar-search-browser',
      JSON.stringify({ id: memoryId, until: Date.now() + 30 * 86400000 }),
    );
  } catch {
    /* With storage disabled, estimate only within this document. */
  }
  return memoryId;
}

export type Receipt = { value: string; signature: string; fingerprint: string };
export function scheduleSearch(receipt: Receipt | null) {
  const intent = pending;
  if (!intent || !receipt || intent.key !== searchKey(JSON.parse(receipt.value).details)) return;
  return window.setTimeout(
    () => {
      if (
        intent !== pending ||
        Date.now() - intent.at > 30000 ||
        document.visibilityState !== 'visible' ||
        location.pathname !== '/imoveis'
      )
        return;
      pending = undefined;
      const params = new URLSearchParams(location.search);
      if (params.has('page') || searchKey(searchDetails(Object.fromEntries(params))) !== intent.key) return;
      const send = () => {
        const now = Date.now();
        const fingerprint = receipt.fingerprint;
        if ((recent.get(fingerprint) || 0) > now) return;
        for (const [k, until] of recent) if (until <= now) recent.delete(k);
        recent.set(fingerprint, now + duplicateWindow);
        try {
          const k = 'potilar-recent-searches';
          const previous = JSON.parse(localStorage.getItem(k) || '{}');
          if (previous[fingerprint] > now) return;
          const live = Object.entries(previous)
            .filter(([, until]) => Number(until) > now)
            .slice(-50);
          localStorage.setItem(
            k,
            JSON.stringify({ ...Object.fromEntries(live), [fingerprint]: now + duplicateWindow }),
          );
        } catch {
          /* In-memory deduplication remains active. */
        }
        const { source, trusted, webdriver } = intent;
        try {
          void fetch('/api/search-events', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              value: receipt.value,
              signature: receipt.signature,
              visitor: browserId(),
              source,
              trusted,
              webdriver,
            }),
            keepalive: true,
          }).catch(() => {});
        } catch {
          /* Ignore unavailable browser APIs. */
        }
      };
      // Serialize the short localStorage check across tabs when the browser supports it.
      if (navigator.locks) void navigator.locks.request('potilar-search', send).catch(send);
      else send();
    },
    intent.source === 'filters' ? 1100 : 250,
  );
}
