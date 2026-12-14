'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

const Counts = createContext({ notifications: 0, messages: 0 });
export function useBrokerCounts() { return useContext(Counts); }

export function BrokerCounts({ children, unreadNotifications, unreadMessages, pendingDocuments, pendingXml }: {
  children: ReactNode;
  unreadNotifications: number;
  unreadMessages: number;
  pendingDocuments: boolean;
  pendingXml: boolean;
}) {
  const pathname = usePathname();
  const [counts, setCounts] = useState({ notifications: unreadNotifications, messages: unreadMessages });
  useEffect(() => {
    const supabase = createClient();
    let active = true;
    async function refreshCounts() {
      if (document.visibilityState !== 'visible') return;
      const { data, error } = await supabase.rpc('get_broker_notifications', { p_limit: 0 });
      if (active && !error && data) {
        setCounts({ notifications: Number(data.unread ?? 0), messages: Number(data.unread_messages ?? 0) });
      }
    }
    const interval = window.setInterval(refreshCounts, 20000);
    window.addEventListener('focus', refreshCounts);
    void refreshCounts();
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshCounts);
    };
  }, [pathname, unreadNotifications, unreadMessages]);
  const notificationCount = counts.notifications + Number(pendingDocuments) + Number(pendingXml);
  return <Counts.Provider value={{ notifications: notificationCount, messages: counts.messages }}>{children}</Counts.Provider>;
}

export function BrokerBadge({ kind }: { kind: 'notifications' | 'messages' }) {
  const count = useBrokerCounts()[kind];
  if (!count) return null;
  const label = kind === 'messages' ? 'mensagens não lidas' : 'notificações pendentes';
  return (
    <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-red-700 px-1.5 text-xs font-bold text-white"
      aria-label={count + ' ' + label}>
      {count > 99 ? '99+' : count}
    </span>
  );
}
