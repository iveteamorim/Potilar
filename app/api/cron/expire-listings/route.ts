import {processCourtesies} from '@/lib/portfolioCourtesy.server';
export const maxDuration=300;
import { applyProfessionalPlanLoss } from '@/lib/listingCapacity.server';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { CLEARED_HIGHLIGHT_FIELDS } from '@/lib/listingLifecycle';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const supabase = createAdminClient();
    const nowIso = new Date().toISOString();
    const refreshBeforeIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

    const courtesyFailures=await processCourtesies().catch(()=>-1);
    const { data: expiredListings, error: expiredListingsError } = await supabase
      .from('listings')
      .update({ status: 'needs_renewal', updated_at: nowIso })
      .eq('status', 'approved')
      .not('listing_expires_at', 'is', null)
      .lt('listing_expires_at', nowIso)
      .select('id');

    if (expiredListingsError) {
      throw expiredListingsError;
    }

    const { data: expiredHighlights, error: expiredHighlightsError } = await supabase
      .from('listings')
      .update(CLEARED_HIGHLIGHT_FIELDS)
      .eq('featured_payment_status', 'confirmed')
      .not('featured_expires_at', 'is', null)
      .lt('featured_expires_at', nowIso)
      .select('id');

    if (expiredHighlightsError) {
      throw expiredHighlightsError;
    }

    const { data: refreshedListings, error: refreshedListingsError } = await supabase
      .from('listings')
      .update({ updated_at: nowIso })
      .eq('status', 'approved')
      .or(`listing_expires_at.is.null,listing_expires_at.gt.${nowIso}`)
      .or(`updated_at.is.null,updated_at.lt.${refreshBeforeIso}`)
      .select('id');

    if (refreshedListingsError) {
      throw refreshedListingsError;
    }

    const subscriptions = () => supabase.from('professional_plan_subscriptions');
    const {data:due,error} = await subscriptions().select('user_id,plan_id,metadata,updated_at')
      .eq('status','cancelled').eq('metadata->>expire_paid_access','true').lte('current_period_ends_at',nowIso);
    if (error) throw error;
    let failures = 0;
    for (const row of due || []) {
      try {
        const profile = await supabase.from('profiles').select('professional_plan').eq('id',row.user_id).single();
        if (profile.error) throw profile.error;
        if (profile.data.professional_plan === row.plan_id) await applyProfessionalPlanLoss(row.user_id);
        const saved = await subscriptions().update({metadata:{...row.metadata,expire_paid_access:false},updated_at:nowIso})
          .eq('user_id',row.user_id).eq('updated_at',row.updated_at).eq('status','cancelled').select('user_id').single();
        if (saved.error) throw saved.error;
      } catch {
        failures++;
      }
    }
    if (failures) throw new Error('Pending subscription expirations: '+failures);
    return NextResponse.json({
      ok: courtesyFailures===0,
      courtesyFailures,
      pausedListings: expiredListings?.length ?? 0,
      clearedHighlights: expiredHighlights?.length ?? 0,
      refreshedListings: refreshedListings?.length ?? 0,
      ranAt: nowIso
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to expire listings';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
