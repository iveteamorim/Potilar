type Candidate = {
  status: string;
  is_paid: boolean | null;
  payment_status: string | null;
};

export function canBulkApprove(row: Candidate) {
  return row.status === 'pending' && (row.payment_status === 'confirmed'
    || (row.is_paid === false && row.payment_status === 'not_required'));
}

export function approvalGroups(rows: (Candidate & {
  id: string;
  transaction: string;
  listing_expires_at: string | null;
})[], now: Date) {
  const groups = new Map<string, { ids: string[]; transaction: string; confirmed: boolean; renew: boolean }>();
  for (const row of rows) {
    if (!canBulkApprove(row)) continue;
    const renew = !row.listing_expires_at || Date.parse(row.listing_expires_at) <= now.getTime();
    const confirmed = row.payment_status === 'confirmed';
    const key = JSON.stringify([row.transaction, confirmed, renew]);
    const group = groups.get(key) ?? { ids: [] as string[], transaction: row.transaction, confirmed, renew };
    group.ids.push(row.id);
    groups.set(key, group);
  }
  return groups.values();
}
