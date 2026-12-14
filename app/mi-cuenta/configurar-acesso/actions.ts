'use server';

import { invitationKey, invitationProof, invitedBroker } from '@/lib/firstAccess.server';
import { timingSafeEqual } from 'node:crypto';
import { redirect } from 'next/navigation';
import { ADMIN_BROKER_LOGIN_DOMAIN, isAdminCreatedBroker } from '@/lib/adminCreatedBroker';
import { readAdminReturnSession } from '@/lib/adminReturnSession';
import { openBrokerPassword, sealBrokerPassword, sendBrokerActivation } from '@/lib/brokerActivation.server';
import { brokerClaimHash, newBrokerToken, validBrokerToken } from '@/lib/brokerPortfolio.server';
import { BASE_URL } from '@/lib/config';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

const setup = '/mi-cuenta/configurar-acesso';
const confirmationPath = setup + '/confirmar';
const attemptTable = 'broker_claim_attempts';

function activationKey(id: string) {
  return brokerClaimHash('broker-activation:' + id);
}

export type BrokerSetupState = {
  status: 'idle' | 'invalid' | 'session' | 'storage' | 'busy' | 'delivery' | 'sent';
  email?: string;
};

export async function configureBrokerAccess(
  _previous: BrokerSetupState,
  formData: FormData
): Promise<BrokerSetupState> {
  const invitation = String(formData.get('invitation') ?? '');
  const user = invitation ? await invitedBroker(invitation).catch(() => null)
    : (await createClient().auth.getUser()).data.user;
  if (!user?.email_confirmed_at || !isAdminCreatedBroker(user) || readAdminReturnSession()) return { status: 'session' };

  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const password = String(formData.get('password') ?? '');
  const confirmation = String(formData.get('confirmation') ?? '');
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    || email.endsWith('@' + ADMIN_BROKER_LOGIN_DOMAIN)
    || password.length < 8 || Buffer.byteLength(password) > 72 || password !== confirmation) {
    return { status: 'invalid', email };
  }

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (profile?.role !== 'owner') return { status: 'session' };

  const token = newBrokerToken();
  const proof = brokerClaimHash(token);
  const key = activationKey(user.id);
  const now = new Date();
  const attempts = admin.from(attemptTable);
  const existing = await attempts.select('claim_hash,expires_at').eq('state_hash', key).maybeSingle();
  if (existing.error) {
    console.warn('broker_activation_storage', 'read', existing.error.code);
    return { status: 'storage', email };
  }

  const attempt = {
    state_hash: key,
    claim_hash: proof,
    email,
    verifier: { brokerId: user.id, invitationProof: invitation ? invitationProof(invitation) : null, brokerActivation: sealBrokerPassword(password, key + proof + email) },
    expires_at: new Date(now.getTime() + 20 * 60_000).toISOString()
  };
  if (existing.data) {
    const current = attempts.update(attempt).eq('state_hash', key).eq('claim_hash', existing.data.claim_hash);
    if (new Date(existing.data.expires_at) > now) current.is('verifier->>activationInProgress', null);
    const replaced = await current.select('state_hash').maybeSingle();
    if (replaced.error) {
      console.warn('broker_activation_storage', 'replace', replaced.error.code);
      return { status: 'storage', email };
    }
    if (!replaced.data) return { status: 'busy', email };
  } else {
    const inserted = await attempts.insert(attempt);
    if (inserted.error?.code === '23505') return { status: 'busy', email };
    if (inserted.error) {
      console.warn('broker_activation_storage', 'insert', inserted.error.code);
      return { status: 'storage', email };
    }
  }

  const url = new URL(confirmationPath, BASE_URL);
  url.searchParams.set('token', token);
  if (!await sendBrokerActivation(email, url.toString())) {
    console.warn('broker_activation_delivery_failed');
    await admin.from(attemptTable).delete().eq('state_hash', key).eq('claim_hash', proof);
    return { status: 'delivery', email };
  }
  return { status: 'sent', email };
}

export async function confirmBrokerAccess(formData: FormData) {
  const token = String(formData.get('token') ?? '');
  const entered = Buffer.from(String(formData.get('password') ?? ''));
  const invalid = confirmationPath + '?estado=invalido';
  if (!validBrokerToken(token) || entered.length > 72) redirect(invalid);
  if (readAdminReturnSession()) redirect(confirmationPath + '?estado=admin');

  const admin = createAdminClient();
  const proof = brokerClaimHash(token);
  const { data: pending } = await admin.from(attemptTable).select('state_hash,email,verifier')
    .eq('claim_hash', proof).gt('expires_at', new Date().toISOString()).maybeSingle();
  const brokerId = pending?.verifier?.brokerId;
  if (!pending || typeof brokerId !== 'string' || activationKey(brokerId) !== pending.state_hash
    || typeof pending.verifier.brokerActivation !== 'string') redirect(invalid);

  let password: string;
  try {
    password = openBrokerPassword(pending.verifier.brokerActivation, pending.state_hash + proof + pending.email);
  } catch {
    redirect(invalid);
  }
  const expected = Buffer.from(password);
  if (entered.length !== expected.length || !timingSafeEqual(entered, expected)) {
    redirect(confirmationPath + '?estado=senha&token=' + token);
  }

  const { data: account } = await admin.auth.admin.getUserById(brokerId);
  const user = account?.user;
  if (!user?.email_confirmed_at || !isAdminCreatedBroker(user)) redirect(invalid);
  const { data: profile } = await admin.from('profiles').select('role').eq('id', brokerId).maybeSingle();
  if (profile?.role !== 'owner') redirect(invalid);

  const { data: locked } = await admin.from(attemptTable)
    .update({ verifier: { ...pending.verifier, activationInProgress: true } })
    .eq('state_hash', pending.state_hash).eq('claim_hash', proof).gt('expires_at', new Date().toISOString())
    .is('verifier->>activationInProgress', null)
    .select('state_hash').maybeSingle();
  if (!locked) redirect(invalid);

  // A replacement invitation must also invalidate pending confirmations from the old one.
  const originalProof = pending.verifier.invitationProof;
  if (originalProof) {
    const { data: current, error } = await admin.from(attemptTable).select('state_hash')
      .eq('state_hash', invitationKey(brokerId)).eq('claim_hash', originalProof)
      .eq('email', user.email).gt('expires_at', new Date().toISOString()).maybeSingle();
    if (!current) {
      await admin.from(attemptTable).update({ verifier: pending.verifier })
        .eq('state_hash', pending.state_hash).eq('claim_hash', proof);
      redirect(error ? confirmationPath + '?estado=reintentar&token=' + token : invalid);
    }
  }

  const changed = await admin.auth.admin.updateUserById(brokerId, {
    email: pending.email,
    email_confirm: true,
    password,
    app_metadata: { ...user.app_metadata, potilar_prepared_broker: true, potilar_access_activated_at: new Date().toISOString() }
  });
  if (changed.error) {
    await admin.from(attemptTable).update({ verifier: pending.verifier })
      .eq('state_hash', pending.state_hash).eq('claim_hash', proof)
      .eq('verifier->>activationInProgress', 'true');
    redirect(confirmationPath + '?estado=reintentar&token=' + token);
  }

  await admin.from(attemptTable).delete()
    .eq('state_hash', pending.state_hash).eq('claim_hash', proof);

  // The confirmed email also prevents reuse if cleanup fails.
  await admin.from(attemptTable).delete().eq('state_hash', invitationKey(brokerId));
  const synced = await admin.from('profiles').update({ email: pending.email })
    .eq('id', brokerId).eq('role', 'owner').select('id').maybeSingle();
  const signedIn = await createClient().auth.signInWithPassword({ email: pending.email, password });
  if (signedIn.error) redirect('/login');
  redirect('/mi-cuenta?acesso=' + (synced.error || !synced.data ? 'erro' : 'confirmado'));
}
