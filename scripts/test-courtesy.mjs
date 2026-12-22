import assert from 'node:assert/strict';
import { DAY, allocation, eligible, extension, firstExpiry, reminder } from '../lib/portfolioCourtesy.ts';
const now = Date.parse('2026-12-22T18:00:00Z');
const end = firstExpiry(now);
assert.equal(Date.parse(end), now + 90 * DAY);
for (const type of ['imobiliaria', 'corretor']) {
  assert.equal(eligible(true, type, 6, false), true);
  assert.equal(eligible(false, type, 113, false), false);
  assert.equal(eligible(true, type, 5, false), false);
  assert.equal(eligible(true, type, 113, true), false);
}
assert.equal(eligible(true, 'particular', 113, false), false);
for (const n of [15, 7, 3]) assert.deepEqual(reminder(end, now + (90 - n) * DAY), { days: n, notice: n });
assert.equal(reminder(end, now).notice, null);
assert.equal(reminder(end, now + 90 * DAY).notice, 0);
for (const d of ['2027-01-01', '2027-02-31', '2027-04-31', 'wrong'])
  assert.throws(() => extension(d, end, now));
const longer = extension('2027-04-30', end, now);
assert.equal(longer, '2027-05-01T02:59:59.000Z');
assert.throws(() => extension('2027-04-30', longer, now));
const grant = { created: 'one', end, preferred: ['112'] };
const homes = Array.from({ length: 113 }, (_, id) => ({
  id: String(id),
  status: 'approved',
  created_at: 'one',
  payment_status: 'not_required',
  is_paid: false,
  listing_expires_at: end,
}));
const members = new Set(homes.map((r) => r.id));
const run = (rows, limit) => allocation(rows, grant, limit, now, members);
for (const limit of [5, 10, 20, 40, 80]) {
  const state = run(homes, limit);
  assert.equal(state.keep.length, limit);
  assert.equal(state.excess.length, 113 - limit);
  assert.equal(state.keep[0].id, '112');
}
const other = [
  { ...homes[0], id: 'outside' },
  { ...homes[1], id: 'paid', payment_status: 'confirmed', is_paid: true },
  { ...homes[2], id: 'paused', status: 'paused' },
];
const mixed = run([...homes, ...other], 5);
assert.equal(mixed.keep.length, 3);
assert.equal(mixed.eligible.length, 113);
assert.ok(mixed.excess.every((r) => members.has(r.id)));
assert.equal(
  run(
    homes.map((r) => ({ ...r, is_paid: true })),
    5,
  ).eligible.length,
  0,
);
assert.equal(
  run(
    homes.map((r) => ({ ...r, created_at: 'other' })),
    5,
  ).eligible.length,
  0,
);
console.log('Courtesy eligibility, dates, extensions, reminders, preservation and limits passed');

const pending = run(
  homes.map((r) => ({ ...r, status: 'pending' })),
  5,
);
assert.equal(pending.published.length, 0);
assert.equal(pending.excess.length, 0);
