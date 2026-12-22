import BackToPanel from '@/app/mi-cuenta/BackToPanel';
import type { Metadata } from 'next';
import Link from 'next/link';
import { confirmBrokerAccess } from '../actions';
import { validBrokerToken } from '@/lib/brokerPortfolio.server';

export const metadata: Metadata = {
  referrer: 'no-referrer',
  robots: { index: false, follow: false }
};

export default async function ConfirmBrokerAccessPage({ searchParams }: { searchParams?: { token?: string; estado?: string } }) {
  const token = searchParams?.token ?? '';
  const canConfirm = validBrokerToken(token);

  return (
    <main className="section-padding">
      <section className="glass-card mx-auto max-w-xl space-y-4 p-6">
        <BackToPanel />
        <h1 className="text-2xl font-semibold">Confirme seu acesso</h1>
        {canConfirm ? (
          <form action={confirmBrokerAccess} className="space-y-4">
            <input type="hidden" name="token" value={token} />
            {searchParams?.estado === 'senha' && <p role="alert">A senha n&atilde;o confere. Digite a senha que voc&ecirc; acabou de criar.</p>}
            {searchParams?.estado === 'reintentar' && <p role="alert">N&atilde;o foi poss&iacute;vel confirmar o e-mail. Tente novamente com este link enquanto estiver v&aacute;lido.</p>}
            <label className="block text-sm font-semibold">Senha que voc&ecirc; criou
              <input name="password" type="password" autoComplete="current-password" required
                className="mt-1 w-full rounded-xl border border-sand-200 px-3 py-2" />
            </label>
            <button type="submit" className="rounded-xl bg-ocean-700 px-5 py-3 font-semibold text-white">Confirmar meu e-mail</button>
          </form>
        ) : searchParams?.estado === 'admin' ? (
          <p role="alert">Abra o link do e-mail em uma janela privativa para confirmar o acesso fora da sess&atilde;o de Admin.</p>
        ) : (
          <>
            <p>Este link expirou, foi substitu&iacute;do por outro, j&aacute; foi usado ou est&aacute; inv&aacute;lido. Solicite uma nova confirma&ccedil;&atilde;o no primeiro acesso.</p>
            <Link href="/mi-cuenta/configurar-acesso" className="underline">Voltar para configurar acesso</Link>
          </>
        )}
      </section>
    </main>
  );
}
