import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { brokerClaimHash, brokerOrigin, brokerVerifiedCookie, validBrokerToken } from '@/lib/brokerPortfolio.server';
import { activeBrokerInvite, brokerOtpClient } from '@/lib/brokerOtp.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const state = request.nextUrl.searchParams.get('estado') ?? '';
  const code = request.nextUrl.searchParams.get('code');
  const tokenHash = request.nextUrl.searchParams.get('token_hash');
  const invalid = () => NextResponse.redirect(brokerOrigin + '/resgatar-vitrine?estado=invalido');
  if (!validBrokerToken(state) || (!code && !tokenHash)) return invalid();

  const { data: attempt } = await createAdminClient().from('broker_claim_attempts')
    .select('email,claim_hash,verifier').eq('state_hash', brokerClaimHash(state))
    .gt('expires_at', new Date().toISOString()).maybeSingle();
  if (!attempt || !await activeBrokerInvite(attempt.claim_hash)) return invalid();

  const auth = brokerOtpClient(attempt.verifier).auth;
  const { data, error } = code
    ? await auth.exchangeCodeForSession(code)
    : await auth.verifyOtp({ token_hash: tokenHash!, type: 'email' });
  if (error || !data.session || !data.user?.email_confirmed_at
    || data.user.email?.toLowerCase() !== attempt.email) return invalid();

  const { error: sessionError } = await createClient().auth.setSession({
    access_token: data.session.access_token, refresh_token: data.session.refresh_token
  });
  if (sessionError) return invalid();

  cookies().set(brokerVerifiedCookie, state, {
    httpOnly: true, secure: true, sameSite: 'lax', path: '/resgatar-vitrine', maxAge: 1800
  });
  return NextResponse.redirect(brokerOrigin + '/resgatar-vitrine');
}
