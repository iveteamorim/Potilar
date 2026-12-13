import { describeSearch } from '@/lib/searchDetails';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

const outcomeLabels = {
  results: 'Com resultados',
  empty: 'Sem resultados',
  error: 'Erro na busca'
};

const dateTime = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'medium',
  timeZone: 'America/Fortaleza'
});

export default async function AdminSearchesPage() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/admin/buscas');

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (profile?.role !== 'admin') redirect('/admin');

  const { data: events, error } = await supabase
    .from('search_events')
    .select('id,created_at,mode,outcome,result_count,search_details')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(100);

  return (
    <main className="mx-auto w-full max-w-7xl space-y-5 px-4 py-8">
      <Link href="/admin" className="text-sm font-semibold text-ocean-700 dark:text-ocean-300">
        Voltar ao painel
      </Link>
      <h1 className="text-2xl font-bold">Buscas de imóveis</h1>
      <p className="text-sm text-slate-600 dark:text-slate-300">Últimas 100 buscas registradas, no horário do RN.</p>
      {error ? (
        <p role="alert">Não foi possível carregar o registro de buscas.</p>
      ) : events.length === 0 ? (
        <p>Nenhuma busca registrada.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-sand-200 dark:border-slate-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-sand-50 dark:bg-slate-900">
              <tr>
                <th scope="col" className="p-3">Data e hora</th>
                <th scope="col" className="p-3">O que buscaram</th>
                <th scope="col" className="p-3">Modo</th>
                <th scope="col" className="p-3">Status</th>
                <th scope="col" className="p-3">Imóveis</th>
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.id} className="border-t border-sand-100 dark:border-slate-800">
                  <td className="whitespace-nowrap p-3"><time dateTime={event.created_at}>{dateTime.format(new Date(event.created_at))}</time></td>
                  <td className="min-w-[16rem] max-w-lg break-words p-3 [overflow-wrap:anywhere]">
                    {event.search_details ? (
                      <>
                        {(event.search_details.searchText || event.search_details.q) && (
                          <p className="font-semibold">“{event.search_details.searchText || event.search_details.q}”</p>
                        )}
                        <p className="text-slate-600 dark:text-slate-300">{describeSearch(event.search_details)}</p>
                        {!Object.keys(event.search_details).length && 'Sem critérios informados'}
                      </>
                    ) : <span className="text-slate-500">Detalhes não registrados</span>}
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
