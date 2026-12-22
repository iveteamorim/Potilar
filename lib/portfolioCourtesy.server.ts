import { createAdminClient } from './supabase/admin';
import { ownerPages } from './ownerPages.server';
import { getAdminBrokerLimit } from './listingCapacity.server';
import { getCoveredActiveLimit } from './listingCapacity';
import { PLANS } from './plans';
import { allocation, DAY, extension, firstExpiry, type Courtesy, type Home } from './portfolioCourtesy';
import { readCourtesy, saveCourtesy, courtesyOwners, memberIds, enroll } from './courtesyStore.server';
import { withImportLock } from './importLock.server';
import { batches } from './importBatches';

export async function portfolio(owner: string, grant: Courtesy) {
  const db = createAdminClient();
  const { data: p, error } = await db
    .from('profiles')
    .select('account_type,professional_plan,role')
    .eq('id', owner)
    .single();
  if (error || p.role === 'admin' || !['corretor', 'imobiliaria'].includes(p.account_type))
    throw Error('Conta indisponível');
  const limit = getCoveredActiveLimit(
    p.account_type,
    p.professional_plan,
    await getAdminBrokerLimit(owner, p.account_type),
  );
  const rows = await ownerPages((from, to) =>
    db
      .from('listings')
      .select(
        'id,slug,owner_id,created_at,status,payment_status,is_paid,listing_expires_at,featured_expires_at,featured_payment_status,transaction,title',
      )
      .eq('owner_id', owner)
      .order('id')
      .range(from, to),
  );
  return {
    rows,
    limit,
    ...allocation(rows, grant, limit, Date.now(), grant.members ? await memberIds(grant) : undefined),
  };
}

async function change(
  owner: string,
  created: string,
  rows: Home[],
  patch: { listing_expires_at?: string; status?: string },
  expected?: string,
) {
  const db = createAdminClient();
  for (let i = 0; i < rows.length; i += 75) {
    const chunk = rows.slice(i, i + 75);
    let query = db
      .from('listings')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('owner_id', owner)
      .eq('created_at', created)
      .eq('is_paid', false)
      .eq('payment_status', 'not_required')
      .in(
        'id',
        chunk.map((r) => r.id),
      );
    query = query.eq('status', 'approved');
    if (expected) query = query.eq('listing_expires_at', expected);
    else if (patch.listing_expires_at)
      query = query.or('listing_expires_at.is.null,listing_expires_at.lt.' + patch.listing_expires_at);
    const result = await query.select('id');
    if (result.error) throw result.error;
  }
}

// The first approval starts the shared clock. Re-running reconciliation never restarts it.
async function reconcile(owner: string, grant: Courtesy, now: number) {
  const state = await portfolio(owner, grant);
  if (!grant.end) {
    if (!state.published.length) return;
    grant.end = firstExpiry(now);
    await saveCourtesy(owner, grant);
  }
  const end = Date.parse(grant.end);
  if (end > now) {
    const shorter = state.published.filter(
      (r) => !r.listing_expires_at || Date.parse(r.listing_expires_at) < end,
    );
    await change(owner, grant.created, shorter, { listing_expires_at: grant.end });
    return;
  }
  const due = (r: Home) => !r.listing_expires_at || Date.parse(r.listing_expires_at) <= end;
  const keep = state.keep.filter(due);
  for (const seasonal of [true, false]) {
    const duration = seasonal ? PLANS.listing.seasonalDurationDays : PLANS.listing.standardDurationDays;
    const ids = new Set(
      state.rows.filter((r) => (r.transaction === 'Temporada') === seasonal).map((r) => r.id),
    );
    await change(
      owner,
      grant.created,
      keep.filter((r) => ids.has(r.id)),
      { listing_expires_at: new Date(now + duration * DAY).toISOString() },
      grant.end,
    );
  }
  await change(
    owner,
    grant.created,
    state.excess.filter((r) => r.status === 'approved' && due(r)),
    { status: 'paused' },
    grant.end,
  );
  // Pending listings stay in moderation. They have never been approved for publication.
  await saveCourtesy(owner, { ...grant, closed: true });
}

export async function afterApproval(owners: string[]) {
  for (const owner of new Set(owners)) {
    try {
      const current = await readCourtesy(owner);
      if (!current || current.closed) continue;
      await withImportLock(owner, async () => {
        const grant = await readCourtesy(owner);
        if (grant && !grant.closed) await reconcile(owner, grant, Date.now());
      });
    } catch (error) {
      console.error('Cortesia pendente de sincronização', owner, error);
    }
  }
}
export async function processCourtesies() {
  const owners = await courtesyOwners();
  let failed = 0;
  async function worker() {
    while (owners.length) {
      const owner = owners.shift()!;
      try {
        const initial = await readCourtesy(owner);
        if (!initial || initial.closed) continue;
        await withImportLock(owner, async () => {
          const grant = await readCourtesy(owner);
          if (grant && !grant.closed) await reconcile(owner, grant, Date.now());
        });
      } catch (error) {
        failed++;
        console.error('Falha ao processar cortesia', owner, error);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, owners.length) }, worker));
  return failed;
}

// Only the verified admin action calls this function. Ignore client-supplied owner or duration.
export async function administer(
  owner: string,
  key: string,
  created: string,
  expected: string,
  date: string,
) {
  return withImportLock(owner, async () => {
    const now = Date.now();
    const current = await readCourtesy(owner);
    const grant: Courtesy = current || { created, end: null, preferred: [], manual: true };
    const state = await portfolio(owner, grant);
    const first = batches(state.rows)
      .reverse()
      .find((g) => g.rows.length > 5);
    if (
      grant.created !== created ||
      grant.closed ||
      !state.rows.some(
        (r) =>
          r.created_at === created &&
          ['pending', 'approved'].includes(r.status) &&
          r.payment_status === 'not_required' &&
          r.is_paid === false,
      )
    )
      throw Error('Lote inválido');
    if (!current) {
      if (first?.key !== key || expected || date) throw Error('Lote inválido');
      await enroll(
        owner,
        grant,
        first.rows.map((r) => r.id),
      );
    } else {
      if (!grant.end || grant.end !== expected || Date.parse(grant.end) <= now)
        throw Error('Confira a data atual');
      grant.previous = grant.end;
      grant.end = extension(date, grant.end, now);
      await saveCourtesy(owner, grant);
    }
    await reconcile(owner, grant, now);
  });
}
