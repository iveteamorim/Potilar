'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { template, labels, type Listing } from '@/lib/importBatches';
import { manage } from './actions';

export default function Manager({
  batch,
  rows,
  initial,
}: {
  initial: string;
  batch: string;
  rows: Listing[];
}) {
  const router = useRouter();
  const [ids, select] = useState<string[]>([]);
  const [action, choose] = useState(initial);
  const [value, setValue] = useState('');
  const [description, describe] = useState('');
  const [price, setPrice] = useState('');
  const [busy, wait] = useState(false);
  const [result, show] = useState<Awaited<ReturnType<typeof manage>>>();
  const valid = result?.items.filter((r) => r.valid).length || 0;
  async function submit(token?: string) {
    wait(true);
    try {
      show(await manage({ key: batch, ids, action, value, description, price }, token));
      if (token) router.refresh();
    } catch {
      show(undefined);
      window.alert('Falha ao consultar o lote. Atualize a página.');
    } finally {
      wait(false);
    }
  }
  function download() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF', template(rows)], { type: 'text/csv;charset=utf-8' }));
    a.download = 'galerias-potilar.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const field = 'w-full rounded-xl border p-3 dark:bg-slate-900';
  const button = 'rounded-xl bg-sky-800 px-5 py-3 font-semibold text-white disabled:opacity-50';
  return (
    <fieldset disabled={busy} onChange={() => show(undefined)} className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label>
          <input
            type="checkbox"
            checked={ids.length === rows.length}
            onChange={(e) => select(e.target.checked ? rows.map((r) => r.id) : [])}
          />{' '}
          Selecionar todos ({ids.length}/{rows.length})
        </label>
        <button onClick={download} className="underline">
          Baixar CSV com IDs e fotos
        </button>
      </div>
      <div className="max-h-80 divide-y overflow-auto rounded-xl border">
        {rows.map((r) => (
          <label key={r.id} className="flex cursor-pointer items-center gap-3 p-3">
            <input
              type="checkbox"
              checked={ids.includes(r.id)}
              onChange={(e) => select(e.target.checked ? [...ids, r.id] : ids.filter((id) => id !== r.id))}
            />
            <span>
              <strong>{r.title}</strong> · {labels[r.status] || 'Outro'} ·{' '}
              {r.price
                ? Number(r.price).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
                : 'Sob consulta'}{' '}
              · {r.images.length} fotos
              {r.listing_expires_at &&
                ' · Vence em ' +
                  new Date(r.listing_expires_at).toLocaleDateString('pt-BR', {
                    timeZone: 'America/Fortaleza',
                  })}
              <small className="block">{r.id}</small>
            </span>
          </label>
        ))}
      </div>
      <select
        aria-label="Ação"
        className={field}
        value={action}
        onChange={(e) => {
          choose(e.target.value);
          setValue('');
          describe('');
          setPrice('');
        }}
      >
        <option value="csv">Completar galerias por CSV</option>
        <option value="photos">Adicionar fotos por URL</option>
        <option value="edit">Editar dados e preço</option>
        <option value="pause">Pausar anúncios</option>
        <option value="resume">Reativar anúncios</option>
        <option value="expiry">Alterar vencimento</option>
      </select>
      {action === 'csv' && (
        <>
          <p>
            Use o ID da PotiLar e separe as fotos adicionais com |. Até 10 fotos por imóvel. As fotos atuais
            serão mantidas.
          </p>
          <input
            className="max-w-full"
            type="file"
            accept=".csv,text/csv"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              wait(true);
              setValue('');
              try {
                if (file) setValue(await file.text());
              } finally {
                wait(false);
              }
            }}
          />
        </>
      )}
      {['photos', 'csv', 'edit'].includes(action) && (
        <textarea
          className={field}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={
            action === 'csv' ? 'Cole o CSV' : action === 'photos' ? 'Uma URL por linha' : 'Novo título'
          }
        />
      )}
      {action === 'edit' && (
        <>
          <p>Campos em branco mantêm os valores atuais em todos os imóveis selecionados.</p>
          <textarea
            className={field}
            value={description}
            placeholder="Nova descrição"
            onChange={(e) => describe(e.target.value)}
          />
          <input
            className={field}
            value={price}
            inputMode="decimal"
            placeholder="Novo preço em R$"
            onChange={(e) => setPrice(e.target.value)}
          />
        </>
      )}
      {action === 'expiry' && (
        <input
          type="date"
          className={field}
          aria-label="Novo vencimento"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      )}
      <button className={button} disabled={!ids.length || busy} onClick={() => submit()}>
        {busy ? 'Processando…' : 'Ver prévia'}
      </button>
      {result && (
        <section aria-live="polite" className="space-y-3">
          <h2 className="text-xl font-semibold">
            {result.token ? 'Prévia' : 'Resultado'} · {valid} {result.token ? 'válidos' : 'salvos'} ·{' '}
            {result.items.length - valid} ignorados
          </h2>
          <div className="max-h-96 divide-y overflow-auto">
            {result.items.map((item, i) => (
              <div key={i} className="py-2">
                {!item.valid && <b className="text-red-600">Ignorado · </b>}
                {item.text}
                {item.images && (
                  <details>
                    <summary>Conferir fotos</summary>
                    {item.images.map((url, j) => (
                      <p key={j}>
                        {j + 1}. {url}
                      </p>
                    ))}
                  </details>
                )}
              </div>
            ))}
          </div>
          {result.token && valid > 0 && (
            <button className={button} onClick={() => submit(result.token)}>
              Confirmar alterações ({valid})
            </button>
          )}
        </section>
      )}
    </fieldset>
  );
}
