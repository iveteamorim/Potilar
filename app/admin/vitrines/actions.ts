'use server';

import { createHash, randomUUID } from 'node:crypto';
import { redirect } from 'next/navigation';
import { slugify } from '@/lib/slugify';
import { revalidatePath } from 'next/cache';

import { createAdminClient } from '@/lib/supabase/admin';
import { brokerClaimHash, brokerOrigin, newBrokerToken, requireBrokerAdmin } from '@/lib/brokerPortfolio.server';
import { getPublicProfilePath } from '@/lib/publicProfile';
import { isPortfolioManagerEmail } from '@/lib/portfolioManagerEmail';
import { parseListingCsv } from '@/lib/listingCsvImport';
import { parseBrokerPortfolio } from '@/lib/brokerPortfolio';

const preparationOrigin = brokerOrigin + '/admin/vitrines?vitrine=';

export async function createPendingBroker(form: FormData) {
  await requireBrokerAdmin();
  const name = String(form.get('name') ?? '').trim();
  const baseSlug = slugify(name).slice(0, 63).replace(/-$/, '');
  if (!baseSlug || name.length > 120) redirect('/admin/vitrines?error=nome');

  const admin = createAdminClient();
  const { data: existingProfile, error: profileError } = await admin.from('profiles')
    .select('id').eq('public_slug', baseSlug).maybeSingle();
  if (profileError) redirect('/admin/vitrines?error=criar');
  const slug = existingProfile ? baseSlug + '-' + randomUUID().slice(0, 8) : baseSlug;
  const { error } = await admin.from('broker_portfolios').insert({
    slug, display_name: name, catalog_url: preparationOrigin + slug, draft_rows: []
  });
  if (error) redirect('/admin/vitrines?error=' + (error.code === '23505' ? 'duplicado' : 'criar'));
  revalidatePath('/admin/vitrines');
  redirect('/mi-cuenta?vitrine=' + slug + '&secao=perfil-publico');
}

export async function importPendingBrokerCsv(slug: string, form: FormData) {
  await requireBrokerAdmin();
  const returnUrl = '/mi-cuenta/importar?vitrine=' + encodeURIComponent(slug);
  const csv = String(form.get('csv') ?? '');
  if (csv.length > 800_000) redirect(returnUrl + '&importError=limite');
  const rows = parseListingCsv(csv).filter(({ price }) => Number.isInteger(price) && price > 0 && price <= 2147483647);
  if (!rows.length) redirect(returnUrl + '&importError=vazio');
  const batch = rows.slice(0, 120).map((row) => {
    const reference = createHash('sha256').update([row.title, row.city, row.neighborhood, row.transaction].map((value) => slugify(value ?? '')).join('|')).digest('hex');
    return { ...row, images: row.images.filter((url) => url.startsWith('https://')).slice(0, 12), notes: [],
      sourceUrl: brokerOrigin + '/admin/vitrines?vitrine=' + encodeURIComponent(slug) + '&ficha=' + reference };
  });
  const { data, error } = await createAdminClient().rpc('append_broker_portfolio_drafts', { p_slug: slug, p_rows: batch });
  if (error || typeof data !== 'number') redirect(returnUrl + '&importError=guardar');
  revalidatePath('/mi-cuenta');
  redirect(returnUrl + '&imported=' + data);
}

export async function saveBrokerPortfolio(raw: string) {
  await requireBrokerAdmin();
  try {
    const batch = parseBrokerPortfolio(raw);
    const admin = createAdminClient();
    const { data: initial, error: initialError } = await admin.from('broker_portfolios')
      .update({ catalog_url: batch.catalog, draft_rows: batch.rows })
      .eq('slug', batch.slug).eq('catalog_url', preparationOrigin + batch.slug)
      .is('owner_id', null).select('slug').maybeSingle();
    if (initialError) return { error: initialError.message };

    const { error } = initial ? { error: null } : await admin.rpc('prepare_broker_portfolio', {
      p_slug: batch.slug, p_name: batch.name, p_catalog: batch.catalog, p_rows: batch.rows, p_creci: batch.creci || null
    });
    if (error) return { error: error.message };
    if (batch.photoUrl) {
      const photoResult = await admin.from('broker_portfolios').update({ photo_url: batch.photoUrl })
        .eq('slug', batch.slug).is('owner_id', null);
      if (photoResult.error) return { error: photoResult.error.message };
    }
    return { slug: batch.slug, publicUrl: brokerOrigin + getPublicProfilePath(batch.slug) };
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Não foi possível guardar o lote.' };
  }
}

export async function issueBrokerInvite(slug: string) {
  await requireBrokerAdmin();
  const token = newBrokerToken();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await createAdminClient().from('broker_portfolios')
    .update({ claim_hash: brokerClaimHash(token), expires_at: expiresAt })
    .eq('slug', slug).is('owner_id', null).select('slug').maybeSingle();
  if (error || !data) return { error: 'Não foi possível emitir o convite para esta vitrine.' };
  return { privateUrl: brokerOrigin + '/resgatar-vitrine#' + token, expiresAt };
}

export async function editPendingPortfolio(slug: string, form: FormData) {
  await requireBrokerAdmin();
  const displayName = String(form.get('company_name') ?? '').trim();
  const creci = String(form.get('creci') ?? '').trim();
  const photo = form.get('photoFile');
  if (!displayName || displayName.length > 120 || (creci && !/^[a-zA-Z0-9/ -]{3,24}$/.test(creci))
    ) {
    throw new Error('Confira o nome, CRECI e URL HTTPS da foto.');
  }

  const admin = createAdminClient();
  let photoUrl: string | undefined;
  if (photo instanceof File && photo.size) {
    if (photo.size > 800_000 || !['image/jpeg', 'image/png', 'image/webp'].includes(photo.type)) {
      throw new Error('Selecione uma foto JPG, PNG ou WebP de ate 800 KB.');
    }
    const bytes = Buffer.from(await photo.arrayBuffer());
    const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
    const png = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const webp = bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
    const type = jpeg ? 'image/jpeg' : png ? 'image/png' : webp ? 'image/webp' : '';
    if (type !== photo.type) throw new Error('Formato de imagem invalido.');
    const bucket = admin.storage.from('professional-profile-images');
    const imagePath = 'pending/' + encodeURIComponent(slug) + '/' + randomUUID() + '.' + type.split('/')[1];
    const { error } = await bucket.upload(imagePath, bytes, { contentType: type });
    if (error) throw new Error(error.message);
    photoUrl = bucket.getPublicUrl(imagePath).data.publicUrl;
  }

  const { data, error } = await admin.from('broker_portfolios')
    .update({ display_name: displayName, creci: creci || null, ...(photoUrl ? { photo_url: photoUrl } : {}) })
    .eq('slug', slug).is('owner_id', null).select('slug').maybeSingle();
  if (error || !data) throw new Error(error?.message ?? 'Vitrine indisponivel para edicao.');
  revalidatePath('/admin/vitrines');
  revalidatePath('/mi-cuenta');
  revalidatePath(getPublicProfilePath(slug));
}

export async function editPendingListing(slug: string, sourceUrl: string, form: FormData) {
  await requireBrokerAdmin();
  const admin = createAdminClient();
  const { data, error } = await admin.from('broker_portfolios')
    .select('display_name,catalog_url,draft_rows').eq('slug', slug).is('owner_id', null).maybeSingle();
  if (error || !data) throw new Error(error?.message ?? 'Vitrine indisponivel para edicao.');
  const rows = data.draft_rows as ReturnType<typeof parseBrokerPortfolio>['rows'];
  const previous = rows.find((row) => row.sourceUrl === sourceUrl);
  if (!previous) throw new Error('Ficha indisponivel.');
  const value = (name: string) => String(form.get(name) ?? '').trim();
  const candidate = {
    ...previous,
    title: value('title'),
    city: value('city'),
    neighborhood: value('neighborhood'),
    transaction: value('transaction'),
    propertyType: value('propertyType'),
    price: Number(value('price')),
    bedrooms: Number(value('bedrooms')),
    bathrooms: Number(value('bathrooms')),
    parking: Number(value('parking')),
    areaSqm: Number(value('areaSqm')) || null,
    description: value('description'),
    images: value('images').split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
  };
  if (candidate.images.length > 12 || candidate.images.some((url) => !/^https:\/\//i.test(url))) {
    throw new Error('Informe ate 12 enderecos HTTPS para as fotos.');
  }
  const batch = parseBrokerPortfolio(JSON.stringify({
    slug, displayName: data.display_name, catalog: data.catalog_url,
    drafts: [{ sourceUrl, listing: candidate }],
    issues: [{ row: 1, warnings: previous.notes }]
  }), { allowInternalDraft: true });
  const result = await admin.from('broker_portfolios')
    .update({ draft_rows: rows.map((row) => row.sourceUrl === sourceUrl ? { ...batch.rows[0], sourceUrl } : row) })
    .eq('slug', slug).is('owner_id', null).select('slug').maybeSingle();
  if (result.error || !result.data) throw new Error(result.error?.message ?? 'Vitrine indisponivel para edicao.');
  revalidatePath('/admin/vitrines');
  revalidatePath('/mi-cuenta');
}


export async function issueMarcusAccountHandoff() {
  await requireBrokerAdmin();
  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('id')
    .eq('public_slug', 'marcus-travassos-imoveis').eq('account_type', 'corretor').maybeSingle();
  if (!profile) return { error: 'Conta profissional indisponivel.' };
  const { data: account } = await admin.auth.admin.getUserById(profile.id);
  if (!account?.user?.email_confirmed_at || !isPortfolioManagerEmail(account.user.email)) {
    return { error: 'A conta ja foi transferida ou nao usa o acesso de preparacao.' };
  }

  const { data: existing, error: lookupError } = await admin.from('broker_account_handoffs')
    .select('claimed_at').eq('source_id', profile.id).maybeSingle();
  if (lookupError || existing?.claimed_at) return { error: 'Transferencia indisponivel.' };

  const token = newBrokerToken();
  const row = {
    source_id: profile.id,
    claim_hash: brokerClaimHash(token),
    expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
  };
  const { data, error } = existing
    ? await admin.from('broker_account_handoffs').update(row).eq('source_id', profile.id).is('claimed_at', null).select('source_id').maybeSingle()
    : await admin.from('broker_account_handoffs').insert(row).select('source_id').maybeSingle();
  if (error || !data) return { error: 'Nao foi possivel emitir o link de transferencia.' };
  return { privateUrl: brokerOrigin + '/resgatar-vitrine#' + token };
}
