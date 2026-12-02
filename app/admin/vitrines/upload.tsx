'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { parseBrokerPortfolio } from '@/lib/brokerPortfolio';
import { issueBrokerInvite, saveBrokerPortfolio } from './actions';

export default function PortfolioUpload({ portfolioSlug, inviteExpiresAt, mode = 'upload' }: { portfolioSlug?: string; inviteExpiresAt?: string | null; mode?: 'upload' | 'invite' }) {
  const router = useRouter();
  const [raw, setRaw] = useState('');
  const [preview, setPreview] = useState<ReturnType<typeof parseBrokerPortfolio>>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [invite, setInvite] = useState('');

  return <div className="space-y-4">
    {mode === 'upload' && <label className="block">Arquivo JSON
      <input type="file" accept=".json,application/json" disabled={busy} className="block"
        onChange={async event => {
          setError(''); setPreview(undefined);
          const file = event.target.files?.[0];
          if (!file) return;
          try {
            const text = await file.text();
            const batch = parseBrokerPortfolio(text);
            if (portfolioSlug && batch.slug !== portfolioSlug) throw new Error('Este arquivo pertence a outra vitrine.');
            setPreview(batch); setRaw(text);
          } catch (failure) {
            setError(failure instanceof Error ? failure.message : 'Arquivo inválido.');
          }
        }} />
    </label>}
    {error && <p role="alert">{error}</p>}
    {preview && <section className="space-y-3">
      <h2 className="font-semibold">{preview.name} · {preview.rows.length} fichas em rascunho</h2>
      {preview.photoUrl && <img src={preview.photoUrl} alt={preview.name} className="h-20 w-20 rounded-full object-cover" />}
      {preview.creci && <p>CRECI informado na origem: {preview.creci}</p>}
      <ol className="list-decimal space-y-2 pl-6">
        {preview.rows.map(row => <li key={row.sourceUrl}>
          <strong>{row.title}</strong> · {row.city} · {row.images.length} fotos
          {row.notes.map((note: string, index: number) => <p key={index}>{note}</p>)}
        </li>)}
      </ol>
      <button type="button" className="btn-primary" disabled={busy} onClick={async () => {
        setBusy(true); setError('');
        try {
          const result = await saveBrokerPortfolio(raw);
          if (result.error || !result.slug || !result.publicUrl) setError(result.error || 'Não foi possível guardar.');
          else {
            router.push('/mi-cuenta?vitrine=' + result.slug + '&secao=anuncios');
            router.refresh();
            setPreview(undefined);
          }
        } catch { setError('Não foi possível guardar.'); }
        finally { setBusy(false); }
      }}>Guardar rascunhos</button>
    </section>}
    {mode === 'invite' && portfolioSlug && <section className="space-y-3 rounded-lg border p-4">
      <h2 className="font-semibold">Convite privado</h2>
      {inviteExpiresAt && new Date(inviteExpiresAt) > new Date() && !invite && <p>Existe um convite ativo. Gerar outro invalida o anterior.</p>}
      <button type="button" disabled={busy} className="btn-primary" onClick={async () => {
        setBusy(true); setError('');
        try {
          const result = await issueBrokerInvite(portfolioSlug);
          if (result.error || !result.privateUrl) setError(result.error || 'Não foi possível emitir.');
          else { setInvite(result.privateUrl); router.refresh(); }
        } catch { setError('Não foi possível emitir.'); }
        finally { setBusy(false); }
      }}>Gerar novo convite de uso único (7 dias)</button>
      {invite && <p><input className="w-full" aria-label="Link privado" value={invite} readOnly /></p>}
    </section>}
  </div>;
}
