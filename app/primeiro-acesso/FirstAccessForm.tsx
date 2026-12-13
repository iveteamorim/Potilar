'use client';

import { useEffect, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { redeemBrokerFirstAccess } from './actions';

function ContinueButton() {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending} className="rounded-xl bg-ocean-700 px-5 py-3 font-semibold text-white disabled:opacity-60">
    {pending ? 'Abrindo...' : 'Configurar meu acesso'}
  </button>;
}

export default function FirstAccessForm({ invalid, initialToken }: { invalid: boolean; initialToken: string | null }) {
  const [token, setToken] = useState<string | null>(initialToken);
  useEffect(() => {
    setToken(window.location.hash.slice(1) || initialToken || '');
  }, [initialToken]);

  if (invalid || (token !== null && !/^[a-zA-Z0-9_-]{43}$/.test(token))) {
    return <p role="alert">Este link expirou, j&aacute; foi usado ou est&aacute; inv&aacute;lido. Solicite um novo link &agrave; equipe da PotiLar.</p>;
  }
  if (!token) return <p role="status">Abrindo o convite...</p>;
  return <form action={redeemBrokerFirstAccess}>
    <input type="hidden" name="token" value={token} />
    <ContinueButton />
  </form>;
}
