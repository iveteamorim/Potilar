'use client';

import { useState } from 'react';
import { useFormStatus } from 'react-dom';
import { manageXml, importListingsFromXml, previewXml } from './actions';

function Confirm({ sync }: { sync: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className="rounded-xl bg-ocean-700 px-5 py-3 font-semibold text-white disabled:opacity-60">
      {pending ? 'Processando…' : sync ? 'Confirmar e sincronizar' : 'Confirmar importação'}
    </button>
  );
}

export default function XmlImportForm({ initialSync, slots, connected = false }: { connected?: boolean; initialSync: boolean; slots: number | null }) {
  const [sync, setSync] = useState(initialSync);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof previewXml>>>();
  const view = result?.summary;
  return (
    <div className="space-y-4">
      <form className="space-y-4" onSubmit={async event => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setResult(undefined);
        try {
          setResult(await previewXml(url, sync, connected));
        } catch {
          setResult({ error: 'Não foi possível analisar o XML. Tente novamente.' });
        } finally {
          setBusy(false);
        }
      }}>
        {!connected && <>
        <label className="block font-bold" htmlFor="import-url">URL do XML</label>
        <input id="import-url" type="url" required autoComplete="off" disabled={busy} value={url}
          onChange={event => { setUrl(event.target.value); setResult(undefined); }}
          placeholder="https://seusite.com.br/imoveis.xml"
          className="min-h-12 w-full rounded-xl border border-sand-200 px-3 dark:bg-slate-950" />
        <label className="flex items-center gap-2 font-semibold">
          <input type="checkbox" checked={sync} disabled={busy}
            onChange={event => { setSync(event.target.checked); setResult(undefined); }} />
          Sincronizar automaticamente a cada 6 horas
        </label>
        </>}
        <p className="text-sm">A análise não altera anúncios. Confira os dados antes de confirmar.</p>
        <button disabled={busy} className="rounded-xl border border-ocean-600 px-5 py-3 font-bold disabled:opacity-60">
          {busy ? 'Analisando…' : 'Analisar XML'}
        </button>
      </form>
      {result?.error && <p role="alert">{result.error}</p>}
      {view && (
        <section className="space-y-3 border-t pt-4 text-sm">
          <h3 role="status" className="text-lg font-bold">Prévia de {view.total} imóveis</h3>
          <p>{view.total - view.inactive} ativos no XML · {view.inactive} inativos · {view.onRequest} sob consulta · {view.noPhotos} sem fotos</p>
          {view.mode === 'sync' && (
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
              <p>{view.added} novos para revisão · {view.updated} atualizações · {view.paused} pausas</p>
              <p>{view.skipped} ignorados por limite ou possível duplicidade.</p>
              {view.needsReview > 0 && <p>{view.needsReview} ativos no CRM permanecem pausados na PotiLar. Revise antes de reativar.</p>}
            </div>
          )}
          <ul className="divide-y">
            {view.sample.map((item, index) => (
              <li key={index} className="break-words py-2">
                <strong>{item.title} · {item.city}</strong>
                <p>{item.price ? item.price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : 'Sob consulta'} · {item.photos} fotos</p>
                <p>Quartos: {item.bedrooms ?? 'Não informado'} · Banheiros: {item.bathrooms ?? 'Não informado'}</p>
              </li>
            ))}
          </ul>
          {slots !== null && <p>Vagas disponíveis para novos anúncios: {slots}. A cota será conferida novamente na confirmação.</p>}
          <p>Novos anúncios seguem para revisão. Possíveis duplicatas podem ser ignoradas.</p>
          {sync && <p>Ao confirmar, a sincronização começa agora. Preços e fotos podem mudar. Anúncios vinculados marcados como vendidos, alugados ou retirados serão pausados.</p>}
          {(sync || (view.sample.length > 0 && slots !== 0)) && (
            <form action={connected ? manageXml : importListingsFromXml}>
              <input type="hidden" name="xml_url" value={url} />
              <input type="hidden" name="digest" value={view.digest} />
              {sync && <input type="hidden" name="action" value={connected ? 'run' : 'connect'} />}
              <Confirm sync={sync} />
            </form>
          )}
        </section>
      )}
    </div>
  );
}
