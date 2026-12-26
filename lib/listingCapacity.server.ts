import { activeContract } from './agencyContract.server';
import {readCourtesy,memberIds} from './courtesyStore.server';
import {ownerPages} from './ownerPages.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { PLANS } from '@/lib/plans';
import {
  agencyFreeLimit,
  CAPACITY_ACTIVE_STATUSES,
  buildCapacitySnapshot,
  countCapacityActiveListings,
  getAvulsoOffer,
  getFreeActiveLimit,
  normalizeAccountType,
  type CapacityListing,
  type CapacitySnapshot
} from '@/lib/listingCapacity';

const CAPACITY_LISTING_SELECT =
  'id,status,updated_at,created_at,publication_kind,payment_status,payment_confirmed_at,listing_expires_at,payment_amount,is_paid,transaction';

type ProfileCapacityRow = {
  account_type?: string | null;
  professional_plan?: string | null;
  role?: string | null;
};

export async function loadCapacityListings(userId: string): Promise<CapacityListing[]> {
  const supabase = createAdminClient();

  const load = (columns:string) => ownerPages((from,to)=>supabase.from('listings')
    .select(columns).eq('owner_id',userId).order('id').range(from,to));
  try {
    return await load(CAPACITY_LISTING_SELECT) as unknown as CapacityListing[];
  } catch(error) {
    if(!/publication_kind|column|schema cache/i.test((error as Error).message)) throw error;
    return await load(CAPACITY_LISTING_SELECT.replace('publication_kind,','')) as unknown as CapacityListing[];
  }
}

export async function getAdminBrokerLimit(userId: string, accountType?: string | null) {
  if (accountType === 'imobiliaria') {
    const { data, error } = await createAdminClient().auth.admin.getUserById(userId);
    if (error || !data.user) throw new Error('Não foi possível verificar a cota da imobiliária.');
    return agencyFreeLimit(data.user.created_at);
  }
  if (accountType !== 'corretor') return null;
  const { data, error } = await createAdminClient().from('admin_broker_capacity')
    .select('free_limit').eq('owner_id', userId).maybeSingle();
  // Never downgrade a managed broker to the retail quota on a failed lookup.
  if (error) throw new Error(error.message);
  return data?.free_limit ?? null;
}

export async function getListingCapacitySnapshot(
  userId: string,
  profile: ProfileCapacityRow,
  options?: { excludeListingId?: string | null; isSeasonal?: boolean }
): Promise<CapacitySnapshot> {
  const [listings, adminBrokerLimit, contract] = await Promise.all([
    loadCapacityListings(userId), getAdminBrokerLimit(userId, profile.account_type),
    activeContract(userId, profile.account_type, profile.professional_plan)
  ]);
  const isAdmin = profile.role === 'admin';
  const activeCount = countCapacityActiveListings(listings, options?.excludeListingId);

  return buildCapacitySnapshot({
    agencySlots: contract?.slots,
    adminBrokerLimit,
    accountType: profile.account_type,
    professionalPlan: profile.professional_plan,
    activeCount,
    isAdmin,
    isSeasonal: options?.isSeasonal,
    listings
  });
}

export async function applyProfessionalPlanLoss(userId: string) {
  const supabase = createAdminClient();
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('account_type,professional_plan')
    .eq('id', userId)
    .maybeSingle();

  if (profileError) {
    throw new Error(profileError.message);
  }

  const freeLimit = getFreeActiveLimit(profile?.account_type, await getAdminBrokerLimit(userId, profile?.account_type));
  if (await activeContract(userId, profile?.account_type)) return;
  const courtesy = await readCourtesy(userId);
  const protectedBatch=courtesy && !courtesy.closed ? await memberIds(courtesy) : null;
  // Older database installations still apply ten slots to all agencies.
  if (!protectedBatch && (profile?.account_type !== 'imobiliaria' || freeLimit === 10)) {
    const { error } = await supabase.rpc('apply_professional_plan_loss', { target_user_id: userId });
    if (!error) return;
    if (!/apply_professional_plan_loss|could not find|schema cache|function/i.test(error.message)) {
      throw new Error(error.message);
    }
  }
  const listings = (await loadCapacityListings(userId)).filter(row=>!protectedBatch?.has(row.id||''));
  const keepIds = new Set(
    listings
      .filter((listing) => CAPACITY_ACTIVE_STATUSES.includes(listing.status as (typeof CAPACITY_ACTIVE_STATUSES)[number]))
      .sort((left, right) => {
        const leftUpdated = new Date(left.updated_at || left.created_at || 0).getTime();
        const rightUpdated = new Date(right.updated_at || right.created_at || 0).getTime();
        if (rightUpdated !== leftUpdated) return rightUpdated - leftUpdated;
        return String(right.id ?? '').localeCompare(String(left.id ?? ''));
      })
      .slice(0, freeLimit)
      .map((listing) => listing.id)
  );

  const demoteIds = listings
    .filter((listing) => CAPACITY_ACTIVE_STATUSES.includes(listing.status as (typeof CAPACITY_ACTIVE_STATUSES)[number]))
    .map((listing) => listing.id)
    .filter((id): id is string => Boolean(id) && !keepIds.has(id));

  if (demoteIds.length > 0) {
    const now = new Date().toISOString();
    const paused = await supabase.from('listings').update({ status: 'needs_renewal', updated_at: now }).eq('owner_id', userId).in('id', demoteIds);
    if (paused.error) throw paused.error;
  }
  const cleared = await supabase.from('profiles').update({ professional_plan: null }).eq('id', userId);
  if (cleared.error) throw cleared.error;
}

export async function reactivateListingWithCapacity(userId: string, listingId: string) {
  const supabase = createAdminClient();
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('account_type,professional_plan,role')
    .eq('id', userId)
    .maybeSingle();

  if (profileError || !profile) {
    throw new Error(profileError?.message ?? 'Perfil nao encontrado.');
  }

  const { data: listing, error: listingError } = await supabase
    .from('listings')
    .select('id,owner_id,status,is_paid,payment_status,transaction,listing_expires_at')
    .eq('id', listingId)
    .eq('owner_id', userId)
    .maybeSingle();

  if (listingError || !listing) {
    throw new Error(listingError?.message ?? 'Anuncio nao encontrado.');
  }

  if (!['paused', 'needs_renewal'].includes(String(listing.status))) {
    throw new Error('Este anuncio nao pode ser reativado.');
  }

  const snapshot = await getListingCapacitySnapshot(userId, profile, { excludeListingId: listingId, isSeasonal: listing.transaction === 'Temporada' });
  const decision = snapshot.decision;

  if (decision.action === 'require_avulso') {
    const now = new Date().toISOString();
    const offer =
      listing.transaction === 'Temporada'
        ? { amount: PLANS.listing.seasonalPrice, durationDays: PLANS.listing.seasonalDurationDays }
        : getAvulsoOffer(normalizeAccountType(profile.account_type));
    const update = {
      payment_status: 'pix_pending',
      is_paid: true,
      payment_amount: offer.amount,
      publication_kind: 'avulso',
      updated_at: now
    };

    let { error } = await supabase.from('listings').update(update).eq('id', listingId).eq('owner_id', userId);
    if (error && /publication_kind|column|schema cache/i.test(error.message)) {
      const fallback = await supabase
        .from('listings')
        .update({
          payment_status: 'pix_pending',
          is_paid: true,
          payment_amount: offer.amount,
          updated_at: now
        })
        .eq('id', listingId)
        .eq('owner_id', userId);
      error = fallback.error;
    }

    if (error) {
      throw new Error(error.message);
    }

    return {
      status: 'payment_required' as const,
      listingId,
      amount: offer.amount,
      durationDays: offer.durationDays,
      paymentKind: listing.transaction === 'Temporada' ? 'seasonal' : 'listing'
    };
  }

  const nextStatus = listing.is_paid && listing.payment_status !== 'confirmed' ? 'pending' : 'approved';
  const now = new Date().toISOString();
  const expiredCourtesy = nextStatus==='approved' && !listing.is_paid && listing.payment_status==='not_required' &&
    listing.listing_expires_at && Date.parse(listing.listing_expires_at)<=Date.now() ? await readCourtesy(userId):null;
  const restore = expiredCourtesy?.closed && (await memberIds(expiredCourtesy)).has(listingId);
  const update = {
    status: nextStatus,
    ...(restore ? {listing_expires_at:new Date(Date.now()+86400000*(listing.transaction==='Temporada'?PLANS.listing.seasonalDurationDays:PLANS.listing.standardDurationDays)).toISOString()} : {}),
    publication_kind: decision.publicationKind,
    updated_at: now
  };

  let { error } = await supabase.from('listings').update(update).eq('id', listingId).eq('owner_id', userId);
  if (error && /publication_kind|column|schema cache/i.test(error.message)) {
    const fallback = await supabase
      .from('listings')
      .update({ status: nextStatus, updated_at: now })
      .eq('id', listingId)
      .eq('owner_id', userId);
    error = fallback.error;
  }

  if (error) {
    throw new Error(error.message);
  }

  return { status: 'reactivated' as const, nextStatus };
}
