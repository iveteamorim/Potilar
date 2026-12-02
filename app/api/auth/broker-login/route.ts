import { NextResponse } from 'next/server';
import { ADMIN_BROKER_LOGIN_DOMAIN, isAdminCreatedBroker } from '@/lib/adminCreatedBroker';
import { BASE_URL } from '@/lib/config';
import { createClient } from '@/lib/supabase/server';

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (origin !== BASE_URL && origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'invalid_origin' }, { status: 403 });
  }

  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || !('email' in body) || !('password' in body)) {
    return NextResponse.json({ error: 'invalid_credentials' }, { status: 400 });
  }
  const { email, password } = body;
  if (typeof email !== 'string' || typeof password !== 'string'
    || !email.endsWith('@' + ADMIN_BROKER_LOGIN_DOMAIN)
    || email.length > 254 || !password || password.length > 72) {
    return NextResponse.json({ error: 'invalid_credentials' }, { status: 400 });
  }

  const supabase = createClient();
  const result = await supabase.auth.signInWithPassword({ email, password });
  if (result.error) {
    const throttled = result.error.status === 429;
    return NextResponse.json({ error: throttled ? 'rate_limit' : 'invalid_credentials' }, { status: throttled ? 429 : 401 });
  }
  if (!result.data.user.email_confirmed_at || !isAdminCreatedBroker(result.data.user)) {
    await supabase.auth.signOut({ scope: 'local' });
    return NextResponse.json({ error: 'invalid_credentials' }, { status: 401 });
  }

  return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
}
