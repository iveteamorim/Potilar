import assert from 'node:assert/strict';
import { approvalGroups, canBulkApprove } from '../lib/bulkApproval.ts';

const row = { id: 'a', status: 'pending', is_paid: false, payment_status: 'not_required',
  transaction: 'Compra', listing_expires_at: null };
for (const status of ['draft', 'approved', 'paused', 'rejected', 'needs_renewal']) {
  assert.equal(canBulkApprove({ ...row, status }), false);
}
assert.equal(canBulkApprove({ ...row, is_paid: true }), false);
assert.equal(canBulkApprove({ ...row, payment_status: 'pix_pending' }), false);
const groups = [...approvalGroups([
  row, { ...row, id: 'b' },
  { ...row, id: 'c', is_paid: true, payment_status: 'confirmed', transaction: 'Temporada' },
  { ...row, id: 'd', listing_expires_at: '2027-01-01' },
  { ...row, id: 'e', is_paid: true, payment_status: 'pix_pending' },
  { ...row, id: 'f', status: 'paused' }
], new Date('2026-12-13'))];
assert.deepEqual(groups, [
  { ids: ['a','b'], transaction: 'Compra', confirmed: false, renew: true },
  { ids: ['c'], transaction: 'Temporada', confirmed: true, renew: true },
  { ids: ['d'], transaction: 'Compra', confirmed: false, renew: false }
]);
console.log('Bulk approval checks passed');
