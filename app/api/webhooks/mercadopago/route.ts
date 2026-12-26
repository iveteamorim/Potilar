import { NextResponse } from 'next/server';
import { getAiCreditPackage } from '@/lib/aiCredits';
import { PLANS, getHighlightDurationDays, getHighlightPrice, getProfessionalPlan, type ProfessionalPlanId } from '@/lib/plans';
import { isPlanAllowedForAccount } from '@/lib/listingCapacity';
import { SECOND_LISTING_COUPON, isSecondListingCoupon } from '@/lib/listingCoupons';
import { buildProfessionalProfileSlug } from '@/lib/publicProfile';
import { createAdminClient } from '@/lib/supabase/admin';
import { recordCancellation } from '@/lib/subscription.server';
import { paidUntil } from '@/lib/monthlySubscription';

function getPaymentId(url: string, body: any) {
  const searchParams = new URL(url).searchParams;
  return (
    searchParams.get('data.id') ||
    searchParams.get('id') ||
    body?.data?.id ||
    body?.id ||
    body?.resource?.split('/').pop() ||
    null
  );
}

function getEventType(url: string, body: any) {
  const searchParams = new URL(url).searchParams;
  return String(body?.type || body?.topic || searchParams.get('type') || searchParams.get('topic') || '').toLowerCase();
}

function parseExternalReference(value: string | null | undefined) {
  const [product, userId, packageId] = String(value ?? '').split(':');
  if (!product || !userId || !packageId) return null;
  return { product, userId, packageId };
}


function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function cleanPhone(value?: string | null) {
  return String(value ?? '').replace(/\D/g, '');
}

function hasValidPhone(value?: string | null) {
  const raw = String(value ?? '').trim();
  const digits = cleanPhone(raw);
  return raw.startsWith('+') && digits.length >= 8 && digits.length <= 15;
}

function hasBlockedContent(value?: string | null) {
  const text = String(value ?? '').toLowerCase();
  return [
    'golpe',
    'documento falso',
    'sem contrato',
    'aposta',
    'cassino',
    'conteudo adulto',
    'conteúdo adulto'
  ].some((term) => text.includes(term));
}

async function needsManualListingReview(supabase: ReturnType<typeof createAdminClient>, listing: any) {
  const issues = [];
  const images = Array.isArray(listing.images) ? listing.images : [];
  const contactPhone = listing.contact_whatsapp || listing.contact_phone;
  const price = Number(listing.price ?? 0);

  if (!listing.title || String(listing.title).trim().length < 8) issues.push('titulo_curto');
  if (!listing.description || String(listing.description).trim().length < 30) issues.push('descricao_curta');
  if (!listing.location || String(listing.location).trim().length < 2) issues.push('cidade_ausente');
  if (images.length < 6) issues.push('poucas_fotos');
  if (!hasValidPhone(contactPhone) && !listing.contact_email) issues.push('contato_invalido');
  if (!Number.isFinite(price) || price <= 0 || price > 100000000) issues.push('preco_suspeito');
  if (hasBlockedContent(`${listing.title}\n${listing.description}\n${(listing.features ?? []).join('\n')}`)) issues.push('conteudo_bloqueado');

  const { count } = await supabase
    .from('listings')
    .select('id', { count: 'exact', head: true })
    .eq('owner_id', listing.owner_id)
    .eq('title', listing.title)
    .eq('location', listing.location)
    .eq('price', listing.price)
    .neq('id', listing.id)
    .in('status', ['pending', 'approved', 'paused']);

  if ((count ?? 0) > 0) issues.push('possivel_duplicado');

  return issues;
}

async function activateProfessionalProfile({
  planId,
  userId
}: {
  planId: ProfessionalPlanId;
  userId: string;
}) {
  const selectedPlan = getProfessionalPlan(planId);
  if (!selectedPlan) {
    return { error: 'Plano profissional invalido.', status: 400 };
  }

  const supabase = createAdminClient();
  const { data: profile } = await supabase
    .from('profiles')
    .select('id,full_name,company_name,public_slug,account_type')
    .eq('id', userId)
    .maybeSingle();

  if (!isPlanAllowedForAccount(profile?.account_type, planId)) {
    return { error: 'Plano incompatível com o tipo de conta.', status: 403 };
  }

  const publicSlug = profile?.public_slug || buildProfessionalProfileSlug(profile ?? {}, userId);
  const accountType = profile?.account_type === 'imobiliaria' ? 'imobiliaria' : 'corretor';
  const profileUpdate = {
    professional_plan: planId,
    public_slug: publicSlug,
    company_name: accountType === 'imobiliaria' ? profile?.company_name || profile?.full_name || null : profile?.company_name || null
  };

  let { error: profileError } = await supabase.from('profiles').update(profileUpdate).eq('id', userId);

  if (profileError && /professional_plan|schema cache|column/i.test(profileError.message)) {
    const fallback = await supabase
      .from('profiles')
      .update({
        public_slug: publicSlug,
        company_name: profileUpdate.company_name
      })
      .eq('id', userId);
    profileError = fallback.error;
  }

  if (profileError) {
    return { error: profileError.message, status: 500 };
  }

  return { ok: true, publicSlug, selectedPlan, accountType, supabase };
}

async function syncProfessionalSubscription({
  preapproval,
  planId,
  userId
}: {
  preapproval: any;
  planId: ProfessionalPlanId;
  userId: string;
}) {
  // Authorization alone does not prove a successful payment.
  if (preapproval.status === 'cancelled') {
    const {data,error} = await createAdminClient().from('professional_plan_subscriptions')
      .select('user_id').eq('user_id',userId).eq('plan_id',planId).eq('provider_subscription_id',preapproval.id).maybeSingle();
    if (error || (data && !await recordCancellation(userId,preapproval.id))) {
      return {error:'Falha ao registrar cancelamento',status:500};
    }
  }
  return {ok:true, publicSlug:null};
}

async function activateProfessionalPlan({
  payment,
  planId,
  subscriptionId,
  userId
}: {
  payment: any;
  planId: ProfessionalPlanId;
  subscriptionId?: string | null;
  userId: string;
}) {
  const db = createAdminClient();
  const {data:row,error} = await db.from('professional_plan_subscriptions').select('*')
    .eq('user_id',userId).eq('plan_id',planId).maybeSingle();
  if (error) return {error:error.message,status:500};
  const plan = getProfessionalPlan(planId);
  const approved = Date.parse(payment.date_approved);
  const ignored = {ok:true,publicSlug:null};
  if (!row || !plan || !subscriptionId || row.provider_subscription_id !== String(subscriptionId) ||
      payment.currency_id !== 'BRL' || Number(payment.transaction_amount) !== plan.price ||
      !Number.isFinite(approved) || approved < Date.parse(row.current_period_started_at) ||
      (row.status === 'cancelled' && approved > Date.parse(row.cancelled_at))) return ignored;
  const end = paidUntil(payment.date_approved);
  if (Date.parse(end) <= Date.now()) return ignored;
  if (row.provider_payment_id !== String(payment.id)) {
    const cancelled = row.status === 'cancelled';
    const status = cancelled ? 'cancelled' : 'active';
    const {error:saveError} = await db.from('professional_plan_subscriptions').update({
      status,subscription_status:status,provider_payment_id:String(payment.id),
      current_period_started_at:payment.date_approved,current_period_ends_at:end,
      subscription_started_at:row.subscription_started_at || payment.date_approved,
      metadata:{...row.metadata,expire_paid_access:cancelled},updated_at:new Date().toISOString()
    }).eq('user_id',userId).eq('updated_at',row.updated_at).select('user_id').single();
    if (saveError) return {error:saveError.message,status:500};
  }
  const activeResult = await activateProfessionalProfile({planId,userId});
  if ('error' in activeResult) return activeResult;
  const {selectedPlan,supabase} = activeResult;

  const { error: creditsError } = await supabase.rpc('grant_ai_credits', {
    p_user_id: userId,
    p_amount: selectedPlan.aiCredits,
    p_description: `${selectedPlan.label} - melhorias com IA do mes`,
    p_payment_provider: 'mercadopago',
    p_payment_id: String(payment.id),
    p_metadata: {
      plan_id: planId,
      product: 'professional_plan',
      included_credits: selectedPlan.aiCredits,
      price: selectedPlan.price
    }
  });

  if (creditsError) {
    return { error: creditsError.message, status: 500 };
  }

  return { ok: true, publicSlug: activeResult.publicSlug };
}

async function activateProfessionalPortfolioTrial({
  payment,
  planId,
  userId
}: {
  payment: any;
  planId: ProfessionalPlanId;
  userId: string;
}) {
  const activeResult = await activateProfessionalProfile({ planId, userId });

  if ('error' in activeResult) {
    return activeResult;
  }

  const selectedPlan = activeResult.selectedPlan;
  const supabase = activeResult.supabase;
  const now = new Date();
  const trialEndsAt = addDays(now, PLANS.professional.portfolioTrial.freeDays);
  const activationFee = PLANS.professional.portfolioTrial.activationFees[planId];

  await supabase.from('professional_plan_subscriptions').upsert(
    {
      user_id: userId,
      plan_id: planId,
      status: 'active',
      provider: 'mercadopago',
      provider_payment_id: String(payment.id),
      provider_subscription_id: null,
      price: activationFee,
      billing_mode: 'launch_offer',
      activation_fee: activationFee,
      monthly_price: selectedPlan.price,
      subscription_status: 'not_started',
      launch_offer_started_at: now.toISOString(),
      launch_offer_ends_at: trialEndsAt.toISOString(),
      subscription_started_at: null,
      current_period_started_at: now.toISOString(),
      current_period_ends_at: trialEndsAt.toISOString(),
      metadata: {
        product: 'professional_activation',
        billing_mode: 'launch_offer',
        activation_name: PLANS.professional.portfolioTrial.activationName,
        activation_fee: activationFee,
        monthly_price: selectedPlan.price,
        trial_days: PLANS.professional.portfolioTrial.freeDays,
        launch_offer_started_at: now.toISOString(),
        launch_offer_ends_at: trialEndsAt.toISOString(),
        subscription_started_at: null,
        trial_ends_at: trialEndsAt.toISOString(),
        payment_method: payment.payment_method_id,
        status: payment.status
      },
      updated_at: now.toISOString()
    },
    { onConflict: 'user_id' }
  );

  const { error: creditsError } = await supabase.rpc('grant_ai_credits', {
    p_user_id: userId,
    p_amount: selectedPlan.aiCredits,
    p_description: `${selectedPlan.label} - creditos de IA da ativacao`,
    p_payment_provider: 'mercadopago',
    p_payment_id: String(payment.id),
    p_metadata: {
      plan_id: planId,
      product: 'professional_activation',
      billing_mode: 'launch_offer',
      included_credits: selectedPlan.aiCredits,
      activation_fee: activationFee,
      monthly_price: selectedPlan.price,
      trial_days: PLANS.professional.portfolioTrial.freeDays
    }
  });

  if (creditsError) {
    return { error: creditsError.message, status: 500 };
  }

  return { ok: true, publicSlug: activeResult.publicSlug, trialEndsAt: trialEndsAt.toISOString() };
}

function matchesPrice(payment: any, amount: number) {
  return Boolean(payment.id) && payment.currency_id === 'BRL' &&
    amount > 0 && Number(payment.transaction_amount) === amount;
}

async function confirmListingPayment({
  listingId,
  payment,
  product,
  renewalDays,
  userId
}: {
  listingId: string;
  payment: any;
  product: string;
  renewalDays?: number | null;
  userId: string;
}) {
  const supabase = createAdminClient();
  const { data: listing, error: listingError } = await supabase
    .from('listings')
    .select('id,owner_id,title,description,features,location,price,images,contact_phone,contact_whatsapp,contact_email,transaction,status,featured_plan,listing_expires_at')
    .eq('id', listingId)
    .maybeSingle();

  if (listingError || !listing) {
    return { error: listingError?.message ?? 'Anúncio não encontrado.', status: 404 };
  }

  if (listing.owner_id !== userId) {
    return { error: 'Pagamento sem permissão para este anúncio.', status: 403 };
  }

  const invalid = { error: 'Valor, moeda ou prazo divergente.', status: 422 };
  const promo = payment.metadata?.coupon_code;
  const prices = PLANS.listing;
  let days: number;
  let amount: number;
  if (product === 'listing_highlight') {
    const plan = listing.featured_plan;
    if (plan !== '7_days' && plan !== '15_days' && plan !== '30_days') return invalid;
    days = getHighlightDurationDays(plan);
    amount = getHighlightPrice(plan);
  } else if (product === 'listing_renewal') {
    if (renewalDays === prices.seasonalRenewal30DurationDays) amount = prices.seasonalRenewal30Price;
    else if (renewalDays === prices.seasonalRenewal60DurationDays) amount = prices.seasonalRenewal60Price;
    else return invalid;
    days = renewalDays;
  } else {
    const seasonal = product === 'seasonal_listing';
    if (seasonal !== (listing.transaction === 'Temporada')) return invalid;
    days = seasonal ? prices.seasonalDurationDays : prices.avulsoDurationDays;
    if (payment.metadata?.publication_days != null && Number(payment.metadata.publication_days) !== days) return invalid;
    amount = seasonal ? prices.seasonalPrice : prices.avulsoPrice;
    if (promo) {
      if (seasonal || typeof promo !== 'string' || !isSecondListingCoupon(promo)) return invalid;
      amount = SECOND_LISTING_COUPON.discountedAmount;
    }
  }
  if (!matchesPrice(payment, amount)) return invalid;
  const review = product === 'listing_publication' || product === 'seasonal_listing'
    ? (await needsManualListingReview(supabase, listing)).length > 0 : false;
  const { error } = await supabase.rpc('apply_listing_payment', {
    p_payment_id: String(payment.id), p_owner_id: userId, p_listing_id: listingId,
    p_product: product, p_days: days, p_review: review,
    p_highlight: product === 'listing_highlight' ? listing.featured_plan : null
  });
  if (error) return { error: 'Falha ao registrar pagamento.', status: 500 };

  const couponCode = payment.metadata?.coupon_code;
  if (product === 'listing_publication' && isSecondListingCoupon(couponCode)) {
    const { error: couponError } = await supabase.from('coupon_redemptions').upsert(
      {
        coupon_code: String(couponCode).toUpperCase(),
        user_id: userId,
        listing_id: listingId,
        payment_id: String(payment.id),
        amount_before: Number(payment.metadata?.coupon_amount_before ?? payment.transaction_amount ?? 0),
        amount_after: Number(payment.metadata?.coupon_amount_after ?? payment.transaction_amount ?? 0)
      },
      { onConflict: 'coupon_code,listing_id' }
    );
    if (couponError) return { error: 'Falha ao registrar cupom.', status: 500 };
  }

  return { ok: true };
}

export async function POST(request: Request) {
  const accessToken = process.env.MERCADO_PAGO_ACCESS_TOKEN;
  if (!accessToken) {
    return NextResponse.json(
      { error: 'Webhook não configurado. Defina MERCADO_PAGO_ACCESS_TOKEN no ambiente.' },
      { status: 501 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const eventType = getEventType(request.url, body);
  const resourceId = getPaymentId(request.url, body);

  if (!resourceId) {
    return NextResponse.json({ error: 'Recurso ausente' }, { status: 400 });
  }

  if (eventType === 'preapproval' || eventType === 'subscription_preapproval') {
    const preapprovalResponse = await fetch(`https://api.mercadopago.com/preapproval/${resourceId}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    });

    const preapproval = await preapprovalResponse.json().catch(() => ({}));

    if (!preapprovalResponse.ok) {
      return NextResponse.json({ error: preapproval.message ?? 'Não foi possível consultar assinatura.' }, { status: 502 });
    }

    const reference = parseExternalReference(preapproval.external_reference);

    const selectedPlan = getProfessionalPlan(reference?.packageId);

    if (reference?.product !== 'professional_plan' || !reference.userId || !selectedPlan) {
      return NextResponse.json({ ok: true, ignored: true, type: eventType });
    }

    const result = await syncProfessionalSubscription({
      preapproval,
      userId: reference.userId,
      planId: selectedPlan.id as ProfessionalPlanId
    });

    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({ ok: true, publicSlug: result.publicSlug, type: eventType });
  }

  let paymentId = resourceId;
  let invoiceSubscription: string | undefined;
  if (eventType === 'subscription_authorized_payment') {
    const response = await fetch('https://api.mercadopago.com/authorized_payments/'+encodeURIComponent(resourceId),
      {headers:{Authorization:'Bearer '+accessToken},cache:'no-store'});
    if (!response.ok) return NextResponse.json({error:'Falha ao consultar cobrança'},{status:502});
    const invoice = await response.json();
    if (!invoice.payment?.id) return NextResponse.json({ignored:true});
    paymentId = String(invoice.payment.id);
    invoiceSubscription = invoice.preapproval_id;
  }
  const paymentResponse = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  const payment = await paymentResponse.json().catch(() => ({}));

  if (!paymentResponse.ok) {
    return NextResponse.json({ error: payment.message ?? 'Não foi possível consultar pagamento.' }, { status: 502 });
  }

  if (payment.status !== 'approved') {
    return NextResponse.json({ ok: true, ignored: true, status: payment.status });
  }

  const reference = parseExternalReference(payment.external_reference);
  let product = payment.metadata?.product ?? reference?.product;
  const packageId = payment.metadata?.package_id ?? reference?.packageId;
  let planId = payment.metadata?.plan_id ?? reference?.packageId;
  let userId = payment.metadata?.user_id ?? reference?.userId;
  const subscriptionId = invoiceSubscription ||
    payment.metadata?.preapproval_id ||
    payment.metadata?.subscription_id ||
    payment.preapproval_id ||
    payment.subscription_id ||
    payment.point_of_interaction?.transaction_data?.subscription_id ||
    null;

  if ((!userId || !planId) && subscriptionId) {
    const preapprovalResponse = await fetch(`https://api.mercadopago.com/preapproval/${subscriptionId}`, {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    });
    const preapproval = await preapprovalResponse.json().catch(() => ({}));
    const preapprovalReference = parseExternalReference(preapproval.external_reference);
    product = product ?? preapprovalReference?.product;
    userId = userId ?? preapprovalReference?.userId;
    planId = planId ?? preapprovalReference?.packageId;
  }

  if (product === 'professional_activation') {
    const selectedPlan = getProfessionalPlan(planId);

    if (!userId || !selectedPlan) {
      return NextResponse.json({ error: 'Ativacao sem usuario ou plano valido.' }, { status: 400 });
    }

    if (!matchesPrice(payment, PLANS.professional.portfolioTrial.activationFees[selectedPlan.id as ProfessionalPlanId])) {
      return NextResponse.json({ error: 'Valor ou moeda divergente.' }, { status: 422 });
    }
    const result = await activateProfessionalPortfolioTrial({
      payment,
      userId,
      planId: selectedPlan.id as ProfessionalPlanId
    });

    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({ ok: true, publicSlug: result.publicSlug });
  }

  if (product === 'professional_plan') {
    const selectedPlan = getProfessionalPlan(planId);

    if (!userId || !selectedPlan) {
      return NextResponse.json({ error: 'Pagamento sem usuario ou plano valido.' }, { status: 400 });
    }

    const result = await activateProfessionalPlan({
      payment,
      userId,
      planId: selectedPlan.id as ProfessionalPlanId,
      subscriptionId
    });

    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({ ok: true, publicSlug: result.publicSlug });
  }

  if (['listing_publication', 'seasonal_listing', 'listing_renewal', 'listing_highlight'].includes(String(product))) {
    const listingId = payment.metadata?.listing_id ?? reference?.packageId;
    const renewalDays = payment.metadata?.renewal_days ? Number(payment.metadata.renewal_days) : null;

    if (!userId || !listingId) {
      return NextResponse.json({ error: 'Pagamento sem usuário ou anúncio válido.' }, { status: 400 });
    }

    const result = await confirmListingPayment({
      payment,
      userId,
      listingId,
      product: String(product),
      renewalDays
    });

    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({ ok: true, listingId, product });
  }

  const selectedPackage = getAiCreditPackage(packageId);

  if (!userId || !selectedPackage) {
    return NextResponse.json({ error: 'Pagamento sem usuario ou pacote valido.' }, { status: 400 });
  }

  if (product !== 'ai_credits' || !matchesPrice(payment, selectedPackage.price)) {
    return NextResponse.json({ error: 'Produto, valor ou moeda divergente.' }, { status: 422 });
  }
  const supabase = createAdminClient();
  const { data: balance, error } = await supabase.rpc('grant_ai_credits', {
    p_user_id: userId,
    p_amount: selectedPackage.credits,
    p_description: `Compra ${selectedPackage.label}`,
    p_payment_provider: 'mercadopago',
    p_payment_id: String(payment.id),
    p_metadata: {
      package_id: selectedPackage.id,
      price: selectedPackage.price,
      payment_method: payment.payment_method_id,
      status: payment.status
    }
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, balance });
}
