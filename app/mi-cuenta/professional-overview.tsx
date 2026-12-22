import Link from 'next/link';
import { Eye, FileSpreadsheet, Plus } from 'lucide-react';

export function ProfessionalOverviewHeader({ accountLabel, publicPath, listingsPath, newListingPath, importPath }: {
  accountLabel: string;
  publicPath: string;
  listingsPath: string;
  newListingPath?: string;
  importPath?: string;
}) {
  return (<div className="border border-sand-200 bg-white px-4 py-3 sm:px-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-ocean-600">Painel {accountLabel}</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link href={publicPath} className="inline-flex items-center gap-2 rounded-lg bg-ocean-700 px-3 py-1.5 text-xs font-semibold text-white">
                    <Eye className="h-4 w-4" aria-hidden="true" />
                    Ver página pública
                  </Link>
                  {!newListingPath || !importPath ? <Link href={listingsPath} className="inline-flex items-center rounded-lg border border-ocean-200 px-3 py-1.5 text-xs font-semibold text-ocean-700">Revisar rascunhos</Link> : <>
                  <Link href={newListingPath} className="inline-flex items-center gap-2 rounded-xl bg-ocean-700 px-4 py-2 text-sm font-semibold text-white">
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Novo anúncio
                  </Link>
                  <Link href={importPath} className="inline-flex items-center gap-2 rounded-xl border border-ocean-200 px-4 py-2 text-sm font-semibold text-ocean-700">
                    <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                    Gerenciar carteira
                  </Link>
                  </>}
                </div>
              </div>
              <h2 className="mt-1 text-2xl font-semibold text-slate-950 dark:text-white">Visão geral</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Gerencie seus anúncios e acompanhe seus contatos.</p>
            </div>);
}

export function ProfessionalOverviewStats({ activeCount, totalPortfolio, aiCreditBalance }: {
  activeCount: number;
  totalPortfolio: number;
  aiCreditBalance: number;
}) {
  return (<div className="grid gap-4 md:grid-cols-3">
              {[
                ['Imóveis ativos', String(activeCount)],
                ['Valor da carteira', new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(totalPortfolio)],
                ['Créditos de IA', String(aiCreditBalance)]
              ].map(([label, value]) => (
                <div key={label} className="border border-sand-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-sm font-semibold text-slate-500">{label}</p>
                  <p className="mt-2 text-3xl font-semibold text-ocean-800">{value}</p>
                </div>
              ))}
            </div>);
}
