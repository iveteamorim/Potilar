'use server';

import { isPreparedAgency } from '@/lib/adminCreatedBroker';

import { randomBytes } from 'crypto';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { clearAdminReturnSession, readAdminReturnSession, writeAdminReturnSession } from '@/lib/adminReturnSession';
import { BASE_URL } from '@/lib/config';
import { brokerClaimHash, newBrokerToken } from '@/lib/brokerPortfolio.server';
import { buildPublicProfileSlug } from '@/lib/publicProfile';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/supabase/config';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

const MAX_LINES = 80;
const LOGIN_DOMAIN = 'acesso.potilar.com.br';

export type CreatedCorretorAccess = {
  id: string;
  name: string;
  login: string;
  password: string;
  note?: string;
};

type AdminCorretorUser = {
  id: string;
  email: string;
  created_at: string;
  user_metadata: Record<string, unknown>;
  app_metadata: Record<string, unknown>;
};

async function requireAdmin() {
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error('Entre como administrador.');
  }

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single();
  if (profile?.role !== 'admin') {
    throw new Error('Sem permissão de admin.');
  }

  return { userId: user.id, admin: createAdminClient(), supabase };
}

function isValidCpf(value: string) {
  const digits = value.replace(/\D/g, '');
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;

  const digitAt = (length: number) => {
    const sum = digits
      .slice(0, length)
      .split('')
      .reduce((total, digit, index) => total + Number(digit) * (length + 1 - index), 0);
    const remainder = sum % 11;
    return remainder < 2 ? 0 : 11 - remainder;
  };

  return digitAt(9) === Number(digits[9]) && digitAt(10) === Number(digits[10]);
}

function parseBrokerLine(line: string, accountType: 'corretor' | 'imobiliaria') {
  const raw = line.trim();
  if (!raw) return null;

  const parts = raw.split('|').map((part) => part.trim());
  const fullName = parts[0] ?? '';
  const creci = parts[1] || '';
  const phoneDigits = (parts[2] ?? '').replace(/\D/g, '');
  const document = (parts[3] ?? '').replace(/\D/g, '');

  if (fullName.length < 2) {
    return { error: `Nome curto demais: ${raw}` };
  }

  if (fullName.length > 120) {
    return { error: `Nome longo demais: ${fullName.slice(0, 40)}` };
  }

  if (accountType === 'imobiliaria' && parts[3] && document.length !== 14) {
    return { error: fullName + ': confira o CNPJ informado.' };
  }
  if (accountType === 'imobiliaria' && creci && (creci.length < 3 || creci.length > 40)) {
    return { error: fullName + ': confira o CRECI PJ informado.' };
  }

  return {
    full_name: fullName,
    creci: creci.trim().length >= 3 ? creci.trim().slice(0, 40) : null,
    phone: phoneDigits.length >= 8 ? phoneDigits : null,
    document: accountType === 'imobiliaria' || isValidCpf(document) ? document : ''
  };
}

function makePassword() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = randomBytes(10);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
}

function isAdminCreatedCorretor(user: { email?: string | null; user_metadata?: Record<string, unknown> | null }) {
  return user.user_metadata?.admin_corretor === true && Boolean(user.email?.endsWith(`@${LOGIN_DOMAIN}`));
}

function metadataText(metadata: Record<string, unknown>, key: string) {
  const value = metadata[key];
  return typeof value === 'string' && value.trim() ? value : null;
}

async function listAdminCreatedUsers(admin: ReturnType<typeof createAdminClient>) {
  const found: AdminCorretorUser[] = [];

  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);

    for (const user of data.users) {
      if (!user.email || (!isAdminCreatedCorretor(user) && user.app_metadata?.potilar_prepared_broker !== true)) continue;
      found.push({
        id: user.id,
        email: user.email,
        created_at: user.created_at,
        user_metadata: user.user_metadata ?? {},
        app_metadata: user.app_metadata ?? {}
      });
    }

    if (data.users.length < 200) break;
  }

  return found.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

async function loadAdminCreatedUser(admin: ReturnType<typeof createAdminClient>, id: string) {
  const { data, error } = await admin.auth.admin.getUserById(id);
  if (error || !data.user?.email || !isAdminCreatedCorretor(data.user)) {
    throw new Error('Essa conta não foi criada neste painel e não será alterada.');
  }
  return data.user;
}

async function saveCorretorProfile(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  input: { login: string; fullName: string; creci: string | null; phone: string | null; document: string; accountType: 'corretor' | 'imobiliaria' }
) {
  const base = {
    id: userId,
    email: input.login,
    full_name: input.fullName,
    ...(input.accountType === 'imobiliaria' ? { company_name: input.fullName } : {}),
    public_slug: buildPublicProfileSlug(input.fullName, userId)
  };

  const pendingAgency = input.accountType === 'imobiliaria' && (!input.document || !input.creci);
  const saveParticular = () =>
    admin.from('profiles').upsert({
      ...base,
      phone: input.phone,
      account_type: 'particular'
    });

  const saveCorretor = (phone: string | null) =>
    admin.from('profiles').upsert({
      ...base,
      phone,
      account_type: pendingAgency ? 'particular' : input.accountType,
      advertiser_document: pendingAgency ? null : input.document || null,
      creci: input.creci
    });

  let result = await saveCorretor(input.phone);
  const message = result.error?.message.toLowerCase() ?? '';
  if (message.includes('phone') || message.includes('unique') || message.includes('duplicate')) {
    result = await saveCorretor(null);
  }
  if (!result.error) return undefined;

  if (input.accountType === 'imobiliaria' || (input.document && input.creci) || !/INVALID_CPF|CRECI_REQUIRED/i.test(result.error.message)) {
    throw new Error(result.error.message);
  }

  const retry = await saveParticular();
  if (!retry.error) return 'CPF e CRECI podem ser colocados depois.';
  throw new Error(result.error?.message ?? 'Não foi possível salvar o perfil.');
}

export async function createPendingCorretores(lines: string, accountType: 'corretor' | 'imobiliaria' = 'corretor') {
  const { admin } = await requireAdmin();
  if (accountType !== 'corretor' && accountType !== 'imobiliaria') return { created: 0, skipped: ['Tipo de conta inválido.'] };
  const parsed = lines
    .split(/\r?\n/)
    .map(line => parseBrokerLine(line, accountType))
    .filter((item): item is NonNullable<typeof item> => item !== null);

  if (parsed.length === 0) {
    return { created: 0, skipped: ['Escreva ao menos um nome.'] };
  }

  if (parsed.length > MAX_LINES) {
    return { created: 0, skipped: [`No máximo ${MAX_LINES} contas por vez.`] };
  }

  const skipped = parsed.flatMap((item) => ('error' in item ? [item.error] : []));
  const rows = parsed.flatMap((item) => ('error' in item ? [] : [item]));

  if (rows.length === 0) return { created: 0, skipped };

  let created = 0;
  for (const row of rows) {
    if (accountType === 'imobiliaria' && row.document) {
      const validation = await admin.rpc('is_valid_cnpj', { input: row.document });
      if (validation.error || validation.data !== true) {
        skipped.push(row.full_name + ': não foi possível validar o CNPJ.');
        continue;
      }
    }
    const pendingAgency = accountType === 'imobiliaria' && (!row.document || !row.creci);
    const login = `${accountType}.${randomBytes(6).toString('hex')}@${LOGIN_DOMAIN}`;
    const { data, error } = await admin.auth.admin.createUser({
      email: login,
      password: makePassword(),
      email_confirm: true,
      ...(accountType === 'imobiliaria' ? { app_metadata: { potilar_prepared_account_type: 'imobiliaria' } } : {}),
      user_metadata: {
        admin_corretor: true,
        full_name: row.full_name,
        account_type: pendingAgency ? 'particular' : accountType,
        ...(pendingAgency && row.document ? { potilar_pending_cnpj: row.document } : {}),
        creci: row.creci,
        phone: row.phone
      }
    });

    if (error || !data.user) {
      skipped.push(`${row.full_name}: ${error?.message ?? 'não foi possível criar'}`);
      continue;
    }

    try {
      const note = await saveCorretorProfile(admin, data.user.id, {
        login,
        fullName: row.full_name,
        creci: row.creci,
        phone: row.phone,
        document: row.document,
        accountType
      });
      if (note) skipped.push(`${row.full_name}: ${note}`);
      created += 1;
    } catch (error) {
      await admin.auth.admin.deleteUser(data.user.id);
      skipped.push(`${row.full_name}: ${error instanceof Error ? error.message : 'não foi possível salvar o perfil'}`);
    }
  }

  revalidatePath('/admin/corretores');
  return { created, skipped };
}

function canSetPendingAgency(profile: {
  account_type: string | null;
  advertiser_document: string | null;
  professional_plan: string | null;
}) {
  return ['particular', 'corretor'].includes(profile.account_type ?? '')
    && !profile.advertiser_document?.trim()
    && !profile.professional_plan;
}

export async function listAdminCreatedCorretores() {
  const { admin } = await requireAdmin();
  const users = await listAdminCreatedUsers(admin);
  if (!users.length) return [];
  const { data: profiles } = await admin.from('profiles').select('id,account_type,advertiser_document,professional_plan')
    .in('id', users.map(user => user.id));
  const pending = new Set(profiles?.filter(profile => canSetPendingAgency(profile)).map(profile => profile.id));
  return users.map(user => ({
    ...user,
    canSetAgency: isAdminCreatedCorretor(user) && pending.has(user.id) && !isPreparedAgency(user)
  }));
}

export async function issueCorretorFirstAccess(id: string) {
  const { admin } = await requireAdmin();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: 'Corretor inválido.' };
  const account = await loadAdminCreatedUser(admin, id);
  const { data: profile } = await admin.from('profiles').select('role').eq('id', id).maybeSingle();
  if (profile?.role !== 'owner' || !account.email || !account.email_confirmed_at) {
    return { error: 'Conta profissional indisponível.' };
  }

  const stateHash = brokerClaimHash('broker-first-access-owner:' + id);
  const token = newBrokerToken();
  const attempts = admin.from('broker_claim_attempts');
  const removed = await attempts.delete().eq('state_hash', stateHash);
  if (removed.error) return { error: 'Não foi possível substituir o link anterior.' };
  const issued = await attempts.insert({
    state_hash: stateHash,
    claim_hash: brokerClaimHash('broker-first-access:' + token),
    email: account.email,
    verifier: { firstAccessBrokerId: id },
    expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
  });
  if (issued.error) return { error: 'Não foi possível gerar o link.' };
  return { url: BASE_URL + '/primeiro-acesso/iniciar?token=' + token };
}

export async function grantCorretorAccess(id: string): Promise<CreatedCorretorAccess> {
  const { admin } = await requireAdmin();
  const brokerId = id.trim();
  if (!/^[0-9a-f-]{36}$/i.test(brokerId)) {
    throw new Error('Corretor inválido.');
  }

  const user = await loadAdminCreatedUser(admin, brokerId);
  const password = makePassword();
  const metadata = user.user_metadata ?? {};
  const { error } = await admin.auth.admin.updateUserById(user.id, {
    password,
    email_confirm: true,
    user_metadata: {
      ...metadata,
      admin_corretor: true,
      access_granted_at: new Date().toISOString()
    }
  });

  if (error || !user.email) throw new Error(error?.message ?? 'Não foi possível gerar o acesso.');

  const login = user.email.trim().toLowerCase();
  const verificationClient = createSupabaseClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
  const verification = await verificationClient.auth.signInWithPassword({ email: login, password });
  if (verification.data.session) await verificationClient.auth.signOut({ scope: 'local' });
  if (verification.error || verification.data.user?.id !== user.id) {
    throw new Error('O Supabase não confirmou o acesso gerado: ' + (verification.error?.message ?? 'conta divergente'));
  }

  revalidatePath('/admin/corretores');

  return {
    id: user.id,
    name: metadataText(metadata, 'full_name') ?? 'Corretor',
    login,
    password
  };
}

function redirectError(error: unknown): never {
  if (typeof error === 'object' && error !== null && 'digest' in error && String((error as { digest?: string }).digest).startsWith('NEXT_REDIRECT')) {
    throw error;
  }
  const message = error instanceof Error ? error.message : 'Não foi possível abrir o painel.';
  redirect(`/admin/corretores?error=${encodeURIComponent(message)}`);
}

export async function openCorretorPanel(formData: FormData) {
  try {
    const { admin, supabase } = await requireAdmin();
    clearAdminReturnSession();
    const brokerId = String(formData.get('id') ?? '').trim();
    if (!/^[0-9a-f-]{36}$/i.test(brokerId)) throw new Error('Corretor inválido.');

    const user = await loadAdminCreatedUser(admin, brokerId);
    const { data: targetProfile } = await admin.from('profiles').select('role,account_type,advertiser_document,professional_plan').eq('id', user.id).maybeSingle();
    if (targetProfile?.role === 'admin') throw new Error('Essa conta de admin não pode ser aberta por aqui.');
    if (formData.get('accountType') === 'imobiliaria') {
      if (targetProfile?.role !== 'owner' || !canSetPendingAgency(targetProfile)) {
        throw new Error('Esta opção só pode ser usada em contas com cadastro profissional pendente.');
      }
      const { error } = await admin.auth.admin.updateUserById(user.id, {
        app_metadata: { ...user.app_metadata, potilar_prepared_account_type: 'imobiliaria' }
      });
      if (error) throw new Error(error.message);
    }
    const account = { userId: user.id, login: user.email as string };
    const row = { full_name: metadataText(user.user_metadata ?? {}, 'full_name') ?? 'Corretor' };

    const {
      data: { session }
    } = await supabase.auth.getSession();
    if (!session?.refresh_token) throw new Error('Sua sessão de admin expirou. Entre de novo.');

    const link = await admin.auth.admin.generateLink({ type: 'magiclink', email: account.login });
    if (link.data?.user && link.data.user.id !== user.id) throw new Error('Conta de corretor incompatível.');
    const tokenHash = link.data?.properties?.hashed_token;
    if (link.error || !tokenHash) throw new Error(link.error?.message ?? 'Não foi possível abrir o painel.');

    const { data: verified, error: verifyError } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: 'magiclink'
    });
    if (verifyError || verified.session?.user.id !== account.userId) {
      throw new Error(verifyError?.message ?? 'A sessão do corretor não foi iniciada.');
    }
    writeAdminReturnSession({ refreshToken: session.refresh_token, name: row.full_name });

    revalidatePath('/mi-cuenta');
  } catch (error) {
    redirectError(error);
  }

  redirect('/mi-cuenta');
}

async function refreshAdminSession(refreshToken: string) {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ refresh_token: refreshToken })
  });

  if (!response.ok) return null;
  const payload = (await response.json()) as { access_token?: string; refresh_token?: string };
  if (!payload.access_token || !payload.refresh_token) return null;
  return { access_token: payload.access_token, refresh_token: payload.refresh_token };
}

export async function returnToAdmin() {
  const saved = readAdminReturnSession();
  if (!saved) redirect('/admin/corretores');

  const supabase = createClient();
  const refreshed = await refreshAdminSession(saved.refreshToken);
  clearAdminReturnSession();

  if (!refreshed) {
    await supabase.auth.signOut();
    redirect('/login?next=/admin/corretores');
  }

  const { error } = await supabase.auth.setSession({
    access_token: refreshed.access_token,
    refresh_token: refreshed.refresh_token
  });

  if (error) {
    await supabase.auth.signOut();
    redirect('/login?next=/admin/corretores');
  }

  redirect('/admin/corretores');
}

export async function removePendingCorretor(id: string) {
  const { admin } = await requireAdmin();
  const brokerId = id.trim();
  if (!/^[0-9a-f-]{36}$/i.test(brokerId)) {
    throw new Error('Corretor inválido.');
  }

  const user = await loadAdminCreatedUser(admin, brokerId);
  if (metadataText(user.user_metadata ?? {}, 'access_granted_at')) {
    throw new Error('Este acesso já foi entregue. Não dá para apagar daqui.');
  }

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) throw new Error(error.message);

  revalidatePath('/admin/corretores');
}
