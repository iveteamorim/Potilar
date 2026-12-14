import Link from 'next/link';
import { adminOnly } from './access';
import { createAdminClient } from '@/lib/supabase/admin';
import { feedSummary } from '@/lib/crmSync.server';
import Review from './Review';
export const metadata = {
  title: 'Vincular anúncios ao XML | Admin',
  robots: { index: false, follow: false },
};
export default async function Page({ searchParams }: { searchParams?: { owner?: string } }) {
  await adminOnly();
  const { data, error } = await createAdminClient()
    .from('profiles')
    .select('id,full_name,company_name,account_type,email')
    .in('account_type', ['corretor', 'imobiliaria'])
    .order('full_name');
  const selected = data?.find((p) => p.id === searchParams?.owner);
  const feed = selected ? await feedSummary(selected.id).catch(() => undefined) : null;
  return (
    <main className="section-padding">
      <div className="mx-auto max-w-5xl space-y-6">
        <Link className="text-ocean-700 underline" href="/admin">
          Voltar ao painel
        </Link>
        <h1 className="text-3xl font-bold">Vincular anúncios existentes ao XML</h1>
        <p>Compare a carteira com o CRM antes de sincronizar. A prévia não altera os anúncios.</p>
        {error ? (
          <p role="alert">Não foi possível carregar as contas.</p>
        ) : (
          <form className="flex flex-wrap gap-3">
            <select
              aria-label="Anunciante"
              name="owner"
              defaultValue={selected?.id || ''}
              required
              className="min-w-0 flex-1 rounded-xl border p-3 dark:bg-slate-900"
            >
              <option value="">Selecione um anunciante</option>
              {data.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.company_name || p.full_name} · {p.email || p.id}
                </option>
              ))}
            </select>
            <button className="rounded-xl bg-ocean-700 px-5 py-3 text-white">Abrir carteira</button>
          </form>
        )}
        {selected &&
          (feed === undefined ? (
            <p>Não foi possível consultar a conexão XML.</p>
          ) : (
            <Review
              key={selected.id}
              owner={selected.id}
              name={selected.company_name || selected.full_name || selected.email}
              host={feed?.host}
            />
          ))}
      </div>
    </main>
  );
}
