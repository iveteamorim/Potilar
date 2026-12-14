import assert from 'node:assert/strict';
import {stopRenewal, paidUntil, cancellationFields} from '../lib/monthlySubscription.ts';

assert.equal(paidUntil('2027-02-01T01:00:00Z'),'2027-03-01T01:00:00.000Z');
assert.equal(paidUntil('2028-01-31T12:00:00Z'),'2028-02-29T12:00:00.000Z');
const end = '2027-03-12T12:00:00Z';
const now = '2027-02-22T12:00:00Z';
const saved = cancellationFields({status:'active',current_period_ends_at:end,metadata:{key:1}},now);
assert.equal(saved.current_period_ends_at,end);
assert.equal(saved.metadata.expire_paid_access,true);
assert.equal(saved.metadata.key,1);
assert.equal(saved.status,'cancelled');
assert.equal(cancellationFields({status:'pending',metadata:{}},now).metadata.expire_paid_access,false);
async function simulate(results, expected, reference='owner') {
  const calls = [];
  const result = await stopRenewal('abc','owner','simulated',async (url,options)=>{
    calls.push(options.method);
    if (options.method==='PUT') assert.equal(JSON.parse(options.body).status,'cancelled');
    const status = results.shift();
    return Response.json({id:'abc',external_reference:reference,status},{status:status?200:502});
  });
  assert.deepEqual(calls,expected);
  return result;
}
assert.equal(await simulate(['authorized','cancelled'],['GET','PUT']),true);
assert.equal(await simulate(['cancelled'],['GET']),true);
assert.equal(await simulate(['authorized'],['GET'],'other'),false);
assert.equal(await simulate(['authorized',null,'authorized'],['GET','PUT','GET']),false);
assert.equal(await simulate(['authorized',null,'cancelled'],['GET','PUT','GET']),true);
console.log('Subscription checks passed');
