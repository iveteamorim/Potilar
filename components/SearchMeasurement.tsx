'use client';
import { useEffect } from 'react';
import { markSearch, scheduleSearch, type Receipt } from '@/lib/searchIntent';

export default function SearchMeasurement({ receipt }: { receipt: Receipt | null }) {
  useEffect(() => {
    let timer: number | undefined;
    function schedule() {
      window.clearTimeout(timer);
      timer = scheduleSearch(receipt);
    }
    function transaction(event: MouseEvent) {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const target =
        event.target instanceof Element ? event.target.closest('a[data-search-transaction]') : null;
      if (target instanceof HTMLAnchorElement)
        markSearch(new URL(target.href).searchParams, 'transaction', event.isTrusted);
    }
    document.addEventListener('click', transaction, true);
    window.addEventListener('potilar-search-intent', schedule);
    schedule();
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('click', transaction, true);
      window.removeEventListener('potilar-search-intent', schedule);
    };
  }, [receipt]);
  return null;
}
