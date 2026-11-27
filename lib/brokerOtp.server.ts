import { createClient, type User } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '@/lib/supabase/config';
import { createAdminClient } from '@/lib/supabase/admin';

export function brokerOtpClient(storage: Record<string, string>) {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      flowType: 'pkce', persistSession: true, autoRefreshToken: false, detectSessionInUrl: false,
      storage: {
        getItem: key => storage[key] ?? null,
        setItem: (key, value) => { storage[key] = value; },
        removeItem: key => { delete storage[key]; }
      }
    }
  });
}

export async function activeBrokerInvite(hash: string) {
  const { data } = await createAdminClient().from('broker_portfolios')
    .select('slug').eq('claim_hash', hash).is('owner_id', null)
    .gt('expires_at', new Date().toISOString()).maybeSingle();
  return data;
}

const pendingPasswordKey = 'potilar_broker_password_pending';

export const newBrokerSignupData = { [pendingPasswordKey]: true };
export const completedBrokerSignupData = { [pendingPasswordKey]: null };

export async function brokerNeedsPassword(user: User): Promise<boolean | null> {
  // Supabase can create a temporary password when OTP signs up a new user.
  if (user.user_metadata[pendingPasswordKey] === true) return true;
  const { data, error } = await createAdminClient().rpc('broker_claim_needs_password', { p_user: user.id });
  return !error && typeof data === 'boolean' ? data : null;
}
