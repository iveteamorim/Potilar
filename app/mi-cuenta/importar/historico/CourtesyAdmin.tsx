import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { access, history } from '@/lib/importBatches.server';
import { readCourtesy } from '@/lib/courtesyStore.server';
import { administer } from '@/lib/portfolioCourtesy.server';
const path = '/mi-cuenta/importar/historico';

async function save(form: FormData) {
  'use server';
  const ctx = await access();
  if (!ctx.admin || !form.has('confirm')) throw Error('Sem permissão');
  const key = String(form.get('key') || '');
  const [group] = await history(ctx, key);
  if (!key || !group) throw Error('Lote indisponível');
  let result = 'salva';
  try {
    await administer(
      group.owner,
      key,
      group.date,
      String(form.get('current') || ''),
      String(form.get('date') || ''),
    );
  } catch {
    result = 'erro';
  }
  revalidatePath('/mi-cuenta');
  revalidatePath(path);
  redirect(path + '?lote=' + encodeURIComponent(key) + '&cortesia=' + result + '#prazo');
}
export async function CourtesyAdmin({
  owner,
  created,
  batch,
  count,
  result,
}: {
  owner: string;
  created: string;
  batch: string;
  count: number;
  result?: string;
}) {
  const grant = await readCourtesy(owner).catch(() => undefined);
  if (!grant && count > 5 && grant !== undefined) {
    const ctx = await access();
    if (!ctx.admin) return null;
    const first = (await history(ctx, undefined, owner))
      .filter((g) => g.owner === owner && g.rows.length > 5)
      .at(-1);
    if (first?.key !== batch) return null;
  }
  if (grant === undefined) return <p>Não foi possível consultar a cortesia.</p>;
  if (grant ? grant.created !== created : count <= 5) return null;
  const closed = grant?.closed || (grant?.end && Date.parse(grant.end) <= Date.now());
  const current = grant?.end;
  return (
    <section id="prazo" className="space-y-3 rounded-xl border p-4">
      <h3 className="font-semibold">Cortesia de divulgação</h3>
      {result && (
        <p role="status">
          {result === 'salva'
            ? 'Cortesia salva.'
            : 'Não foi possível salvar. Confira a data e se este é o primeiro lote com mais de 5 imóveis.'}
        </p>
      )}
      {closed ? (
        <p>Cortesia encerrada.</p>
      ) : grant && !current ? (
        <p>Os 90 dias começam na primeira aprovação.</p>
      ) : (
        <form action={save} className="space-y-3">
          <input type="hidden" name="key" value={batch} />
          <input type="hidden" name="current" value={current || ''} />
          {current ? (
            <>
              <p>
                Vencimento atual em{' '}
                {new Date(current).toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza' })}
              </p>
              <label className="block">
                Novo vencimento{' '}
                <input
                  type="date"
                  name="date"
                  required
                  min={new Date(Date.parse(current) - 10800000 + 86400000).toISOString().slice(0, 10)}
                  className="rounded-lg border bg-transparent p-2"
                />
              </label>
            </>
          ) : (
            <p>
              Primeiro lote importado pela administração, com mais de 5 imóveis. Se já houver anúncios
              publicados, os 90 dias começam hoje.
            </p>
          )}
          <label className="block">
            <input required type="checkbox" name="confirm" /> Confirmo a cortesia para este lote, sem
            cobrança.
          </label>
          <button className="rounded-xl bg-ocean-800 px-4 py-3 text-white">
            {current ? 'Prorrogar cortesia' : 'Conceder 90 dias'}
          </button>
        </form>
      )}
    </section>
  );
}
