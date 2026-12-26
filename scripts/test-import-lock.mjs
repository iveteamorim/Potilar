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
const record = (id,age=0)=>({id,name:'test',created_at:new Date(Date.now()-age).toISOString()});
let current, failures=0, count=0, removes=0;
const files={
  upload:async()=>current?{error:true}:{data:(current=record('new'))},
  list:async()=>({data:current?[current]:[]}),
  remove:async()=>{
    removes++;
    if(failures>0){failures--;return {error:true};}
    current=null;
    return {};
  },
};
const {locked}=load('../lib/importLock.server.ts',{createAdminClient:()=>({storage:{from:()=>files}})});
const run=()=>locked('test',async()=>++count);
current=record('fresh');
await assert.rejects(run,/xml_busy/);
current.created_at=null;
await assert.rejects(run,/xml_busy/);
assert.equal(removes,0);
current=record('stale',86400000);
failures=1;
assert.equal(await run(),1);
assert.equal(current,null);
assert.equal(removes,3);
await assert.rejects(locked('test',async()=>{throw Error('original');}),/original/);
assert.equal(current,null);
failures=3;
current=record('stale',86400000);
await assert.rejects(run,/xml_lock_cleanup/);
assert.equal(count,1);
current=null;
files.remove=async()=>{current=record('replacement');throw Error('timeout');};
assert.equal(await run(),2);
assert.equal(current.id,'replacement');
console.log('Lock recovery and replacement checks passed');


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
