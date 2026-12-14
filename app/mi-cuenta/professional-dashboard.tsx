import { BrokerBadge } from '@/components/BrokerCounts';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

export type DashboardLink = readonly [string, LucideIcon, string, 'default' | 'ai'];

export default function ProfessionalDashboard({
  displayName, planLabel, usageLabel, items, activeHref, aiCreditBalance = 0, footer, children
}: {
  displayName: string;
  planLabel: string;
  usageLabel: string;
  items: readonly DashboardLink[];
  activeHref: string;
  aiCreditBalance?: number;
  footer: ReactNode;
  children: ReactNode;
}) {
  return (
      <main className="bg-sand-50 py-8 dark:bg-slate-950">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 sm:px-6 desktop:grid-cols-[260px_1fr] lg:px-8">
          <aside className="professional-dashboard-sidebar h-fit border border-sand-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-sand-200 pb-4 dark:border-slate-800">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-ocean-600">Conta profissional</p>
              <h1 className="mt-2 text-xl font-semibold text-slate-950 dark:text-white">{displayName}</h1>
              <p className="mt-1 text-sm font-semibold text-slate-500">{planLabel}</p>
              <p className="mt-2 text-sm font-medium text-ocean-700 dark:text-ocean-200">{usageLabel}</p>
            </div>
            <nav className="mt-4 grid gap-1 text-sm font-semibold text-slate-700 dark:text-slate-200">
              {items.map(([label, Icon, href, kind]) => (
                <Link
                  key={String(label)}
                  href={href}
                  aria-current={href === activeHref ? 'page' : undefined}
                  className={`flex items-center gap-3 rounded-xl px-3 py-3 transition hover:bg-sand-50 dark:hover:bg-slate-800 ${
                    kind === 'ai'
                      ? 'border border-ocean-100 bg-ocean-50 text-ocean-800 shadow-sm dark:border-ocean-900 dark:bg-ocean-950/40'
                      : href === activeHref
                        ? 'bg-ocean-50 text-ocean-800 dark:bg-ocean-950/40'
                        : ''
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span className="min-w-0 flex-1">{label}</span>
                  {href === '/mi-cuenta/notificacoes' && <BrokerBadge kind="notifications" />}
                  {href === '/mi-cuenta/mensagens' && <BrokerBadge kind="messages" />}
                  {kind === 'ai' && (
                    <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-ocean-800 shadow-sm dark:bg-slate-900">
                      {aiCreditBalance}
                    </span>
                  )}
                </Link>
              ))}
            </nav>
            <div className="mt-5">{footer}</div>
          </aside>

          <section className="space-y-6">
            {children}
          </section>
        </div>
      </main>
  );
}
