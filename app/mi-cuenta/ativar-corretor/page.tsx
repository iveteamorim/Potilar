import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { completeBrokerProfile } from './actions';

export default async function CompleteBrokerProfile({ searchParams }: {searchParams: {erro?: string}}) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email_confirmed_at) redirect('/login?next=/mi-cuenta/ativar-corretor');

  const { data: profile } = await supabase.from('profiles').select('account_type').eq('id', user.id).maybeSingle();
  if (profile?.account_type !== 'particular') redirect('/mi-cuenta#anuncios');

  const { data: portfolio } = await createAdminClient().from('broker_portfolios').select('creci')
    .eq('owner_id', user.id).maybeSingle();
  if (!portfolio) redirect('/mi-cuenta');

  return <main className="mx-auto max-w-lg space-y-4 p-6">
    <h1 className="text-2xl font-bold">Completar perfil de corretor</h1>
    <p>Você pode revisar os rascunhos enquanto o perfil profissional estiver pendente.</p>
    {searchParams.erro && <p role="alert">Não foi possível salvar. Confira seu CPF e CRECI.</p>}
    <form action={completeBrokerProfile} className="space-y-4">
      <label className="block">Seu CPF
        <input className="block w-full rounded border px-3 py-2" name="cpf" required inputMode="numeric" maxLength={14} />
      </label>
      <label className="block">Seu CRECI
        <input className="block w-full rounded border px-3 py-2" defaultValue={portfolio.creci ?? ''} name="creci" required maxLength={24} />
      </label>
      <button className="btn-primary">Salvar perfil de corretor</button>
    </form>
  </main>;
}
