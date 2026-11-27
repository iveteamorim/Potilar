import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { brokerClaimHash, brokerVerifiedCookie, validBrokerToken } from '@/lib/brokerPortfolio.server';
import { activeBrokerInvite } from '@/lib/brokerOtp.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { finishBrokerClaim } from './actions';
import ClaimStart from './start';

export const metadata: Metadata = {
  title: 'Resgatar vitrine | Potilar', robots: { index: false, follow: false }, referrer: 'no-referrer'
};

export default async function ClaimBrokerPortfolio({ searchParams }: {searchParams: {estado?: string}}) {
  const state = cookies().get(brokerVerifiedCookie)?.value ?? '';
  let needsPassword: boolean | null = null;
  if (validBrokerToken(state) && searchParams.estado !== 'invalido') {
    const { data: { user } } = await createClient().auth.getUser();
    const admin = createAdminClient();
    const { data: attempt } = await admin.from('broker_claim_attempts').select('email,claim_hash')
      .eq('state_hash', brokerClaimHash(state)).gt('expires_at', new Date().toISOString()).maybeSingle();
    if (user?.email_confirmed_at && attempt && attempt.email === user.email?.toLowerCase()
      && await activeBrokerInvite(attempt.claim_hash)) {
      const { data } = await admin.rpc('broker_claim_needs_password', { p_user: user.id });
      if (typeof data === 'boolean') needsPassword = data;
    }
  }

  return <main className="mx-auto max-w-lg space-y-4 p-6">
    <h1 className="text-2xl font-bold">Resgatar vitrine</h1>
    {searchParams.estado === 'enviado' ? <p>Abra o link enviado ao seu e-mail para continuar.</p>
      : needsPassword !== null ? <form action={finishBrokerClaim} className="space-y-4">
        {searchParams.estado === 'senha' && <p role="alert">Escolha uma senha válida com pelo menos 8 caracteres.</p>}
        {searchParams.estado === 'senhas-diferentes' && <p role="alert">As senhas precisam ser iguais.</p>}
        {searchParams.estado === 'erro' && <p role="alert">Não foi possível vincular a vitrine. Verifique sua conta ou tente novamente.</p>}
        {needsPassword && <>
          <label className="block">Crie sua senha
            <input type="password" name="password" minLength={8} maxLength={72} autoComplete="new-password" required className="block w-full rounded border px-3 py-2" />
          </label>
          <label className="block">Repita sua senha
            <input type="password" name="passwordConfirmation" minLength={8} maxLength={72} autoComplete="new-password" required className="block w-full rounded border px-3 py-2" />
          </label>
        </>}
        <button className="btn-primary">{needsPassword ? 'Criar senha e abrir Minha conta' : 'Vincular vitrine à minha conta'}</button>
      </form> : <ClaimStart sendFailed={searchParams.estado === 'envio'} />}
  </main>;
}
