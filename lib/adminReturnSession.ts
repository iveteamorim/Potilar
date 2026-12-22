import { createAdminClient } from './supabase/admin';
import { createHmac, timingSafeEqual } from 'crypto';
import { cookies } from 'next/headers';

const COOKIE = 'potilar_admin_return';
const MAX_AGE_SECONDS = 60 * 60 * 6;

type SavedAdminSession = {
  refreshToken: string;
  name: string;
  adminId?: string;
  brokerId?: string;
  expiresAt?: number;
};

function secret() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is required.');
  return key;
}

function sign(payload: string) {
  return createHmac('sha256', secret()).update(payload).digest('base64url');
}

function safeEqual(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function readAdminReturnSession(): SavedAdminSession | null {
  try {
    const raw = cookies().get(COOKIE)?.value;
    if (!raw) return null;

    const separator = raw.lastIndexOf('.');
    if (separator <= 0) return null;

    const payload = raw.slice(0, separator);
    const signature = raw.slice(separator + 1);
    if (!safeEqual(sign(payload), signature)) return null;

    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Partial<SavedAdminSession>;
    if (!parsed.refreshToken || !parsed.name) return null;
    return { refreshToken: parsed.refreshToken, name: parsed.name, adminId: parsed.adminId, brokerId: parsed.brokerId, expiresAt: parsed.expiresAt };
  } catch {
    return null;
  }
}

export function writeAdminReturnSession(session: Required<Omit<SavedAdminSession, 'expiresAt'>>) {
  const payload = Buffer.from(JSON.stringify({ ...session, expiresAt: Date.now() + MAX_AGE_SECONDS * 1000 }), 'utf8').toString('base64url');
  cookies().set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE_SECONDS
  });
}

export function clearAdminReturnSession() {
  cookies().set(COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0
  });
}

export async function hasAdminImportAccess(ownerId: string): Promise<boolean> {
  const saved = readAdminReturnSession();
  if (!saved?.adminId || saved.brokerId !== ownerId || !saved.expiresAt || saved.expiresAt <= Date.now()) return false;
  const { data, error } = await createAdminClient().from('profiles')
    .select('role').eq('id', saved.adminId).maybeSingle();
  return !error && data?.role === 'admin';
}
