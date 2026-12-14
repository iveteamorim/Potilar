'use client';

import { useState } from 'react';
import { useFormState, useFormStatus } from 'react-dom';
import { configureBrokerAccess, type BrokerSetupState } from './actions';

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="inline-flex min-h-12 items-center justify-center rounded-xl bg-ocean-700 px-5 py-3 font-semibold text-white disabled:opacity-60">
      {pending ? 'Enviando...' : 'Enviar confirmação'}
    </button>
  );
}

export default function BrokerAccessForm({ invitation }: { invitation?: string }) {
  const [state, action] = useFormState(configureBrokerAccess, { status: 'idle' } as BrokerSetupState);
  const [resendFor, setResendFor] = useState<BrokerSetupState>();
  if (state.status === 'sent' && resendFor !== state) {
    return (
      <div className="space-y-3">
        <p role="status">Abra o e-mail mais recente e digite a senha que voc&ecirc; acabou de criar. O link vale por 20 minutos.</p>
        <button type="button" onClick={() => setResendFor(state)} className="text-sm font-semibold underline">Reenviar ou corrigir e-mail</button>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      {invitation && <input type="hidden" name="invitation" value={invitation} />}
      <p>Use seu e-mail e escolha a senha com que voc&ecirc; quer entrar na PotiLar.</p>
      {state.status === 'invalid' && <p role="alert">Confira o e-mail e digite a mesma senha nos dois campos. Use pelo menos 8 caracteres.</p>}
      {state.status === 'storage' && <p role="alert">N&atilde;o foi poss&iacute;vel solicitar a troca. Tente novamente em instantes.</p>}
      {state.status === 'busy' && <p role="alert">H&aacute; outra solicita&ccedil;&atilde;o em andamento. Aguarde um momento e tente novamente.</p>}
      {state.status === 'delivery' && <p role="alert">O servi&ccedil;o de e-mail recusou o envio. Tente novamente.</p>}
      {state.status === 'session' && <p role="alert">Sua sess&atilde;o de primeiro acesso terminou. Solicite um novo link de acesso.</p>}
      <label className="block text-sm font-semibold">Seu e-mail
        <input name="email" type="email" defaultValue={state.email} autoComplete="email" maxLength={254} required className="mt-1 w-full rounded-xl border border-sand-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900" />
      </label>
      <label className="block text-sm font-semibold">Nova senha
        <input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required className="mt-1 w-full rounded-xl border border-sand-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900" />
      </label>
      <label className="block text-sm font-semibold">Confirme a senha
        <input name="confirmation" type="password" autoComplete="new-password" minLength={8} maxLength={72} required className="mt-1 w-full rounded-xl border border-sand-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900" />
      </label>
      <SubmitButton />
    </form>
  );
}
