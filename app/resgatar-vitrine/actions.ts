'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { brokerClaimHash, brokerOrigin, brokerVerifiedCookie, newBrokerToken, validBrokerToken } from '@/lib/brokerPortfolio.server';
import { activeBrokerInvite, brokerNeedsPassword, brokerOtpClient, completedBrokerSignupData, newBrokerSignupData } from '@/lib/brokerOtp.server';

export async function brokerInviteAvailable(token: string) {
  return validBrokerToken(token) && !!await activeBrokerInvite(brokerClaimHash(token));
}

export async function requestBrokerConfirmation(form: FormData) {
  const token = String(form.get('invite') ?? '');
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  if (!validBrokerToken(token) || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    redirect('/resgatar-vitrine?estado=invalido');
  }
  const claimHash = brokerClaimHash(token);
  if (!await activeBrokerInvite(claimHash)) redirect('/resgatar-vitrine?estado=invalido');

  const state = newBrokerToken();
  const storage: Record<string, string> = {};
  const auth = brokerOtpClient(storage).auth;
  const result = await auth.signInWithOtp({
    email,
    options: {
      data: newBrokerSignupData,
      emailRedirectTo: brokerOrigin + '/auth/callback?next=' + encodeURIComponent('/resgatar-vitrine/confirmar?estado=' + state)
    }
  });
  if (result.error) redirect('/resgatar-vitrine?estado=envio#' + token);

  const admin = createAdminClient();
  const { error } = await admin.from('broker_claim_attempts').insert({
    state_hash: brokerClaimHash(state), email, claim_hash: claimHash, verifier: storage,
    expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString()
  });
  if (error) redirect('/resgatar-vitrine?estado=envio#' + token);
  redirect('/resgatar-vitrine?estado=enviado');
}

export async function finishBrokerClaim(form: FormData) {
  const state = cookies().get(brokerVerifiedCookie)?.value ?? '';
  if (!validBrokerToken(state)) redirect('/resgatar-vitrine?estado=invalido');
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const admin = createAdminClient();
  const { data: attempt } = await admin.from('broker_claim_attempts').select('email,claim_hash')
    .eq('state_hash', brokerClaimHash(state)).gt('expires_at', new Date().toISOString()).maybeSingle();
  const invite = attempt ? await activeBrokerInvite(attempt.claim_hash) : null;
  if (!user?.email_confirmed_at || !attempt || user.email?.toLowerCase() !== attempt.email || !invite) redirect('/resgatar-vitrine?estado=invalido');

  const needsPassword = await brokerNeedsPassword(user);
  if (needsPassword === null) redirect('/resgatar-vitrine?estado=erro');
  if (needsPassword) {
    const password = String(form.get('password') ?? '');
    const passwordConfirmation = String(form.get('passwordConfirmation') ?? '');
    if (password !== passwordConfirmation) redirect('/resgatar-vitrine?estado=senhas-diferentes');
    if (password.length < 8 || password.length > 72) redirect('/resgatar-vitrine?estado=senha');
    const { error } = await supabase.auth.updateUser({ password, data: completedBrokerSignupData });
    if (error) redirect('/resgatar-vitrine?estado=senha');
  }
  const { error } = await admin.rpc(invite.kind === 'account' ? 'claim_broker_account_handoff' : 'claim_broker_portfolio', {
    p_hash: attempt.claim_hash, p_user: user.id, p_email: attempt.email
  });
  if (error) redirect('/resgatar-vitrine?estado=erro');
  await admin.from('broker_claim_attempts').delete().eq('claim_hash', attempt.claim_hash);
  cookies().set(brokerVerifiedCookie, '', { path: '/resgatar-vitrine', maxAge: 0 });
  redirect('/mi-cuenta?secao=anuncios');
}
