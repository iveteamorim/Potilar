export const DAY = 86400000;
export type Courtesy = {
  created: string;
  members?: string;
  end: string | null;
  previous?: string;
  closed?: boolean;
  preferred: string[];
  manual?: boolean;
};
export type Home = {
  id: string;
  status: string;
  created_at: string;
  payment_status: string;
  is_paid: boolean;
  listing_expires_at: string | null;
  featured_expires_at?: string | null;
  featured_payment_status?: string;
  title: string;
};
export function eligible(admin: boolean, account: string, count: number, prior: boolean) {
  return admin && ['imobiliaria', 'corretor'].includes(account) && count > 5 && !prior;
}
export function extension(date: string, current: string, now = Date.now()) {
  const end = Date.parse(date + 'T23:59:59-03:00');
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(end) ||
    new Date(end - 3 * 3600000).toISOString().slice(0, 10) !== date ||
    end <= Math.max(now, Date.parse(current))
  )
    throw Error('Data inválida');
  return new Date(end).toISOString();
}
export function firstExpiry(now: number) {
  return new Date(now + 90 * DAY).toISOString();
}
export function reminder(end: string, now = Date.now()) {
  const days = Math.ceil((Date.parse(end) - now) / DAY);
  return { days, notice: days <= 0 ? 0 : days <= 3 ? 3 : days <= 7 ? 7 : days <= 15 ? 15 : null };
}
export function allocation(
  rows: Home[],
  grant: Courtesy,
  limit: number,
  now = Date.now(),
  members?: Set<string>,
) {
  const active = rows.filter((r) => ['approved', 'pending'].includes(r.status));
  const eligible = active.filter(
    (r) =>
      r.status === 'approved' &&
      r.created_at === grant.created &&
      (!members || members.has(r.id)) &&
      r.payment_status === 'not_required' &&
      r.is_paid === false,
  );
  const available = Math.max(0, limit - (active.length - eligible.length));
  const rank = (r: Home) =>
    grant.preferred.includes(r.id)
      ? 0
      : r.featured_payment_status === 'confirmed' && Date.parse(r.featured_expires_at || '') > now
        ? 1
        : 2;
  const published = eligible
    .filter((r) => r.status === 'approved')
    .sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));
  const keep = published.slice(0, available);
  return { eligible, published, available, keep, excess: eligible.filter((r) => !keep.includes(r)) };
}
