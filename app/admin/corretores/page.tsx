import CreciVerification from '@/components/CreciVerification';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import AdminCorretoresPanel, { type AdminCorretorItem } from '@/components/AdminCorretoresPanel';
import { listAdminCreatedCorretores } from './actions';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Contas | Admin',
  robots: { index: false, follow: false }
};

export default async function AdminCorretoresPage({
  searchParams
}: {
  searchParams?: { error?: string; creci?: string };
}) {
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) redirect('/login?next=/admin/corretores');

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single();
  if (profile?.role !== 'admin') {
    return (
      <main className="section-padding">
        <div className="mx-auto max-w-3xl glass-card p-8 text-center">
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Acesso restrito</h1>
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">Sua conta ainda não tem permissão de administrador.</p>
        </div>
      </main>
    );
  }

  const term = typeof searchParams?.creci === 'string' ? searchParams.creci.trim().slice(0, 40) : '';
  const digits = term.match(/\d{3,}/)?.[0];
  const matches = digits ? await createAdminClient().from('profiles')
    .select('id,full_name,company_name,creci,creci_verified')
    .in('account_type', ['corretor', 'imobiliaria'])
    .ilike('creci', '%' + digits + '%').order('creci').limit(30) : null;

  let brokers: AdminCorretorItem[] = [];
  let loadError = '';

  try {
    const users = await listAdminCreatedCorretores();
    brokers = users.map((user) => {
      const metadata = user.user_metadata;
      const text = (key: string) => (typeof metadata[key] === 'string' ? metadata[key] : null);
      return {
        id: user.id,
        accountType: user.accountType,
        canRestore: user.accountType === 'particular' && text('account_type') === 'corretor',
        fullName: text('full_name') ?? 'Corretor',
        creci: user.creci ?? null,
        verified: user.verified,
        phone: text('phone'),
        loginEmail: user.email,
        accessGrantedAt: text('access_granted_at')
      } satisfies AdminCorretorItem;
    });
  } catch (error) {
    loadError = error instanceof Error ? error.message : 'Não foi possível carregar a lista.';
  }

  return (
    <main className="section-padding">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-ocean-600">Admin</p>
            <h1 className="mt-3 text-3xl font-semibold text-slate-900 dark:text-white">Contas de anunciantes</h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
              Escolha o tipo de conta para o lote. Os documentos podem ser informados depois.
            </p>
          </div>
          <Link href="/admin" className="inline-flex h-10 items-center rounded-2xl border border-ocean-200 px-4 text-sm font-semibold text-ocean-700">
            Voltar aos anúncios
          </Link>
        </div>

        <section className="glass-card space-y-3 p-5">
          <form action="/admin/corretores" method="get" className="flex flex-wrap items-end gap-3">
            <label className="min-w-0 flex-1 text-sm font-semibold">Verificação de CRECI
              <input name="creci" defaultValue={term} required maxLength={40} placeholder="Número do CRECI"
                className="mt-2 block w-full rounded-xl border border-sand-200 bg-transparent px-3 py-2" />
            </label>
            <button className="rounded-xl bg-ocean-700 px-4 py-2 text-sm font-semibold text-white">Buscar</button>
          </form>
          {term && !digits && <p>Digite pelo menos três números seguidos.</p>}
          {matches?.error && <p role="alert">Não foi possível consultar os registros.</p>}
          {matches?.data?.length === 0 && <p>Nenhum registro encontrado.</p>}
          {matches?.data?.map(row => (
            <div key={row.id} className="border-t border-sand-200 pt-3">
              <strong>{row.company_name || row.full_name || 'Anunciante'}</strong> · {row.creci}
              <CreciVerification ownerId={row.id} creci={row.creci} verified={row.creci_verified === true} />
            </div>
          ))}
        </section>

        {searchParams?.error && (
          <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{searchParams.error}</p>
        )}

        {loadError ? (
          <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">{loadError}</p>
        ) : (
          <AdminCorretoresPanel brokers={brokers} />
        )}
      </div>
    </main>
  );
}
