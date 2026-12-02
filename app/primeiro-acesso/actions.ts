'use server';

import { cookies } from 'next/headers';

import { redirect } from 'next/navigation';
import { isAdminCreatedBroker } from '@/lib/adminCreatedBroker';
import { readAdminReturnSession } from '@/lib/adminReturnSession';
import { brokerClaimHash, validBrokerToken } from '@/lib/brokerPortfolio.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

const invalid = '/primeiro-acesso?estado=invalido';

export async function redeemBrokerFirstAccess(formData: FormData) {
  const token = String(formData.get('token') ?? '');
  if (!validBrokerToken(token)) redirect(invalid);
  if (readAdminReturnSession()) redirect('/primeiro-acesso?estado=admin');
  const retry = '/primeiro-acesso?estado=tente-novamente';

  const admin = createAdminClient();
  const proof = brokerClaimHash('broker-first-access:' + token);
  const attempts = admin.from('broker_claim_attempts');
  const { data: attempt, error: lookupError } = await attempts
    .select('state_hash,email,verifier').eq('claim_hash', proof)
    .gt('expires_at', new Date().toISOString()).maybeSingle();
  if (lookupError) {
    console.warn('broker_first_access_lookup', lookupError.code);
    redirect(retry);
  }
  const brokerId = attempt?.verifier?.firstAccessBrokerId;
  if (!attempt || typeof brokerId !== 'string'
    || attempt.state_hash !== brokerClaimHash('broker-first-access-owner:' + brokerId)) redirect(invalid);

  const { data: account } = await admin.auth.admin.getUserById(brokerId);
  const user = account?.user;
  if (!user?.email || user.email !== attempt.email || !user.email_confirmed_at || !isAdminCreatedBroker(user)) redirect(invalid);

  const { data: profile } = await admin.from('profiles').select('role').eq('id', brokerId).maybeSingle();
  if (profile?.role !== 'owner') redirect(invalid);

  const reservation = await attempts
    .update({ verifier: { ...attempt.verifier, firstAccessInProgress: true } })
    .eq('state_hash', attempt.state_hash).eq('claim_hash', proof)
    .gt('expires_at', new Date().toISOString()).is('verifier->>firstAccessInProgress', null)
    .select('state_hash').maybeSingle();
  if (reservation.error) console.warn('broker_first_access_reservation', reservation.error.code);
  if (!reservation.data) redirect(retry);

  const release = async () => {
    await attempts.update({ verifier: attempt.verifier })
      .eq('state_hash', attempt.state_hash).eq('claim_hash', proof);
  };

  const link = await admin.auth.admin.generateLink({ type: 'magiclink', email: user.email });
  const tokenHash = link.data?.properties?.hashed_token;
  if (link.error || !tokenHash || link.data?.user?.id !== brokerId) {
    console.warn('broker_first_access_generate', link.error?.code);
    await release();
    redirect(retry);
  }

  const supabase = createClient();
  const result = await supabase.auth.verifyOtp({ type: 'magiclink', token_hash: tokenHash });
  if (result.error || result.data.user?.id !== brokerId) {
    console.warn('broker_first_access_verify', result.error?.code);
    await release();
    redirect(retry);
  }
  const consumed = await attempts.delete().eq('state_hash', attempt.state_hash).eq('claim_hash', proof);
  if (consumed.error) console.warn('broker_first_access_cleanup', consumed.error.code);
  cookies().set('potilar-primeiro-acesso', '', { path: '/primeiro-acesso', maxAge: 0 });
  redirect('/mi-cuenta/configurar-acesso');
}
