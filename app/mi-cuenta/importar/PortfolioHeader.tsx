import Link from 'next/link';
import { ArrowLeft, FileSpreadsheet, Globe2, Link2, History, RefreshCw } from 'lucide-react';
const methods = [
  { id: 'xml', title: 'Link XML', Icon: Link2 },
  { id: 'planilha', title: 'Planilha', Icon: FileSpreadsheet },
  { id: 'portal', title: 'Link de outro portal', Icon: Globe2 },
  { id: 'update', title: 'Atualizar imóveis', Icon: RefreshCw },
  { id: 'history', title: 'Histórico', Icon: History },
] as const;

export function PortfolioHeader({ method }: { method: string }) {
  return (
    <>
      <Link
        href="/mi-cuenta"
        className="inline-flex items-center gap-2 text-sm font-semibold text-ocean-700 dark:text-ocean-200"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Voltar para minha conta
      </Link>

      <header className="text-center">
        <h1 className="font-display text-4xl font-bold text-slate-950 dark:text-white sm:text-5xl">
          Gerenciar carteira
        </h1>

        <p className="mt-3 text-base sm:text-xl text-slate-600 dark:text-slate-300">
          Importe, atualize e acompanhe seus imóveis em um só lugar.
        </p>
      </header>

      <nav
        aria-label="M&eacute;todos de importa&ccedil;&atilde;o"
        className="flex flex-wrap divide-x divide-sand-200 overflow-hidden rounded-xl border border-sand-200 dark:divide-slate-700 dark:border-slate-700"
      >
        {methods.map(({ id, title, Icon }) => (
          <Link
            key={id}
            href={
              id === 'history'
                ? '/mi-cuenta/importar/historico'
                : id === 'update'
                  ? '/mi-cuenta/importar/historico?atualizar=1'
                  : id === 'xml'
                    ? '/mi-cuenta/importar'
                    : '/mi-cuenta/importar?source=' + id
            }
            aria-current={method === id ? 'page' : undefined}
            className={
              'flex grow basis-1/3 sm:basis-auto min-h-11 items-center justify-center gap-1.5 px-2 py-2 text-center text-xs font-semibold transition sm:gap-3 sm:min-h-14 sm:text-base ' +
              (method === id
                ? 'bg-ocean-100 text-ocean-800 dark:bg-ocean-950 dark:text-ocean-100'
                : 'bg-white text-slate-700 hover:bg-sand-50 dark:bg-slate-900 dark:text-slate-200')
            }
          >
            <Icon className="hidden h-5 w-5 shrink-0 sm:block" aria-hidden="true" />
            {title}
          </Link>
        ))}
      </nav>
    </>
  );
}
