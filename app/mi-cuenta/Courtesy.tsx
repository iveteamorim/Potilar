import Link from 'next/link';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { readCourtesy, saveCourtesy } from '@/lib/courtesyStore.server';
import { portfolio } from '@/lib/portfolioCourtesy.server';
import { reminder } from '@/lib/portfolioCourtesy';
import { withImportLock } from '@/lib/importLock.server';

async function choose(form: FormData) {
  'use server';
  const {
    data: { user },
  } = await createClient().auth.getUser();
  if (!user) redirect('/login');
  const ok = await withImportLock(user.id, async () => {
    const grant = await readCourtesy(user.id);
    if (!grant?.end || grant.closed || Date.parse(grant.end) <= Date.now()) return false;
    const { available, published } = await portfolio(user.id, grant);
    const preferred = Array.from(new Set(form.getAll('keep').map(String)));
    if (preferred.length > available || preferred.some((id) => !published.some((row) => row.id === id)))
      return false;
    await saveCourtesy(user.id, { ...grant, preferred });
    return true;
  }).catch(() => false);
  revalidatePath('/mi-cuenta');
  redirect('/mi-cuenta?cortesia=' + (ok ? 'salva' : 'erro') + '#cortesia');
}

export async function Courtesy({
  owner,
  notice = false,
  result,
}: {
  owner: string;
  notice?: boolean;
  result?: string;
}) {
  const grant = await readCourtesy(owner).catch(() => null);
  if (!grant?.end || grant.closed) return null;
  const { days, notice: stage } = reminder(grant.end);
  if (days <= 0 || (notice && !stage)) return null;
  const end = new Date(grant.end).toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza' });
  const state = notice ? null : await portfolio(owner, grant).catch(() => null);
  return (
    <section
      id="cortesia"
      className="space-y-3 rounded-2xl border border-ocean-200 bg-ocean-50 p-5 text-ocean-950 dark:bg-slate-900 dark:text-white"
    >
      <h2 className="text-xl font-bold">
        {stage === 3
          ? 'Últimos dias da cortesia'
          : stage === 7
            ? 'Última semana de cortesia'
            : stage === 15
              ? 'Sua cortesia está terminando'
              : 'Sua carteira está em cortesia'}
      </h2>
      <p>
        {days === 1 ? 'Resta 1 dia' : 'Restam ' + days + ' dias'} de divulgação gratuita, até {end}. Sem
        cobrança automática.
      </p>
      {notice && (
        <Link href="/mi-cuenta#cortesia" className="mr-4 underline">
          Conferir imóveis
        </Link>
      )}
      {state && (
        <>
          <p className="text-sm">
            Ao final, até {state.available} imóveis deste lote poderão continuar publicados. Os excedentes
            ficarão pausados. Novos anúncios seguem as condições da sua conta.
          </p>
          {state.available > 0 && state.published.length > state.available && (
            <details>
              <summary className="cursor-pointer font-semibold">Escolher imóveis para manter</summary>
              <form action={choose} className="mt-3 space-y-3">
                <p>
                  Escolha até {state.available}. Se sobrarem vagas, daremos prioridade aos destaques ativos.
                </p>
                <div className="max-h-64 overflow-auto divide-y">
                  {state.published.map((r) => (
                    <label key={r.id} className="flex items-center gap-3 py-3">
                      <input
                        type="checkbox"
                        name="keep"
                        value={r.id}
                        defaultChecked={grant.preferred.includes(r.id)}
                      />
                      {r.title}
                    </label>
                  ))}
                </div>
                <button className="rounded-xl bg-ocean-800 px-4 py-2 text-white">Salvar escolha</button>
              </form>
            </details>
          )}
          {result && (
            <p role="status">
              {result === 'salva' ? 'Escolha salva.' : 'Confira a seleção e o número de vagas.'}
            </p>
          )}
        </>
      )}
      <Link href="/planos#planos" className="inline-block font-semibold underline">
        Conhecer planos
      </Link>
    </section>
  );
}
