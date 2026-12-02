'use client';

import { useState } from 'react';
import { issueMarcusAccountHandoff } from './actions';

export default function MarcusAccountHandoff() {
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function issue() {
    setBusy(true);
    setError('');
    try {
      const result = await issueMarcusAccountHandoff();
      if (result.privateUrl) setLink(result.privateUrl);
      else setError(result.error ?? 'Link indisponivel.');
    } catch {
      setError('Nao foi possivel emitir o link.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-lg border p-4">
      <h2 className="text-lg font-semibold">Entregar conta de Marcus Travassos</h2>
      <p>O link permite confirmar o e-mail e assumir a conta com os 20 im&oacute;veis. Um novo link invalida o anterior.</p>
      <button type="button" className="btn-primary" disabled={busy} onClick={issue}>Gerar link de transfer&ecirc;ncia</button>
      {error && <p role="alert">{error}</p>}
      {link && <input className="w-full" aria-label="Link privado de transfer&ecirc;ncia" value={link} readOnly onFocus={(event) => event.target.select()} />}
    </section>
  );
}
