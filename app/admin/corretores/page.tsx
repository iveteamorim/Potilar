import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import AdminCorretoresPanel, { type AdminCorretorItem } from '@/components/AdminCorretoresPanel';
import { listAdminCreatedCorretores } from './actions';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Corretores | Admin',
  robots: { index: false, follow: false }
};

export default async function AdminCorretoresPage({
  searchParams
}: {
  searchParams?: { error?: string };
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

  let brokers: AdminCorretorItem[] = [];
  let loadError = '';

  try {
    const users = await listAdminCreatedCorretores();
    brokers = users.map((user) => {
      const metadata = user.user_metadata;
      const text = (key: string) => (typeof metadata[key] === 'string' ? metadata[key] : null);
      return {
        id: user.id,
        fullName: text('full_name') ?? 'Corretor',
        creci: text('creci'),
        phone: text('phone'),
        loginEmail: user.email,
        canSetAgency: user.canSetAgency,
        accessActivated: user.app_metadata.potilar_prepared_broker === true,
        accessGrantedAt: typeof user.app_metadata.potilar_access_activated_at === 'string'
          ? user.app_metadata.potilar_access_activated_at : text('access_granted_at')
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
            <h1 className="mt-3 text-3xl font-semibold text-slate-900 dark:text-white">Corretores</h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
              Cadastre corretores e imobiliárias só com o nome. Os documentos profissionais podem ser preenchidos depois em Minha conta.
            </p>
          </div>
          <Link href="/admin" className="inline-flex h-10 items-center rounded-2xl border border-ocean-200 px-4 text-sm font-semibold text-ocean-700">
            Voltar aos anúncios
          </Link>
        </div>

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
