import { cities } from '@/data/cities';
import { legacyPatterns, originOf, summarize } from '@/lib/searchMeasurement';
import { describeSearch } from '@/lib/searchDetails';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

const originLabels = {
  human: 'Humana provável',
  automated: 'Automatizada',
  unknown: 'Indeterminada',
  legacy: 'Histórico não verificado',
};
const sourceLabels: Record<string, string> = {
  home: 'Início',
  mobile: 'Início móvel',
  filters: 'Filtros',
  transaction: 'Finalidade',
};
const outcomeLabels = {
  results: 'Com resultados',
  empty: 'Sem resultados',
  error: 'Erro na busca',
};

const dateTime = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'medium',
  timeZone: 'America/Fortaleza',
});

export default async function AdminSearchesPage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/admin/buscas');

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (profile?.role !== 'admin') redirect('/admin');

  const { data: events, error } = await supabase
    .from('search_events')
    .select('id,created_at,mode,outcome,result_count,search_details')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(100);

  const history = legacyPatterns(events ?? []);
  const stats = summarize(events ?? [], cities);
  return (
    <main className="mx-auto w-full max-w-7xl space-y-5 px-4 py-8">
      <Link href="/admin" className="text-sm font-semibold text-ocean-700 dark:text-ocean-300">
        Voltar ao painel
      </Link>
      <h1 className="text-2xl font-bold">Buscas de imóveis</h1>
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Últimos {events?.length ?? 0} registros (até 100, horário do RN). As métricas consideram apenas buscas
        humanas prováveis concluídas, inclusive as sem resultados.
      </p>
      {!error && (
        <section className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                ['Visitantes únicos estimados', stats.visitors],
                ['Buscas humanas prováveis', stats.count],
                ['Sem resultados', stats.empty],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="rounded-xl border border-sand-200 p-4 dark:border-slate-800">
                <p className="text-sm">{label}</p>
                <strong className="text-2xl">{stats.count ? value : '—'}</strong>
              </div>
            ))}
          </div>
          <p className="text-sm">
            Automatizadas ({stats.origins.automated}) · Indeterminadas ({stats.origins.unknown}) · Histórico
            não verificado ({stats.origins.legacy})
          </p>
          {stats.origins.legacy > 0 && (
            <details className="text-sm leading-6">
              <summary className="cursor-pointer font-semibold">Padrões no histórico não verificado</summary>
              <p>Pico de {history.peak} registros no mesmo segundo. Repetições de filtros ou frases na amostra, sem considerar a ordenação: {history.repetitions}.</p>
              <p>Essas coincidências podem envolver visitantes diferentes. Nenhum registro antigo entra nas métricas de demanda.</p>
            </details>
          )}
          {!!stats.count && (
            <div className="grid items-start gap-4 lg:grid-cols-[2fr_1fr]">
              <div className="overflow-auto rounded-xl border p-4 dark:border-slate-800">
                <h2 className="mb-3 font-semibold">Demanda por município</h2>
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr>
                      {['Município', 'Visitantes estimados', 'Buscas prováveis', 'Sem resultados'].map(
                        (label) => (
                          <th key={label} className="p-2">
                            {label}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {stats.places.map((place) => (
                      <tr key={place.name} className="border-t dark:border-slate-800">
                        <th scope="row" className="p-2 text-left font-medium">
                          {place.name}
                        </th>
                        <td className="p-2">{place.visitors.size}</td>
                        <td className="p-2">{place.count}</td>
                        <td className="p-2">{place.empty}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="rounded-xl border p-4 dark:border-slate-800">
                <h2 className="mb-3 font-semibold">Tipos de imóvel solicitados</h2>
                {stats.types.map(([type, n]) => (
                  <p key={type} className="flex justify-between gap-2 py-1 text-sm">
                    <span>{type}</span>
                    <strong>{n}</strong>
                  </p>
                ))}
                {!stats.types.length && <p className="text-sm">Nenhum tipo informado.</p>}
              </div>
            </div>
          )}
          <details className="text-sm leading-6">
            <summary className="cursor-pointer font-semibold">Como medimos as buscas?</summary>
            <p>
              Contamos interações no buscador com resultados carregados. A mesma combinação no mesmo navegador
              é contada uma vez em 60 segundos. Abrir links de páginas SEO, recarregar, ordenar ou paginar não
              conta.
            </p>
            <p>
              Um identificador aleatório por navegador dura até 30 dias. Um visitante pode aparecer em mais de
              um município. Dispositivos diferentes ou armazenamento desativado podem aumentar a estimativa.
            </p>
            <p>
              Robôs são identificados por sinais do navegador e pelo agente declarado. Visitas sem interação
              ficam fora deste registro. O histórico anterior não permite identificar visitantes nem confirmar
              a origem.
            </p>
          </details>
        </section>
      )}
      {error ? (
        <p role="alert">Não foi possível carregar o registro de buscas.</p>
      ) : events.length === 0 ? (
        <p>Nenhuma busca registrada.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-sand-200 dark:border-slate-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-sand-50 dark:bg-slate-900">
              <tr>
                <th scope="col" className="p-3">
                  Data e hora
                </th>
                <th scope="col" className="p-3">
                  O que buscaram
                </th>
                <th scope="col" className="p-3">
                  Origem
                </th>
                <th scope="col" className="p-3">
                  Modo
                </th>
                <th scope="col" className="p-3">
                  Status
                </th>
                <th scope="col" className="p-3">
                  Imóveis
                </th>
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.id} className="border-t border-sand-100 dark:border-slate-800">
                  <td className="whitespace-nowrap p-3">
                    <time dateTime={event.created_at}>{dateTime.format(new Date(event.created_at))}</time>
                  </td>
                  <td className="min-w-[16rem] max-w-lg break-words p-3 [overflow-wrap:anywhere]">
                    {event.search_details ? (
                      <>
                        {(event.search_details.searchText || event.search_details.q) && (
                          <p className="font-semibold">
                            “{event.search_details.searchText || event.search_details.q}”
                          </p>
                        )}
                        <p className="text-slate-600 dark:text-slate-300">
                          {describeSearch(event.search_details)}
                        </p>
                        {!Object.keys(event.search_details).length && 'Sem critérios informados'}
                      </>
                    ) : (
                      <span className="text-slate-500">Detalhes não registrados</span>
                    )}
                  </td>
                  <td className="p-3">
                    {originLabels[originOf(event)]}
                    {originOf(event) !== 'legacy' && (
                      <p className="text-xs text-slate-500">
                        {sourceLabels[event.search_details._source]} · {event.search_details._reason}
                      </p>
                    )}
                  </td>
                  <td className="p-3">{event.mode === 'phrase' ? 'Por frase' : 'Por filtros'}</td>
                  <td className="p-3">{outcomeLabels[event.outcome as keyof typeof outcomeLabels]}</td>
                  <td className="p-3">{event.result_count ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
