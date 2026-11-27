import { createClient } from '@supabase/supabase-js';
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
