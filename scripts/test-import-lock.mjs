import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import ts from 'typescript';

const env={env:{CRON_SECRET:'test'}}; const log=[]; function load(file, dependencies) {
  const js = ts.transpileModule(readFileSync(new URL(file,import.meta.url),'utf8'), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  });
  const result = {};
  new Function('exports','require','process','console',js.outputText)(result,()=>dependencies,env,{error:(...args)=>log.push(args)});
  return result;
}
import { PGlite } from '@electric-sql/pglite';
const db = new PGlite();
await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
await db.exec(readFileSync(new URL('../supabase/import_leases.sql', import.meta.url), 'utf8'));
const owner = crypto.randomUUID();
const other = crypto.randomUUID();
const call = async (id, token, release) => (await db.query(
  'select public.import_lease($1,$2,$3) as ok', [id,token,release])).rows[0].ok;
await db.exec('set role authenticated');
await assert.rejects(call(owner,other,false), /permission denied/);
await db.exec('set role service_role');
let failRelease = false;
const {locked} = load('../lib/importLock.server.ts', {createAdminClient:()=>({
  rpc: async (name,p) => {
    assert.equal(name,'import_lease');
    if (p.p_release && failRelease) return {error:true};
    return {data:await call(p.p_owner,p.p_token,p.p_release)};
  }
})});
const run = () => locked(owner, async()=>42);
await locked(owner, async()=>{
  await assert.rejects(run,/xml_busy/);
  assert.equal(await locked(other,async()=>17),17);
});
await assert.rejects(locked(owner,async()=>{throw Error('original')}),/original/);
failRelease=true;
assert.equal(await run(),42);
failRelease=false;
assert.deepEqual(log.splice(0),[['xml_lease_cleanup']]);
await assert.rejects(run,/xml_busy/);
const old=(await db.query('select token from public.import_leases')).rows[0].token;
await db.exec("update public.import_leases set expires_at=now()-interval '1 minute'");
await locked(owner,async()=>{
  assert.equal(await call(owner,old,true),false);
  await assert.rejects(run,/xml_busy/);
});
assert.equal(await run(),42);
await db.close();
console.log('Postgres leases: roles, overlap, expiry, failure and late cleanup passed');

let fail=true;
const cron=load('../app/api/cron/sync-xml/route.ts',{
  feedOwners:async()=>['first','second'],
  syncOwner:async owner=>{if(fail && owner==='first')throw Error('private data');},
  revalidatePath:()=>{},
});
const request=new Request('https://example.com',{headers:{authorization:'Bearer test'}});
assert.equal((await cron.GET(new Request('https://example.com'))).status,401);
const response=await cron.GET(request);
assert.equal(response.status,503);
assert.deepEqual(await response.json(),{total:2,failed:1});
assert.deepEqual(log,[['sync-xml','unexpected']]);
fail=false;
assert.equal((await cron.GET(request)).status,200);
console.log('Scheduled sync response and log checks passed');
