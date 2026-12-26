import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import * as xml from '../lib/crmXml.ts';
import * as limits from '../lib/photoLimits.ts';

const owner = 'test-owner';
const url = 'https://example.com/feed.xml';
const writes = [];
const saved = [];
const db = {
  from: () => db, select: () => db, eq: () => db,
  single: () => ({data:{role:'user',account_type:'imobiliaria'}}),
  update(patch) { writes.push(patch); return db; },
  insert(rows) { writes.push(...rows); return db; },
};
const files = {
  list: () => ({data:[]}),
  upload(path) { saved.push(path); return {}; },
};
const existing = ['approved','approved','paused'].map((status,i)=>({
  id:xml.crmId(owner,url,String(i)), title:'Existing '+i, location:'Natal',
  transaction:'Compra', price:500000, images:[], status, publication_kind:'free',
}));
let slots = 5;
let body = '<Imoveis>' + Array.from({length:500},(_,i)=>
  '<Imovel><Codigo>'+i+'</Codigo><Titulo>Casa '+i+'</Titulo><Cidade>Natal</Cidade>'+
  '<ValorVenda>Sob consulta</ValorVenda>'+(i===1?'<Status>Vendido</Status>':'')+
  Array.from({length:15},(_,j)=>'<Foto>https://example.com/'+j+'.jpg</Foto>').join('')+
  '</Imovel>').join('')+'</Imoveis>';
const mock = {
  ...xml,...limits, cache:fn=>fn, createAdminClient:()=>db,
  publicContactEmail:()=>null, ownerPages:()=>existing, downloadXml:()=>body,
  getListingCapacitySnapshot:()=>({decision:{action:'allow_free'},importableSlots:slots}),
  listingPlace:()=>({}), slugify:s=>s, ready:()=>true, store:()=>files, locked:(_,fn)=>fn(),
};
const require = createRequire(import.meta.url);
const service = {};
const compiled = ts.transpileModule(readFileSync(new URL('../lib/crmSync.server.ts',import.meta.url),'utf8'), {
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
});
new Function('exports','require',compiled.outputText)(service, key=>key==='node:crypto'?require(key):mock);
const review = await service.reviewFeed(owner,url,false,false);
assert.deepEqual([review.total,review.added,review.skipped,review.updated,review.paused,review.needsReview],
  [500,5,492,1,1,1]);
assert.equal((await service.reviewFeed(owner,url,false,true)).added,497);
assert.equal(writes.length+saved.length,0);
const confirm = () => service.syncOwner(owner,'connect',url,false,review.digest);
slots=4;
await assert.rejects(confirm,/xml_changed/);
slots=5;
const original=body;
body=body.replace('Casa 49','Outro título');
await assert.rejects(confirm,/xml_changed/);
assert.equal(writes.length+saved.length,0);
body=original;
await confirm();
assert.equal(writes.length,7);
assert.equal(writes.filter(row=>row.status==='paused').length,1);
assert.equal(writes.filter(row=>row.status==='pending' && row.images.length===10).length,5);
assert.equal(saved.length,1);
console.log('CRM preview, quota, changed XML and explicit confirmation passed (mock storage)');
