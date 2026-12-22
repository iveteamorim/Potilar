'use client';

import { useState } from 'react';
import { BadgeCheck } from 'lucide-react';
import { updateCreciVerification } from '@/app/admin/actions';

export default function CreciVerification({ ownerId, creci, verified }: {
  ownerId: string; creci?: string | null; verified: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!creci?.trim()) return null;

  async function toggle(number: string) {
    const prompt = verified ? 'Remover a verificação do CRECI' : 'Confirma que conferiu o registro do CRECI';
    if (!window.confirm(prompt + ' ' + number + '?')) return;
    setBusy(true);
    setError('');
    try {
      setError(await updateCreciVerification(ownerId, number, !verified) ?? '');
    } catch {
      setError('Não foi possível salvar. Atualize a página e confira seu acesso de administrador.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
      {verified && <span className="inline-flex items-center gap-1 font-semibold text-blue-700">
        <BadgeCheck aria-hidden className="h-5 w-5 fill-blue-500 text-white" />CRECI verificado
      </span>}
      <button type="button" disabled={busy} onClick={() => toggle(creci)}
        className="rounded-xl border border-ocean-200 px-3 py-2 font-semibold text-ocean-700 hover:bg-ocean-50 disabled:opacity-60 dark:text-ocean-100">
        {busy ? 'Salvando...' : verified ? 'Remover verificação' : 'Verificar CRECI'}
      </button>
      {error && <span role="alert" className="text-red-700">{error}</span>}
    </div>
  );
}
