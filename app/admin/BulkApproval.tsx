'use client';

import { useFormStatus } from 'react-dom';
import { approvePendingListings } from './actions';

function Submit({ count }: { count: number }) {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={pending || !count}
    className="min-h-11 rounded-xl bg-green-700 px-5 py-3 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-50">
    {pending ? 'Publicando…' : 'Aprovar todos os pendentes (' + count + ')'}
  </button>;
}

export default function BulkApproval({ ids, skipped, query, filter, snapshot }: {
  ids: string[]; skipped: number; query: string; filter: string; snapshot: string;
}) {
  const scope = query ? ' da busca “' + query + '”' : ' desta lista';
  return <form action={async formData => {
    if (!window.confirm('Aprovar e publicar agora ' + ids.length + ' anúncio(s) pendente(s)' + scope + '?')) return;
    formData.set('confirmed', 'yes');
    await approvePendingListings(formData);
  }} className="flex flex-col gap-3 rounded-2xl border border-sand-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
    <input type="hidden" name="ids" value={ids.join(',')} />
    <input type="hidden" name="q" value={query} />
    <input type="hidden" name="filtro" value={filter} />
    <input type="hidden" name="snapshot" value={snapshot} />
    <p className="text-sm text-slate-700 dark:text-slate-200">
      Apenas anúncios pendentes{scope}. A publicação será imediata.
      {skipped > 0 && <span className="block">{skipped} fora do lote por pagamento não confirmado.</span>}
    </p>
    <Submit count={ids.length} />
  </form>;
}
