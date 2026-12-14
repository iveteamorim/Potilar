'use client';
import { useState } from 'react';
import { preview, confirm } from './actions';

export default function Review({ owner, name, host }: { owner: string; name: string; host?: string }) {
  const [url, setUrl] = useState('');
  const [view, setView] = useState<Awaited<ReturnType<typeof preview>>>(null);
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [done, setDone] = useState(false);
  const pairs = Object.entries(chosen).filter(([, key]) => key);
  const button = 'rounded-xl bg-ocean-700 px-5 py-3 font-semibold text-white disabled:opacity-50';
  async function run(save: boolean) {
    setBusy(true);
    setMessage('');
    try {
      if (save && view) {
        if (!(await confirm(owner, url, view.digest, pairs))) throw Error();
        setDone(true);
        setMessage(
          pairs.length + ' vínculo(s) salvo(s). A próxima sincronização atualizará os anúncios originais.',
        );
      } else {
        const data = await preview(owner, url);
        if (!data) throw Error();
        setView(data);
      }
    } catch {
      setMessage(
        save
          ? 'Não foi possível confirmar. Os dados podem ter mudado. Gere outra prévia.'
          : 'Confira a URL direta do XML, os códigos únicos, a cidade e o preço dos imóveis.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-5">
      <h2 className="text-xl font-semibold">{name}</h2>
      {!done && (
        <form
          className="flex flex-wrap items-center gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            setView(null);
            setChosen({});
            run(false);
          }}
        >
          {host ? (
            <span>XML conectado · {host}</span>
          ) : (
            <input
              className="min-w-0 flex-1 rounded-xl border p-3 dark:bg-slate-900"
              aria-label="URL do XML"
              type="url"
              required
              placeholder="URL do XML do CRM"
              value={url}
              disabled={busy}
              onChange={(event) => {
                setView(null);
                setUrl(event.target.value);
              }}
            />
          )}
          <button className={button} disabled={busy}>
            Gerar prévia
          </button>
        </form>
      )}
      {view && !done && (
        <>
          <p>
            {view.homes.length} anúncios para revisar · {view.linked} já vinculados · {view.options.length}{' '}
            códigos disponíveis em {view.host}
          </p>
          <p className="rounded-xl bg-ocean-50 p-4 text-ocean-900">
            Selecione apenas os pares corretos. A cada 6 horas, o XML poderá atualizar preços e fotos ou
            pausar imóveis retirados.{' '}
            {view.linkedOnly
              ? 'Somente os anúncios vinculados serão sincronizados. Não serão criados novos anúncios.'
              : 'A importação automática já ativa continua funcionando.'}
          </p>
          {view.homes.map((home) => {
            const option = view.options.find((o) => o.key === chosen[home.id]);
            const suggestions = view.options.filter((o) => home.suggestions.includes(o.key));
            const other = view.options.filter((o) => !home.suggestions.includes(o.key));
            const render = (o: (typeof view.options)[number]) => (
              <option
                key={o.key}
                value={o.key}
                disabled={pairs.some(([id, key]) => key === o.key && home.id !== id)}
              >
                {o.label}
              </option>
            );
            return (
              <article key={home.id} className="space-y-2 rounded-xl border p-4">
                <h3 className="font-semibold">
                  {home.label} · {home.photos} fotos
                </h3>
                <p className="text-sm">
                  {suggestions.length
                    ? suggestions.length + ' sugestão(ões) para revisar'
                    : 'Sem sugestão. Confira manualmente.'}
                </p>
                <select
                  aria-label={'Código XML de ' + home.label}
                  disabled={busy}
                  className="w-full rounded-lg border p-3 dark:bg-slate-900"
                  value={chosen[home.id] || ''}
                  onChange={(event) => setChosen({ ...chosen, [home.id]: event.target.value })}
                >
                  <option value="">Não vincular</option>
                  {!!suggestions.length && <optgroup label="Sugestões">{suggestions.map(render)}</optgroup>}
                  <optgroup label="Outros códigos">{other.map(render)}</optgroup>
                </select>
                {option && (
                  <p className={option.removed ? 'font-semibold text-red-700' : 'text-sm'}>
                    {option.label} ·{' '}
                    {option.removed
                      ? 'Este anúncio será pausado'
                      : option.photos
                        ? option.photos + ' fotos do XML'
                        : 'Manter fotos atuais'}
                  </p>
                )}
              </article>
            );
          })}
          <button className={button} disabled={busy || !pairs.length} onClick={() => run(true)}>
            Confirmar vínculos ({pairs.length})
          </button>
        </>
      )}
      {busy && <p role="status">Processando…</p>}
      {message && (
        <p role="status" className="rounded-xl border p-4">
          {message}
        </p>
      )}
    </section>
  );
}
