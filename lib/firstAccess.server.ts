import { isAdminCreatedBroker } from '@/lib/adminCreatedBroker';
import { brokerClaimHash, validBrokerToken } from '@/lib/brokerPortfolio.server';
import { createAdminClient } from '@/lib/supabase/admin';

export const invitationKey = (id: string) => brokerClaimHash('broker-first-access-owner:' + id);
export const invitationProof = (token: string) => brokerClaimHash('broker-first-access:' + token);

export async function invitedBroker(token: string) {
  if (!validBrokerToken(token)) return null;
  const admin = createAdminClient();
  const { data: attempt, error } = await admin.from('broker_claim_attempts')
    .select('state_hash,email,verifier').eq('claim_hash', invitationProof(token))
    .gt('expires_at', new Date().toISOString()).maybeSingle();
  if (error) throw Error('Invitation lookup failed');
  const id = attempt?.verifier?.firstAccessBrokerId;
  if (!attempt || typeof id !== 'string' || attempt.state_hash !== invitationKey(id)
    || attempt.verifier.firstAccessInProgress) return null;
  const { data: { user } } = await admin.auth.admin.getUserById(id);
  if (!user?.email_confirmed_at || user.email !== attempt.email || !isAdminCreatedBroker(user)) return null;
  const { data: profile } = await admin.from('profiles').select('role').eq('id', id).maybeSingle();
  return profile?.role === 'owner' ? user : null;
}
