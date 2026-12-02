'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { getPublicProfilePath } from '@/lib/publicProfile';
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

export async function updateListingStatus(formData: FormData) {
  try {
    const id = String(formData.get('id') || '');
    const status = String(formData.get('status') || '');

    if (!id || !['approved', 'rejected', 'paused'].includes(status)) {
      throw new Error('Status invalido');
    }

    const supabase = await ensureAdmin();

    let listingForExpiry: {
      is_paid: boolean | null;
      payment_status: string | null;
      listing_expires_at: string | null;
      transaction: string | null;
    } | null = null;

    if (status === 'approved') {
      const { data: listing, error: listingError } = await supabase
        .from('listings')
        .select('is_paid,payment_status,listing_expires_at,transaction')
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
        const message = updateError?.message ?? rpcError.message;
        throw new Error(/LAUNCH_(REVIEW_PUBLICATION|LISTING)_LIMIT/.test(message)
          ? 'O corretor atingiu o limite de im\u00f3veis do seu plano ou da oferta de lan\u00e7amento. O an\u00fancio continua em revis\u00e3o.'
          : message);
      }
    }

    if (status === 'approved' && listingForExpiry) {
      const now = new Date();
      const currentExpiry = listingForExpiry.listing_expires_at
        ? new Date(listingForExpiry.listing_expires_at)
        : null;
      const expiryOk = Boolean(currentExpiry && currentExpiry.getTime() > now.getTime());

      if (!expiryOk) {
        const fallbackExpiry = supabase.from('listings')
          .update({
            listing_expires_at: addDays(now, getListingDurationDays(listingForExpiry.transaction)).toISOString(),
            updated_at: now.toISOString()
          })
          .eq('id', id);
        if (listingForExpiry.listing_expires_at) {
          await fallbackExpiry.eq('listing_expires_at', listingForExpiry.listing_expires_at);
        } else {
          await fallbackExpiry.is('listing_expires_at', null);
        }
      }
    }

    revalidatePath('/admin');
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
    revalidatePath('/imoveis');
    revalidatePath('/');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro desconhecido';
    redirect(`/admin?error=${encodeURIComponent(message)}`);
  }

  redirect('/admin?success=1');
}

export async function updateCreciVerification(formData: FormData) {
  try {
    const ownerId = String(formData.get('owner_id') || '');
    const action = String(formData.get('action') || '');

    if (!ownerId || !['verify', 'unverify'].includes(action)) {
      throw new Error('Verificacao CRECI invalida');
    }

    await ensureAdmin();
    const supabase = createAdminClient();
    const update = supabase
      .from('profiles')
      .update({
        creci_verified: action === 'verify',
        creci_verified_at: action === 'verify' ? new Date().toISOString() : null
      })
      .eq('id', ownerId);

    if (action === 'verify') update.not('creci', 'is', null).neq('creci', '');
    const { data, error } = await update.select('id,public_slug').maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) throw new Error('Perfil ou CRECI informado não encontrado.');

    revalidatePath('/admin');
    revalidatePath('/mi-cuenta');
    if (data.public_slug) revalidatePath(getPublicProfilePath(data.public_slug));
    revalidatePath('/imoveis');
    revalidatePath('/');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro desconhecido';
    redirect(`/admin?error=${encodeURIComponent(message)}`);
  }

  redirect('/admin?success=1');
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
    revalidatePath('/imoveis');
    revalidatePath('/');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro desconhecido';
    redirect(`/admin?error=${encodeURIComponent(message)}`);
  }

  redirect('/admin?success=1');
}

export async function extendBrokerLaunchTrial(formData: FormData) {
  try {
    await ensureAdmin();
    const brokerId = String(formData.get('broker_id') ?? '');
    const expiry = String(formData.get('expiry') ?? '');
    if (!brokerId || !expiry) throw new Error('Dados da oferta incompletos.');

    const { error } = await createAdminClient().rpc('extend_launch_broker_trial', {
      p_broker: brokerId,
      p_expected_expiry: expiry
    });
    if (error) throw new Error(error.message);
    revalidatePath('/admin');
    revalidatePath('/mi-cuenta');
    revalidatePath('/imoveis');
    revalidatePath('/anunciante/[slug]', 'page');
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Prorrogação não concluída.';
    redirect('/admin?error=' + encodeURIComponent(message));
  }
  redirect('/admin?success=1');
}
