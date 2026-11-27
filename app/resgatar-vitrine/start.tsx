'use client';

import { useEffect, useRef, useState } from 'react';
import { brokerInviteAvailable, requestBrokerConfirmation } from './actions';

export default function ClaimStart({ sendFailed }: {sendFailed: boolean}) {
  const [invite, setInvite] = useState<string | null>();
  const inviteToken = useRef('');
  useEffect(() => {
    const token = inviteToken.current || window.location.hash.slice(1);
    inviteToken.current = token;
    if (!token) {
      setInvite(null);
      return;
    }
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    brokerInviteAvailable(token).then(active => setInvite(active ? token : null)).catch(() => setInvite(null));
  }, []);
  if (invite === undefined) return <p>Verificando convite…</p>;
  if (!invite) return <p>Este convite expirou, já foi usado ou não está disponível.</p>;
  return <form action={requestBrokerConfirmation} className="space-y-4">
    {sendFailed && <p role="alert">Não foi possível enviar o link. Tente novamente.</p>}
    <input type="hidden" name="invite" value={invite} />
    <label className="block">Seu e-mail
      <input type="email" name="email" required autoComplete="email" maxLength={254} className="block w-full rounded border px-3 py-2" />
    </label>
    <button className="btn-primary">Enviar link de confirmação</button>
  </form>;
}
