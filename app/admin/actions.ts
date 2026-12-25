'use server';

import { createAdminClient } from '@/lib/supabase/admin';
import { afterApproval } from '@/lib/portfolioCourtesy.server';
import { approvalGroups } from '@/lib/bulkApproval';
import { revalidatePath, revalidateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { PLANS, getHighlightDurationDays } from '@/lib/plans';
import {
  isCommercialPropertyType,
  isLandPropertyType,
  isPropertyType,
  usesResidentialLayoutFields
} from '@/lib/propertyTypes';

async function ensureAdmin() {
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) throw new Error('Não autenticado');

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single();
  if (profile?.role !== 'admin') throw new Error('Sem permissao de admin');

  return supabase;
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function getListingDurationDays(transaction?: string | null) {
  return transaction === 'Temporada' ? PLANS.listing.seasonalDurationDays : PLANS.listing.standardDurationDays;
}

export async function approvePendingListings(formData: FormData) {
  const supabase = await ensureAdmin();
  const ids = [...new Set(String(formData.get('ids') ?? '').split(','))];
  const snapshot = new Date(String(formData.get('snapshot') ?? ''));
  const now = new Date();
  if (formData.get('confirmed') !== 'yes' || !Number.isFinite(snapshot.getTime()) || ids.some(id => !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))) {
    redirect('/admin?error=Lista+inválida');
  }
  const timestamp = now.toISOString();
  let published = 0;
  const courtesyOwners = new Set<string>();
  // Bound URL size and recheck eligibility atomically when writing each group.
  for (let start = 0; start < ids.length; start += 80) {
    const { data, error } = await supabase.from('listings')
      .select('id,status,is_paid,payment_status,listing_expires_at,transaction')
      .in('id', ids.slice(start, start + 80)).eq('status', 'pending');
    if (error || !data) break;
    for (const group of approvalGroups(data, now)) {
      const expiry = addDays(now, getListingDurationDays(group.transaction)).toISOString();
      let update = supabase.from('listings').update({
        status: 'approved', updated_at: timestamp,
        ...(group.renew ? { listing_expires_at: expiry } : {})
      }).in('id', group.ids).eq('status', 'pending').eq('transaction', group.transaction)
        .lte('updated_at', snapshot.toISOString());
      update = group.confirmed ? update.eq('payment_status', 'confirmed')
        : update.eq('is_paid', false).eq('payment_status', 'not_required');
      update = group.renew ? update.or('listing_expires_at.is.null,listing_expires_at.lte.' + timestamp)
        : update.gt('listing_expires_at', timestamp);
      const result = await update.select('id,owner_id');
      result.data?.forEach(row=>courtesyOwners.add(row.owner_id));
      if (!result.error) published += result.data.length;
    }
  }
  await afterApproval([...courtesyOwners]);
  for (const path of ['/admin', '/imoveis', '/']) revalidatePath(path);
  const params = new URLSearchParams({ published: String(published), skipped: String(ids.length - published) });
  if (formData.get('filtro') === 'pending') params.set('filtro', 'pending');
  if (formData.get('q')) params.set('q', String(formData.get('q')));
  redirect('/admin?' + params.toString());
}

export async function updateListingStatus(formData: FormData) {
  try {
    const id = String(formData.get('id') || '');
    const status = String(formData.get('status') || '');

    if (!id || !['approved', 'rejected', 'paused'].includes(status)) {
      throw new Error('Status invalido');
    }

    const supabase = await ensureAdmin();

    let listingForExpiry: {
      owner_id:string;
      is_paid: boolean | null;
      payment_status: string | null;
      listing_expires_at: string | null;
      transaction: string | null;
    } | null = null;

    if (status === 'approved') {
      const { data: listing, error: listingError } = await supabase
        .from('listings')
        .select('owner_id,is_paid,payment_status,listing_expires_at,transaction')
        .eq('id', id)
        .single();

      if (listingError || !listing) {
        throw new Error(listingError?.message ?? 'Anúncio não encontrado');
      }

      listingForExpiry = listing;

      if (listing.is_paid && listing.payment_status !== 'confirmed') {
        throw new Error('Confirme o pagamento do anúncio antes de aprovar.');
      }
    }

    const { error: rpcError } = await supabase.rpc('moderate_listing', {
      listing_id: id,
      new_status: status
    });

    if (rpcError) {
      const { data, error: updateError } = await supabase
        .from('listings')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select('id,status')
        .single();

      if (updateError || !data) {
        throw new Error(updateError?.message ?? rpcError.message);
      }
    }

    if (status === 'approved' && listingForExpiry) {
      const now = new Date();
      const currentExpiry = listingForExpiry.listing_expires_at
        ? new Date(listingForExpiry.listing_expires_at)
        : null;
      const expiryOk = Boolean(currentExpiry && currentExpiry.getTime() > now.getTime());

      if (!expiryOk) {
        await supabase
          .from('listings')
          .update({
            listing_expires_at: addDays(now, getListingDurationDays(listingForExpiry.transaction)).toISOString(),
            updated_at: now.toISOString()
          })
          .eq('id', id);
      }
      await afterApproval([listingForExpiry.owner_id]);
    }

    revalidatePath('/admin');
    revalidateTag('public-listings');
    revalidatePath('/imoveis');
    revalidatePath('/');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro desconhecido';
    redirect(`/admin?error=${encodeURIComponent(message)}`);
  }

  redirect('/admin?success=1');
}

export async function ensureApprovedListingExpiries<
  T extends { id: string; status?: string | null; transaction?: string | null; listing_expires_at?: string | null }
>(listings: T[]) {
  const missing = listings.filter((listing) => listing.status === 'approved' && listing.id && !listing.listing_expires_at);
  if (missing.length === 0) return listings;

  const supabase = await ensureAdmin();
  const now = new Date();
  const expiresAtById = new Map(
    missing.map((listing) => [listing.id, addDays(now, getListingDurationDays(listing.transaction)).toISOString()])
  );

  try {
    const updates = await Promise.all(
      missing.map((listing) =>
        supabase
          .from('listings')
          .update({
            listing_expires_at: expiresAtById.get(listing.id),
            updated_at: now.toISOString()
          })
          .eq('id', listing.id)
          .eq('status', 'approved')
          .is('listing_expires_at', null)
      )
    );

    if (updates.some((result) => result.error)) {
      console.error(
        '[Potilar] Falha ao preencher listing_expires_at:',
        updates.find((result) => result.error)?.error?.message
      );
      return listings;
    }
  } catch (error) {
    console.error('[Potilar] Falha ao preencher listing_expires_at:', error);
    return listings;
  }

  revalidateTag('public-listings');
  revalidatePath('/imoveis');
  revalidatePath('/');

  return listings.map((listing) => {
    const listingExpiresAt = expiresAtById.get(listing.id);
    return listingExpiresAt ? { ...listing, listing_expires_at: listingExpiresAt } : listing;
  });
}

export async function setMainImage(formData: FormData) {
  try {
    const id = String(formData.get('id') || '');
    const imageUrl = String(formData.get('image_url') || '');

    if (!id || !imageUrl) {
      throw new Error('Imagem invalida');
    }

    const supabase = await ensureAdmin();
    const { error } = await supabase.rpc('set_listing_main_image', {
      listing_id: id,
      image_url: imageUrl
    });

    if (error) throw new Error(error.message);

    revalidatePath('/admin');
    revalidateTag('public-listings');
    revalidatePath('/imoveis');
    revalidatePath('/');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro desconhecido';
    redirect(`/admin?error=${encodeURIComponent(message)}`);
  }

  redirect('/admin?success=1');
}

export async function updateListingPaymentStatus(formData: FormData) {
  try {
    const id = String(formData.get('id') || '');
    const action = String(formData.get('action') || '');

    if (!id || !['confirm', 'cancel'].includes(action)) {
      throw new Error('Pagamento invalido');
    }

    const supabase = await ensureAdmin();
    const { data: listing, error: listingError } = await supabase
      .from('listings')
      .select('id,transaction,status')
      .eq('id', id)
      .single();

    if (listingError || !listing) {
      throw new Error(listingError?.message ?? 'Anúncio não encontrado');
    }

    const now = new Date();
    const update =
      action === 'confirm'
        ? {
            payment_status: 'confirmed',
            payment_confirmed_at: now.toISOString(),
            listing_expires_at: addDays(now, getListingDurationDays(listing.transaction)).toISOString(),
            status: listing.status === 'rejected' ? 'pending' : listing.status,
            updated_at: now.toISOString()
          }
        : {
            payment_status: 'pix_pending',
            payment_confirmed_at: null,
            listing_expires_at: null,
            updated_at: now.toISOString()
          };

    const { data, error } = await supabase
      .from('listings')
      .update(update)
      .eq('id', id)
      .select('id,payment_status')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'Não foi possível atualizar o pagamento');
    }

    revalidatePath('/admin');
    revalidatePath('/mi-cuenta');
    revalidateTag('public-listings');
    revalidatePath('/imoveis');
    revalidatePath('/');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro desconhecido';
    redirect(`/admin?error=${encodeURIComponent(message)}`);
  }

  redirect('/admin?success=1');
}

export async function updateHighlightStatus(formData: FormData) {
  try {
    const id = String(formData.get('id') || '');
    const action = String(formData.get('action') || '');

    if (!id || !['confirm', 'cancel', 'pause', 'activate'].includes(action)) {
      throw new Error('Destaque invalido');
    }

    const supabase = await ensureAdmin();
    const { data: listing, error: listingError } = await supabase
      .from('listings')
      .select('id,status,featured_plan,featured_payment_status,featured_expires_at')
      .eq('id', id)
      .single();

    if (listingError || !listing) {
      throw new Error(listingError?.message ?? 'Anúncio não encontrado');
    }

    const now = new Date();
    if (action === 'pause' && listing.featured_payment_status !== 'confirmed') {
      throw new Error('Somente destaques confirmados podem ser pausados.');
    }
    if (action === 'activate' && (
      listing.status !== 'approved' || !listing.featured_plan ||
      listing.featured_payment_status !== 'paused' || !listing.featured_expires_at ||
      new Date(listing.featured_expires_at).getTime() <= now.getTime()
    )) {
      throw new Error('O destaque precisa estar pausado e dentro do prazo para ser ativado.');
    }
    const update =
      action === 'pause' || action === 'activate'
        ? {
            featured_payment_status: action === 'pause' ? 'paused' : 'confirmed',
            updated_at: now.toISOString()
          }
        : action === 'confirm'
        ? {
            featured_payment_status: 'confirmed',
            featured_starts_at: now.toISOString(),
            featured_expires_at: addDays(now, getHighlightDurationDays(listing.featured_plan)).toISOString(),
            updated_at: now.toISOString()
          }
        : {
            featured_plan: null,
            featured_payment_status: 'not_requested',
            featured_payment_amount: null,
            featured_starts_at: null,
            featured_expires_at: null,
            updated_at: now.toISOString()
          };

    const { data, error } = await supabase
      .from('listings')
      .update(update)
      .eq('id', id)
      .select('id,featured_payment_status')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'Não foi possível atualizar o destaque');
    }

    revalidatePath('/admin');
    revalidateTag('public-listings');
    revalidatePath('/imoveis');
    revalidatePath('/');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro desconhecido';
    redirect(`/admin?error=${encodeURIComponent(message)}`);
  }

  redirect('/admin?success=1');
}

const ADMIN_FEATURED_PLANS = ['7_days', '15_days', '30_days', 'super_30_days'] as const;

export async function grantHighlight(formData: FormData) {
  try {
    const id = String(formData.get('id') || '');
    const featuredPlan = String(formData.get('featured_plan') || '');

    if (!id || !ADMIN_FEATURED_PLANS.includes(featuredPlan as (typeof ADMIN_FEATURED_PLANS)[number])) {
      throw new Error('Destaque invalido');
    }

    const supabase = await ensureAdmin();
    const { data: listing, error: listingError } = await supabase
      .from('listings')
      .select('id,status')
      .eq('id', id)
      .single();

    if (listingError || !listing) {
      throw new Error(listingError?.message ?? 'Anúncio não encontrado');
    }

    if (listing.status !== 'approved') {
      throw new Error('Aprove o anúncio antes de dar destaque grátis.');
    }

    const now = new Date();
    const { data, error } = await supabase
      .from('listings')
      .update({
        featured_plan: featuredPlan,
        featured_payment_status: 'confirmed',
        featured_payment_amount: 0,
        featured_starts_at: now.toISOString(),
        featured_expires_at: addDays(now, getHighlightDurationDays(featuredPlan)).toISOString(),
        featured_payment_proof_sent_at: null,
        updated_at: now.toISOString()
      })
      .eq('id', id)
      .select('id,featured_plan,featured_payment_status')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'Não foi possível ativar o destaque');
    }

    revalidatePath('/admin');
    revalidatePath('/mi-cuenta');
    revalidateTag('public-listings');
    revalidatePath('/imoveis');
    revalidatePath('/');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro desconhecido';
    redirect(`/admin?error=${encodeURIComponent(message)}`);
  }

  redirect('/admin?success=1');
}

export async function updateCreciVerification(ownerId: string, creci: string, verified: boolean) {
  await ensureAdmin();
  if (typeof ownerId !== 'string' || !/^[0-9a-f-]{36}$/i.test(ownerId) ||
      typeof creci !== 'string' || creci.trim().length < 3 || typeof verified !== 'boolean') {
    return 'Confira a conta e o número do CRECI.';
  }
  const admin = createAdminClient();
  const { data, error } = await admin.from('profiles')
    .update({ creci_verified: verified, creci_verified_at: verified ? new Date().toISOString() : null })
    .eq('id', ownerId)
    .in('account_type', ['corretor', 'imobiliaria'])
    .eq('creci', creci)
    .select('id,creci_verified')
    .maybeSingle();

  if (error) return 'Não foi possível salvar a verificação do CRECI. Tente novamente.';
  if (!data || data.creci_verified !== verified) {
    return 'Confira o CRECI e o tipo de conta no perfil atualizado antes de tentar novamente.';
  }
  revalidatePath('/admin');
  revalidatePath('/admin/corretores');
  revalidateTag('public-professionals');
  revalidatePath('/anunciante/[slug]', 'page');
  revalidatePath('/imoveis/[slug]', 'page');
  revalidateTag('public-listings');
  revalidatePath('/imoveis');
  revalidatePath('/');
  return null;
}

export async function updateListingPropertyType(formData: FormData) {
  try {
    const id = String(formData.get('id') || '');
    const propertyType = String(formData.get('property_type') || '');

    if (!id || !isPropertyType(propertyType)) {
      throw new Error('Tipo de imóvel inválido');
    }

    const supabase = await ensureAdmin();
    const { data: listing, error: listingError } = await supabase
      .from('listings')
      .select('id,transaction')
      .eq('id', id)
      .single();

    if (listingError || !listing) {
      throw new Error(listingError?.message ?? 'Anúncio não encontrado');
    }

    const update: Record<string, unknown> = {
      property_type: propertyType,
      updated_at: new Date().toISOString()
    };

    if (!usesResidentialLayoutFields(propertyType)) {
      update.bedrooms = 0;
      update.bathrooms = 0;
      update.is_pet_friendly = false;
      update.is_furnished = false;
      update.condo_included = false;
    }

    if (isLandPropertyType(propertyType)) {
      update.parking = 0;
    }

    if (isCommercialPropertyType(propertyType) && listing.transaction === 'Temporada') {
      update.transaction = 'Aluguel';
      update.price_period = null;
    }

    const { data, error } = await supabase
      .from('listings')
      .update(update)
      .eq('id', id)
      .select('id,property_type')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'Não foi possível atualizar o tipo');
    }

    revalidatePath('/admin');
    revalidateTag('public-listings');
    revalidatePath('/imoveis');
    revalidatePath('/');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro desconhecido';
    redirect(`/admin?error=${encodeURIComponent(message)}`);
  }

  redirect('/admin?success=1');
}
