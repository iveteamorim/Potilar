import {PGlite} from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const db=new PGlite();
const sql=readFileSync('supabase/apply_listing_payment.sql','utf8');
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
create table listings(id uuid primary key,owner_id uuid,featured_plan text,featured_payment_status text,featured_starts_at timestamptz,featured_expires_at timestamptz,updated_at timestamptz,payment_status text,payment_confirmed_at timestamptz,payment_proof_sent_at timestamptz,publication_kind text,listing_expires_at timestamptz,status text);
grant select,update on listings to service_role;
insert into listings(id,owner_id,listing_expires_at,status) values('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','2090-01-01','approved');`);
await db.exec(sql);await db.exec(sql);
const apply=async(id,days=30,owner=2)=>(await db.query("select apply_listing_payment($1,'00000000-0000-0000-0000-000000000001',$2,'listing_renewal',$3,false,null) as ok",[id,'00000000-0000-0000-0000-00000000000'+owner,days])).rows[0].ok;
await db.exec('set role authenticated');await assert.rejects(apply('1'),/permission denied/);
await db.exec('set role service_role');
assert.equal(await apply('1'),true);
assert.equal(await apply('1'),false);
await assert.rejects(apply('1',60),/mismatch/);
await assert.rejects(apply('2',30,3),/no rows/);
assert.equal(await apply('2'),true);
assert.equal(await apply('1'),false);
assert.equal((await db.query("select listing_expires_at::date - date '2090-01-01' as days from listings")).rows[0].days,60);
console.log('PASS: role restrictions, replay, mismatch, rollback and two separate renewals');

import ts from 'typescript';
import * as plans from '../lib/plans.ts';
import * as coupons from '../lib/listingCoupons.ts';
import * as ai from '../lib/aiCredits.ts';
const item=(await db.query('select * from listings')).rows[0];
let payment;
let credits=0;
const client={
  from(table){
    return {select(){return this},eq(){return this},neq(){return this},in(){return {count:0}},
      maybeSingle(){return {data:item}},upsert(){assert.equal(table,'coupon_redemptions');return {}}
    };
  },
  async rpc(name,p){
    if(name==='grant_ai_credits'){credits++;return {data:10}}
    assert.equal(name,'apply_listing_payment');
    await db.query('select apply_listing_payment($1,$2,$3,$4,$5,$6,$7)',
      [p.p_payment_id,p.p_listing_id,p.p_owner_id,p.p_product,p.p_days,p.p_review,p.p_highlight]);
    return {};
  }
};
const deps={NextResponse:Response,...plans,...coupons,...ai,createAdminClient:()=>client};
const handler={};
const {outputText}=ts.transpileModule(readFileSync('app/api/webhooks/mercadopago/route.ts','utf8'),
  {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
new Function('exports','require','fetch','process',outputText)(handler,()=>deps,
  async()=>Response.json(payment),{env:{MERCADO_PAGO_ACCESS_TOKEN:'simulation'}});
async function notify(id,product,price,metadata={},currency='BRL',status=200){
  payment={id,status:'approved',currency_id:currency,transaction_amount:price,metadata,
    external_reference:[product,item.owner_id,product==='ai_credits'?'starter':item.id].join(':')};
  const res=await handler.POST(new Request('https://example.invalid/?id='+id,{method:'POST'}));
  assert.equal(res.status,status,product+' '+await res.text());
}
const renew='listing_renewal';
await notify(3,renew,19.9,{renewal_days:30},'USD',422);
await notify(3,renew,19.9,{renewal_days:60},'BRL',422);
await notify(3,renew,24.9,{renewal_days:90},'BRL',422);
await notify(3,renew,24.9,{renewal_days:60});
await notify(3,renew,24.9,{renewal_days:60});
assert.equal((await db.query("select listing_expires_at::date - date '2090-01-01' as days from listings")).rows[0].days,120);
item.featured_plan='7_days';
await db.exec("update listings set featured_plan='7_days'");
await notify(4,'listing_highlight',1,{},'BRL',422);
await notify(4,'listing_highlight',9.9);
await notify(5,'ai_credits',1,{},'BRL',422);
await notify(5,'ai_credits',9.9);
assert.equal(credits,1);
await notify(6,'listing_publication',9.9,{},'BRL',422);
await notify(6,'listing_publication',9.9,{coupon_code:'POTILAR2'});
item.transaction='Temporada';
await notify(7,'seasonal_listing',19.9,{},'BRL',422);
await notify(7,'seasonal_listing',29.9);
assert.equal((await db.query('select count(*)::int as n from listing_payment_receipts')).rows[0].n,6);
console.log('PASS: webhook replay, prices, currency, duration, coupon, highlight, seasonal and AI');
await db.close();
const checkout = {};
let preferences = [];
const session = {...client, auth:{getUser:()=>({data:{user:{id:item.owner_id}}})}};
const checkoutSource=readFileSync('app/api/listing-payments/checkout/route.ts','utf8');
const compiled=ts.transpileModule(checkoutSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
new Function('exports','require','fetch','process',compiled.outputText)(checkout,()=>({
  ...deps,createClient:()=>session,normalizeAccountType:v=>v,
  getAvulsoOffer:()=>({amount:plans.PLANS.listing.avulsoPrice,durationDays:plans.PLANS.listing.avulsoDurationDays}),
}),async(url,options)=>{
  preferences.push(JSON.parse(options.body));
  return Response.json({id:'simulated'});
},{env:{MERCADO_PAGO_ACCESS_TOKEN:'simulation'}});
async function start(kind,expected){
  const before=preferences.length;
  const response=await checkout.POST(new Request('https://example.invalid',{method:'POST',
    body:JSON.stringify({kind,listingId:item.id})}));
  assert.equal(response.status,expected?200:400);
  assert.equal(preferences.length,before+(expected?1:0));
  if(expected)assert.equal(preferences.at(-1).items[0].unit_price,expected);
}
Object.assign(item,{payment_status:'pix_pending',payment_amount:1,featured_payment_status:'pix_pending',featured_payment_amount:1});
await start('seasonal',null);
await start('highlight',null);
item.payment_amount=29.9;
item.featured_payment_amount=9.9;
await start('listing',null);
await start('highlight',9.9);
await start('seasonal',29.9);
await start('renewal30',19.9);
await start('renewal60',24.9);
item.transaction='Venda';
await start('listing',29.9);
console.log('PASS: checkout prices and rejected mismatches');
