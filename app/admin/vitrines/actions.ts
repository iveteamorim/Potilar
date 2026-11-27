'use server';

import { createAdminClient } from '@/lib/supabase/admin';
import { brokerClaimHash, brokerOrigin, newBrokerToken, requireBrokerAdmin } from '@/lib/brokerPortfolio.server';
import { getPublicProfilePath } from '@/lib/publicProfile';
import { parseBrokerPortfolio } from '@/lib/brokerPortfolio';

export async function saveBrokerPortfolio(raw: string) {
  await requireBrokerAdmin();
  try {
    const batch = parseBrokerPortfolio(raw);
    const admin = createAdminClient();
    const { error } = await admin.rpc('prepare_broker_portfolio', {
      p_slug: batch.slug, p_name: batch.name, p_catalog: batch.catalog, p_rows: batch.rows, p_creci: batch.creci || null
    });
    if (error) return { error: error.message };
    if (batch.photoUrl) {
      const photoResult = await admin.from('broker_portfolios').update({ photo_url: batch.photoUrl })
        .eq('slug', batch.slug).is('owner_id', null);
      if (photoResult.error) return { error: photoResult.error.message };
    }
    return { slug: batch.slug, publicUrl: brokerOrigin + getPublicProfilePath(batch.slug) };
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Não foi possível guardar o lote.' };
  }
}

export async function issueBrokerInvite(slug: string) {
  await requireBrokerAdmin();
  const token = newBrokerToken();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await createAdminClient().from('broker_portfolios')
    .update({ claim_hash: brokerClaimHash(token), expires_at: expiresAt })
    .eq('slug', slug).is('owner_id', null).select('slug').maybeSingle();
  if (error || !data) return { error: 'Não foi possível emitir o convite para esta vitrine.' };
  return { privateUrl: brokerOrigin + '/resgatar-vitrine#' + token, expiresAt };
}
