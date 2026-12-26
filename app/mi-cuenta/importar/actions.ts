'use server';

import { listingPlace } from '@/lib/listingPlace';
import { photoLimitFor } from '@/lib/photoLimits';
import { publicContactEmail } from '@/lib/publicContactEmail';
import {registerImport} from '@/lib/courtesyStore.server';
import {ownerPages} from '@/lib/ownerPages.server';
import {withImportLock,syncOwner,reviewFeed} from '@/lib/crmSync.server';
import { xmlReview } from '@/lib/crmXml';
import {downloadXml} from '@/lib/crmDownload';
import { hasAdminImportAccess } from '@/lib/adminReturnSession';
import { parseSpreadsheet } from '@/lib/listingSpreadsheet';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { slugify } from '@/lib/slugify';
import { getListingCapacitySnapshot } from '@/lib/listingCapacity.server';

type ImportRow = {
  title: string;
  propertyType: string;
  transaction: string;
  price: number;
  city: string;
  neighborhood: string | null;
  bedrooms: number;
  bathrooms: number;
  parking: number;
  areaSqm: number | null;
  description: string;
  images: string[];
};

const MAX_IMPORT_ROWS = 120;

export async function previewXml(raw: string, sync: boolean, connected = false) {
  const db = createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return { error: 'Entre novamente para analisar o XML.' } as const;
  const { data: profile } = await db.from('profiles').select('role,account_type').eq('id', user.id).single();
  if (!profile || (profile.role !== 'admin' && !['corretor', 'imobiliaria'].includes(profile.account_type))) {
    return { error: 'A importação exige uma conta profissional.' } as const;
  }
  try {
    const url = raw.trim();
    if (sync) {
      const summary = await reviewFeed(user.id, url, connected, await hasAdminImportAccess(user.id));
      return { summary: { ...summary, mode: 'sync' } } as const;
    }
    const xml = await downloadXml(url);
    const { summary } = xmlReview(xml, url, 'once', user.id);
    return { summary: { ...summary, mode: 'once' } } as const;
  } catch (error) {
    const code = error instanceof Error ? error.message : '';
    const messages: Record<string,string> = {
      xml_id: 'Para sincronizar, cada imóvel precisa de um código único e permanente.',
      xml_empty: 'Nenhum imóvel encontrado.',
      xml_size: 'O XML ultrapassa o limite de 8 MB.',
      xml_invalid: 'Confira o formato do XML, a cidade e o preço dos imóveis.',
    };
    return { error: messages[code] || 'Não foi possível ler o XML. Confira o link e o formato.' } as const;
  }
}

export async function importListingsFromCsv(formData: FormData) {
  const csv = String(formData.get('csv') ?? '');
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?next=/mi-cuenta/importar');
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role,account_type,professional_plan,full_name,company_name,phone,email')
    .eq('id', user.id)
    .single();

  if (!profile || (profile.role !== 'admin' && !['corretor', 'imobiliaria'].includes(profile.account_type))) {
    redirect('/mi-cuenta/importar?error=professional');
  }

  const parsed = parseSpreadsheet(csv, profile.role === 'admin' || await hasAdminImportAccess(user.id));
  if (parsed.error) redirect('/mi-cuenta/importar?error=csv');
  const rows = parsed.rows.map(row => row.listing);

  if (rows.length === 0) {
    redirect('/mi-cuenta/importar?error=empty');
  }

  if (formData.get('mode') === 'repair') {
    if (!(await hasAdminImportAccess(user.id))) redirect('/mi-cuenta/importar?error=professional');
    let repaired = 0;
    for (const row of rows) {
      // Only repair the exact signature of the old split-on-comma bug.
      const prefix = row.description.split(',')[0].trim();
      if (!prefix || prefix === row.description || !row.images.length) continue;
      const match = {
        owner_id: user.id, status: 'pending', transaction: 'Aluguel', title: row.title,
        location: row.city, price: row.price, property_type: row.propertyType, description: prefix
      };
      const { data: target, error } = await supabase.from('listings').select('id')
        .match(match).eq('images', '{}').is('price_period', null).limit(2);
      if (error || target?.length !== 1) continue;
      const { data: updated } = await supabase.from('listings')
        .update({ description: row.description, images: Array.from(new Set(row.images)).slice(0, 10), transaction: row.transaction })
        .eq('id', target[0].id).match(match).eq('images', '{}').is('price_period', null).select('id');
      if (updated?.length === 1) repaired++;
    }
    revalidatePath('/mi-cuenta');
    redirect(`/mi-cuenta/importar?repaired=${repaired}&unchanged=${rows.length - repaired}`);
  }

  const result = await insertImportedRows(rows, 'csv');
  revalidatePath('/mi-cuenta');
  redirect(`/mi-cuenta/importar?success=${result.imported}&skipped=${result.skipped}&limit=${result.limit}`);
}

async function insertImportedRows(rows: ImportRow[], source: 'csv' | 'xml') {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?next=/mi-cuenta/importar');
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role,account_type,professional_plan,full_name,company_name,phone,email')
    .eq('id', user.id)
    .single();

  if (!profile || (profile.role !== 'admin' && !['corretor', 'imobiliaria'].includes(profile.account_type))) {
    redirect('/mi-cuenta/importar?error=professional');
  }

  return withImportLock(user.id, async () => {
    const snapshot = await getListingCapacitySnapshot(user.id, profile);
    const kind = snapshot.decision.action === 'allow_plan' ? 'plan' : 'free';
    const photoLimit = photoLimitFor(profile.account_type, kind);
    const managingBroker = await hasAdminImportAccess(user.id);
    const unlimited = profile.role === 'admin' || managingBroker;
    const availableSlots = unlimited ? Infinity : snapshot.importableSlots;

    if (availableSlots <= 0) {
      redirect(`/mi-cuenta/importar?error=import_limit&limit=${snapshot.coveredLimit}&available=0`);
    }

    const existing = await ownerPages((from, to) =>
      createAdminClient()
        .from('listings')
        .select('id,owner_id,slug,created_at,status,title,location,transaction,neighborhood,images,description')
        .eq('owner_id', user.id)
        .order('id')
        .range(from, to),
    );
    const signature = (
      title: string,
      city: string,
      operation: string,
      area: string | null,
      images: string[],
      description: string,
    ) =>
      JSON.stringify([
        slugify(title),
        slugify(city),
        operation,
        slugify(area || ''),
        images[0] || description.trim(),
      ]);
    const known = new Set(
      existing.map((r) => {
        const place = listingPlace(r.location, r.neighborhood);
        return signature(r.title, place.location, r.transaction, place.neighborhood ?? null, r.images, r.description || '');
      }),
    );
    const fresh = rows.map(row => {
      const place = listingPlace(row.city, row.neighborhood);
      return { ...row, city: place.location, neighborhood: place.neighborhood ?? null };
    }).filter((r) => {
      const key = signature(r.title, r.city, r.transaction, r.neighborhood, r.images, r.description);
      if (known.has(key)) return false;
      known.add(key);
      return true;
    });
    const acceptedRows = unlimited ? fresh : fresh.slice(0, Math.min(availableSlots, MAX_IMPORT_ROWS));
    const skipped = rows.length - acceptedRows.length;

    if (!acceptedRows.length) redirect('/mi-cuenta/importar?error=duplicates');
    const now = Date.now();
    const contactName = profile.company_name || profile.full_name || user.email || 'Anunciante';
    const email = publicContactEmail(profile.email ?? user.email);
    const payload = acceptedRows.map((row, index) => ({
      owner_id: user.id,
      title: row.title,
      slug: slugify(`${row.title}-${row.city}-potilar-${source}-${now}-${index}`),
      property_type: row.propertyType,
      transaction: row.transaction,
      price: row.price,
      bedrooms: row.bedrooms,
      bathrooms: row.bathrooms,
      parking: row.parking,
      area_sqm: row.areaSqm,
      location: row.city,
      neighborhood: row.neighborhood,
      lat: -5.7945,
      lng: -35.211,
      description: row.description,
      features: [],
      images: Array.from(new Set(row.images)).slice(0, photoLimit),
      contact_name: contactName,
      contact_phone: profile.phone ?? null,
      contact_whatsapp: profile.phone ?? null,
      contact_email: email ?? null,
      contact_methods: profile.phone ? ['whatsapp'] : email ? ['email'] : [],
      status: 'pending',
      payment_status: 'not_required',
      publication_kind: kind,
    }));

    // The broker's database session still enforces the plan during admin access.
    // Only verified administrators can elevate this write, with owner_id fixed above.
    const writer = unlimited ? createAdminClient() : supabase;
    let { data: inserted, error } = await writer.from('listings').insert(payload as any).select('created_at');

    if (error && /publication_kind|column|schema cache/i.test(error.message)) {
      const legacyPayload = payload.map(({ publication_kind: _kind, ...row }) => row);
      const retry = await writer.from('listings').insert(legacyPayload as any).select('created_at');
      inserted = retry.data;
      error = retry.error;
    }

    if (error) {
      redirect(`/mi-cuenta/importar?error=${encodeURIComponent(error.message)}`);
    }

    if(inserted?.[0] && profile.role !== 'admin') await registerImport(user.id,profile.account_type,managingBroker,acceptedRows.length,existing,inserted[0].created_at);
    return {
      imported: acceptedRows.length,
      skipped,
      limit: snapshot.coveredLimit,
      available: availableSlots,
    };
  });
}

export async function manageXml(formData:FormData) {
  const {data:{user}}=await createClient().auth.getUser();
  if(!user) redirect('/login?next=/mi-cuenta/importar');
  const action=formData.get('action');
  if(action!=='connect' && action!=='run' && action!=='disconnect') return;
  let issue='';
  try {
    await syncOwner(user.id,action,String(formData.get('xml_url')||'').trim(), await hasAdminImportAccess(user.id), String(formData.get('digest') || ''));
  } catch(error) {
    issue=error instanceof Error && /^xml_[a-z]+$/.test(error.message)?error.message:'xml_invalid';
  }
  revalidatePath('/mi-cuenta','layout');
  redirect('/mi-cuenta/importar?source=xml'+(issue?'&error='+issue:''));
}

export async function importListingsFromXml(formData: FormData) {
  if(formData.get('action')==='connect') return manageXml(formData);
  const {data:{user}}=await createClient().auth.getUser();
  if(!user) redirect('/login?next=/mi-cuenta/importar');
  const xmlUrl = String(formData.get('xml_url') ?? '').trim();
  const xml=await downloadXml(xmlUrl).catch(()=>null);
  if(!xml) redirect('/mi-cuenta/importar?error=xml_fetch');
  let review: ReturnType<typeof xmlReview>;
  try {
    review = xmlReview(xml, xmlUrl, 'once', user.id);
  } catch {
    redirect('/mi-cuenta/importar?error=xml_invalid');
  }
  if (review.summary.digest !== formData.get('digest')) redirect('/mi-cuenta/importar?error=xml_changed');
  const rows: ImportRow[] = review.active.map(({values: v}) => ({
    title: v.title, propertyType: v.property_type, transaction: v.transaction, price: v.price,
    city: v.location, neighborhood: v.neighborhood, bedrooms: v.bedrooms ?? 0,
    bathrooms: v.bathrooms ?? 0, parking: v.parking ?? 0, areaSqm: v.area_sqm,
    description: v.description, images: v.images,
  }));

  if (rows.length === 0) {
    redirect('/mi-cuenta/importar?error=xml_empty');
  }

  const result = await insertImportedRows(rows, 'xml');
  revalidatePath('/mi-cuenta');
  redirect(`/mi-cuenta/importar?success=${result.imported}&skipped=${result.skipped}&limit=${result.limit}&source=xml`);
}
