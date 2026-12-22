'use client';

import { useEffect, useState } from 'react';
import { markApprovalsRead } from './actions';

export default function ReadApprovals({ ids }: { ids: string[] }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!ids.length || failed) return;
    const start = window.scrollY;
    let sent = false;
    async function mark() {
      if (sent || document.visibilityState !== 'visible') return;
      sent = true;
      try {
        if (!await markApprovalsRead(ids)) setFailed(true);
      } catch {
        setFailed(true);
      }
    }
    function onScroll() {
      if (Math.abs(window.scrollY - start) >= 48) void mark();
    }
    // A short inbox may already fit on screen.
    const timer = window.setTimeout(() => {
      if (document.documentElement.scrollHeight <= window.innerHeight + 48) void mark();
    }, 2000);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('scroll', onScroll);
    };
  }, [ids, failed]);

  return failed ? (
    <button className="text-sm underline" onClick={() => void markApprovalsRead(ids).catch(() => setFailed(true))}>Tentar marcar aprovações como lidas novamente</button>
  ) : null;
}
