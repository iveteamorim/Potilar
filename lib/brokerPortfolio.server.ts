import { createHash, randomBytes } from 'node:crypto';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export { BASE_URL as brokerOrigin } from '@/lib/config';
export const brokerVerifiedCookie = 'potilar-broker-verified';

export function brokerClaimHash(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

export function newBrokerToken() {
  return randomBytes(32).toString('base64url');
}

export function validBrokerToken(value: string) {
  return /^[a-zA-Z0-9_-]{43}$/.test(value);
}

export async function requireBrokerAdmin() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/admin/vitrines');
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single();
  if (profile?.role !== 'admin') redirect('/');
}
