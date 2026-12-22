import Link from 'next/link';
import { FileSpreadsheet, Globe2, History, Link2 } from 'lucide-react';
const methods = [
  { id: 'xml', title: 'Link XML', Icon: Link2 },
  { id: 'planilha', title: 'Planilha', Icon: FileSpreadsheet },
  { id: 'portal', title: 'Link de outro portal', Icon: Globe2 },
  { id: 'history', title: 'Histórico', Icon: History },
] as const;

export function ImportTabs({ method }: { method: string }) {
  return (
    <nav
      aria-label="M&eacute;todos de importa&ccedil;&atilde;o"
      className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-sand-200 overflow-hidden rounded-xl border border-sand-200 dark:divide-slate-700 dark:border-slate-700"
    >
      {methods.map(({ id, title, Icon }) => (
        <Link
          key={id}
          href={
            id === 'history'
              ? '/mi-cuenta/importar/historico'
              : id === 'xml'
                ? '/mi-cuenta/importar'
                : '/mi-cuenta/importar?source=' + id
          }
          aria-current={method === id ? 'page' : undefined}
          className={
            'flex min-h-11 items-center justify-center gap-1.5 px-2 py-2 text-center text-xs font-semibold transition sm:gap-3 sm:min-h-14 sm:text-base ' +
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
  );
}
