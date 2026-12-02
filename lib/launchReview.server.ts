import { createAdminClient } from '@/lib/supabase/admin';

export const LAUNCH_REVIEW_LIMIT = 20;

export async function getLaunchReviewUsage(brokerId: string, existingListings: number) {
  try {
    const admin = createAdminClient();
    const { data: seat, error } = await admin.from('launch_broker_imports')
      .select('seat,trial_expires_at').eq('broker_id', brokerId).maybeSingle();
    if (error) return null;

    if (seat?.trial_expires_at && Date.parse(seat.trial_expires_at) <= Date.now()) return null;

    if (!seat) {
      const { count, error: countError } = await admin.from('launch_broker_imports')
        .select('seat', { count: 'exact', head: true });
      if (countError || count == null || count >= LAUNCH_REVIEW_LIMIT) return null;
    }

    return Math.min(LAUNCH_REVIEW_LIMIT, existingListings);
  } catch {
    return null;
  }
}

export async function getLaunchTrialDeadline(brokerId: string) {
  try {
    const { data } = await createAdminClient().from('launch_broker_imports')
      .select('trial_expires_at').eq('broker_id', brokerId).maybeSingle();
    return data?.trial_expires_at ? new Date(data.trial_expires_at) : null;
  } catch {
    return null;
  }
}
