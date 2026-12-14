import { createAdminClient } from '@/lib/supabase/admin';
import { cancellationFields } from './monthlySubscription';

export async function recordCancellation(userId:string, id:string) {
  const db = createAdminClient();
  const target = () => db.from('professional_plan_subscriptions');
  const {data:row,error} = await target().select('*').eq('user_id',userId)
    .eq('provider_subscription_id',id).maybeSingle();
  if (error || !row) return false;
  if (row.status === 'cancelled') return true;
  const saved = await target().update(cancellationFields(row,new Date().toISOString()))
    .eq('user_id',userId).eq('provider_subscription_id',id).eq('updated_at',row.updated_at).select('user_id').single();
  return !saved.error;
}
