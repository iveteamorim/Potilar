import {CourtesyAdmin} from './CourtesyAdmin';
import { ImportTabs } from '../ImportTabs';
import { getListingHref } from '@/lib/listingUrls';
import Link from 'next/link';
import { Search, Image as ImageIcon, Pencil } from 'lucide-react';
import { access, history, details } from '@/lib/importBatches.server';
import { labels } from '@/lib/importBatches';
import { PortfolioHeader } from '../PortfolioHeader';
import Manager from './Manager';

const path = '/mi-cuenta/importar/historico';
const field = 'rounded-xl border px-4 py-3 dark:bg-slate-900';
export default async function Page({
  searchParams: q,
}: {
  searchParams: { cortesia?: string; lote?: string; atualizar?: string; busca?: string; metodo?: string; acao?: string };
}) {
  const ctx = await access();
  const key = q.lote;
  const detail = key ? await details(ctx, key).catch(() => null) : null;
  const groups = detail ? [detail.group] : key ? [] : await history(ctx);
  if (!ctx.admin)
    return (
      <main className="section-padding">
        <div className="mx-auto max-w-4xl space-y-6 sm:space-y-9">
          <Link className="font-semibold text-ocean-700 dark:text-ocean-200" href={key ? path : '/mi-cuenta'}>
            ← {key ? 'Voltar ao histórico' : 'Voltar para minha conta'}
          </Link>
          <h1 className="text-center font-display text-4xl font-bold">
            {key ? 'Imóveis do lote' : 'Histórico de importações'}
          </h1>
          <ImportTabs method="history" />
          {!groups.length && <p>{key ? 'Lote indisponível.' : 'Você ainda não tem importações.'}</p>}
          {groups.map((g) => {
            const counts = new Map<string, number>();
            for (const row of g.rows) {
              const status = labels[row.status] || 'Outro';
              counts.set(status, (counts.get(status) || 0) + 1);
            }
            return (
              <section key={g.key} className="rounded-2xl border p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="font-semibold">
                      {new Date(g.date).toLocaleString('pt-BR', {
                        timeZone: 'America/Fortaleza',
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}{' '}
                      · {g.source}
                    </h2>
                    <p className="mt-1 text-sm">
                      {g.rows.length} {g.rows.length === 1 ? 'imóvel' : 'imóveis'} ·{' '}
                      {Array.from(counts, ([s, n]) => s + ' (' + n + ')').join(' · ')}
                    </p>
                  </div>
                  {!detail && (
                    <Link
                      className="rounded-xl bg-ocean-800 px-4 py-3 font-semibold text-white"
                      href={path + '?lote=' + encodeURIComponent(g.key)}
                    >
                      Ver imóveis
                    </Link>
                  )}
                </div>
                {detail && (
                  <ul className="mt-4 divide-y border-t">
                    {detail.rows.map((r) => (
                      <li key={r.id}>
                        <Link
                          className="flex flex-wrap items-center justify-between gap-2 py-4"
                          href={r.status === 'approved' ? getListingHref(r) : '/mi-cuenta/editar/' + r.id}
                        >
                          <span className="font-medium underline [overflow-wrap:anywhere]">{r.title}</span>
                          <span className="text-sm">{labels[r.status] || 'Outro'}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      </main>
    );
  const owners = Array.from(new Set(groups.map((g) => g.owner)));
  const names = new Map<string, string>();
  for (let i = 0; i < owners.length; i += 75) {
    const { data, error } = await ctx.db
      .from('profiles')
      .select('id,company_name,full_name')
      .in('id', owners.slice(i, i + 75));
    if (error) throw error;
    data.forEach((p) => names.set(p.id, p.company_name || p.full_name || p.id));
  }
  const sources = Array.from(new Set(groups.map((g) => g.source)));
  const visible = groups.filter(
    (g) =>
      (!q.metodo || q.metodo === g.source) &&
      [
        names.get(g.owner),
        g.key,
        new Date(g.date).toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza' }),
      ]
        .join(' ')
        .toLowerCase()
        .includes(
          String(q.busca || '')
            .trim()
            .toLowerCase(),
        ),
  );
  const link = (id: string) => path + '?atualizar=1&lote=' + encodeURIComponent(id);
  return (
    <main className="section-padding">
      <div className="mx-auto max-w-6xl space-y-6 sm:space-y-9">
        <PortfolioHeader method={q.atualizar || key ? 'update' : 'history'} />
        <section className="space-y-5 rounded-2xl border bg-white p-4 dark:bg-slate-900 sm:p-8 [overflow-wrap:anywhere]">
          <header>
            <h2 className="font-display text-3xl font-bold">
              {key ? 'Gerenciar lote' : q.atualizar ? 'Atualizar imóveis' : 'Histórico de importações'}
            </h2>
            {key ? (
              <Link className="underline" href={path}>
                ← Todos os lotes
              </Link>
            ) : (
              <p className="mt-1 text-slate-600 dark:text-slate-300">
                {q.atualizar
                  ? 'Escolha o lote que deseja atualizar.'
                  : 'Gerencie seus lotes e imóveis importados.'}
              </p>
            )}
          </header>
          {!key && (
            <form className="flex flex-col gap-3 sm:flex-row">
              {q.atualizar && <input type="hidden" name="atualizar" value="1" />}
              <input
                type="search"
                defaultValue={q.busca}
                name="busca"
                className={field + ' min-w-0 sm:w-1/2'}
                placeholder="Buscar lote ou anunciante"
              />
              <select aria-label="Método" defaultValue={q.metodo} name="metodo" className={field}>
                <option value="">Todos os métodos</option>
                {sources.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <button className="inline-flex items-center justify-center gap-2 rounded-xl bg-ocean-800 px-4 py-3 text-white">
                <Search size={18} />
                Buscar
              </button>
            </form>
          )}
          {!visible.length && <p>Nenhum lote disponível.</p>}
          {!!visible.length && (
            <div className="divide-y rounded-xl border text-sm">
              <div className="hidden grid-cols-12 gap-2 rounded-t-xl bg-slate-100 p-4 text-xs font-semibold uppercase dark:bg-slate-800 lg:grid">
                {['Anunciante', 'Data da importação', 'Método', 'Imóveis', 'Status', 'Ações'].map((h, i) => (
                  <span className={i === 5 ? 'col-span-3' : i === 3 ? 'col-span-1' : 'col-span-2'} key={h}>
                    {h}
                  </span>
                ))}
              </div>
              {visible.map((g) => {
                const counts = new Map<string, number>();
                g.rows.forEach((r) => {
                  const s = labels[r.status] || 'Outro';
                  counts.set(s, (counts.get(s) || 0) + 1);
                });
                return (
                  <div key={g.key} className="grid items-center gap-2 p-4 lg:grid-cols-12">
                    <strong className="lg:col-span-2">{names.get(g.owner) || g.owner}</strong>
                    <span className="lg:col-span-2">
                      {new Date(g.date).toLocaleString('pt-BR', {
                        timeZone: 'America/Fortaleza',
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </span>
                    <span className="lg:col-span-2">{g.source}</span>
                    <span>{g.rows.length} imóveis</span>
                    <span className="font-semibold text-teal-700 dark:text-teal-300 lg:col-span-2">
                      {Array.from(counts, ([s, n]) => s + ' (' + n + ')').join(' · ')}
                    </span>
                    <div className="flex flex-wrap items-center gap-3 text-ocean-800 dark:text-ocean-200 lg:col-span-3">
                      <Link className="underline" href={link(g.key) + '&acao=edit#imoveis'}>
                        Ver imóveis
                      </Link>
                      <Link
                        className="inline-flex items-center gap-2 rounded-lg border border-current p-2 font-semibold"
                        href={link(g.key) + '&acao=csv#imoveis'}
                      >
                        <ImageIcon size={16} />
                        Atualizar fotos
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {!key && visible.length === 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
              {visible[0].rows.length} imóveis neste lote
              <Link
                href={link(visible[0].key) + '&acao=edit#imoveis'}
                className="inline-flex items-center gap-2 rounded-lg bg-ocean-800 px-5 py-3 font-semibold text-white"
              >
                <Pencil size={18} />
                Editar lote
              </Link>
            </div>
          )}
          {detail && (
            <div id="imoveis" className="scroll-mt-24">
              <CourtesyAdmin owner={detail.group.owner} created={detail.group.date} batch={detail.group.key} count={detail.rows.length} result={q.cortesia}/>
              <Manager
                key={key + String(q.acao)}
                initial={q.acao === 'edit' ? 'edit' : 'csv'}
                batch={detail.group.key}
                rows={detail.rows}
              />
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
