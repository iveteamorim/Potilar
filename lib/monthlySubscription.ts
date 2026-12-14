// Rio Grande do Norte uses UTC-3. Clamp the billing day in shorter months.
export function paidUntil(approved: string) {
  const offset = 3 * 3600000;
  const local = new Date(Date.parse(approved) - offset);
  const day = local.getUTCDate();
  local.setUTCMonth(local.getUTCMonth() + 2, 0);
  local.setUTCDate(Math.min(day, local.getUTCDate()));
  return new Date(local.getTime() + offset).toISOString();
}

export async function stopRenewal(id: string, reference: string, token: string, request = fetch) {
  if (!token || !/^[\w-]+$/.test(id)) return false;
  const url = 'https://api.mercadopago.com/preapproval/' + id;
  async function read(method: 'GET' | 'PUT') {
    const response = await request(url, {
      method, cache: 'no-store', signal: AbortSignal.timeout(8000),
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: method === 'PUT' ? JSON.stringify({status:'cancelled'}) : undefined
    });
    if (!response.ok) return null;
    const result = await response.json();
    return result.id === id && result.external_reference === reference ? result.status : null;
  }
  const status = await read('GET');
  if (!status || status === 'cancelled') return status === 'cancelled';
  return await read('PUT').catch(() => null) === 'cancelled' || await read('GET') === 'cancelled';
}

export function cancellationFields(row: {metadata: Record<string,unknown>, current_period_ends_at?: string, subscription_started_at?: string, status:string}, now:string) {
  const end = row.current_period_ends_at || (row.status === 'active' && row.subscription_started_at ? paidUntil(row.subscription_started_at) : now);
  const expire = Boolean(row.current_period_ends_at || row.status === 'active' || row.status === 'past_due');
  return {
    status:'cancelled', subscription_status:'cancelled', cancelled_at:now, updated_at:now,
    current_period_ends_at:end, metadata:{...row.metadata, expire_paid_access:expire}
  };
}
