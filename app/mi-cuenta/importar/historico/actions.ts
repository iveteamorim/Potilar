'use server';
import { createHmac } from 'node:crypto';
import { access, details } from '@/lib/importBatches.server';
import { preview, type RequestData } from '@/lib/importBatches';
import { getListingCapacitySnapshot } from '@/lib/listingCapacity.server';
import { withImportLock } from '@/lib/crmSync.server';
import { revalidatePath } from 'next/cache';

export async function manage(input: RequestData, confirmation?: string) {
  const ctx = await access();
  if (!ctx.admin) throw new Error('Acesso restrito à administração.');
  async function run() {
    const { rows, group } = await details(ctx, input.key);
    const slots =
      input.action === 'resume' && !ctx.admin
        ? (await getListingCapacitySnapshot(ctx.actor, ctx.profile)).importableSlots
        : Infinity;
    const changes = preview(input, rows, ctx.admin, slots);
    const current = new Map(rows.map((r) => [r.id, r]));
    const token = createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY!)
      .update(JSON.stringify([ctx.actor, ctx.admin, input, changes, changes.map((c) => current.get(c.id))]))
      .digest('hex');
    const items = changes.map((c) => ({ id: c.id, text: c.text, valid: !!c.patch, images: c.patch?.images }));
    if (confirmation === undefined) return { token, items };
    if (confirmation !== token) throw Error('Prévia desatualizada');
    for (let i = 0; i < changes.length; i += 6) {
      await Promise.all(
        changes.slice(i, i + 6).map(async (c, j) => {
          if (!c.patch) return;
          const row = current.get(c.id)!;
          const { data, error } = await ctx.db
            .from('listings')
            .update({ ...c.patch, updated_at: new Date().toISOString() })
            .eq('owner_id', group.owner)
            .eq('id', row.id)
            .eq('slug', row.slug)
            .eq('status', row.status)
            .eq('updated_at', row.updated_at)
            .select('id')
            .maybeSingle();
          items[i + j].valid = !!data && !error;
          items[i + j].text = (items[i + j].valid ? 'Salvo · ' : 'Não salvo, confira o anúncio · ') + c.text;
        }),
      );
    }
    revalidatePath('/mi-cuenta/importar/historico');
    revalidatePath('/imoveis');
    return { token: '', items };
  }
  try {
    return confirmation && input.action === 'resume' && !ctx.admin
      ? await withImportLock(ctx.actor, run)
      : await run();
  } catch {
    return {
      token: '',
      items: [
        {
          id: '',
          text: 'Não foi possível concluir. Confira o lote, o formato dos dados e gere outra prévia.',
          valid: false,
          images: undefined,
        },
      ],
    };
  }
}
