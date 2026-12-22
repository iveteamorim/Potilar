import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { preview, batches, template } from '../lib/importBatches.ts';
const file = process.env.WJ_FIXTURE;
const owner_id = 'ed615954-884c-4c04-a4cd-738e50b2194a';
const records = file
  ? JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  : Array.from({ length: 113 }, (_, i) => ({
      id: 'ba14c24d-b13a-49da-b078-' + String(i).padStart(12, '0'),
      images: ['https://example.test/' + i + '.jpg'],
      created_at: '2026-12-22T19:30:52.076244+00:00',
      slug: 'casa-mossoro-1797967851325-' + i,
    }));
const rows = records.map((r) => ({
  ...r,
  owner_id,
  title: 'WJ Imóveis',
  status: 'approved', payment_status:'not_required',
  price: 123,
  featured: true,
  views: 10,
}));
assert.equal(batches(rows)[0].rows.length, 113);
assert.equal(batches([rows[0], { ...rows[1], owner_id: 'other' }]).length, 0);
assert.equal(batches([rows[0], rows[0]]).length, 0);
const selected = rows.slice(0, 66);
const data = template(
  selected.map((r) => ({
    ...r,
    images: [
      ...r.images,
      ...Array.from({ length: 9 }, (_, i) => 'https://example.test/' + r.id + '/' + i + '.jpg'),
    ],
  })),
);
const input = { ids: rows.map((r) => r.id), action: 'csv', value: data };
const run = (opts = {}, list = rows, admin = false, slots = 0) =>
  preview({ ...input, ...opts }, list, admin, slots);
const changes = run();
assert.equal(changes.length, 66);
const db = new Map(rows.map((r) => [r.id, r]));
for (const { id, patch } of changes) {
  assert.deepEqual(Object.keys(patch), ['images']);
  assert.equal(new Set(patch.images).size, 10);
  assert.equal(patch.images[0], db.get(id).images[0]);
  db.set(id, { ...db.get(id), ...patch });
}
assert.equal(db.size, 113);
assert.equal([...db.values()].filter((r) => r.images.length === 10).length, 66);
assert.equal(run({}, [...db.values()]).filter((c) => c.patch).length, 0);
const [head, one] = data.split('\r\n');
for (const value of [
  head + '\n' + one + '\n' + one,
  head + '\n' + one.replace(rows[0].images[0], 'wrong'),
  head + '\n' + one.replace(rows[0].id, '281'),
  '"referencia_wj";"url_original";"titulo";"foto_principal";"fotos_adicionais";"total_fotos"\n"281";"url";"Casa";"principal";"extras";"10"',
]) {
  assert.ok(run({ value }).every((c) => !c.patch));
}
assert.ok(!run({ ids: [rows[1].id], value: head + '\n' + one })[0].patch);
assert.throws(() => run({ ids: ['foreign'] }));
const paused = selected.map((r) => ({ ...r, status: 'paused' }));
const resume = { action: 'resume', ids: paused.map((r) => r.id) };
assert.equal(run(resume, paused, false, 1).filter((c) => c.patch).length, 1);
assert.equal(run(resume, paused, true).filter((c) => c.patch).length, 66);
assert.ok(!run({ action: 'expiry', value: '2099-01-01' })[0].patch);
assert.ok(!run({ action: 'photos', value: 'javascript:alert(1)' })[0].patch);
assert.ok(!run({ action: 'photos', value: 'https://example.test/11' }, [...db.values()])[0].patch);
assert.deepEqual(run({ action: 'edit', value: '', description: '', price: '12,50' })[0].patch, {
  price: 12.5,
});
console.log(
  file ? 'WJ public snapshot' : 'Synthetic snapshot',
  '113 listings, 66 gallery updates, 0 duplicates, replay and permission checks passed',
);

import {ownerPages} from '../lib/ownerPages.server.ts';
const many=Array.from({length:1102},(_,i)=>i);
assert.deepEqual(await ownerPages(async(from,to)=>({data:many.slice(from,to+1),error:null})),many);
await assert.rejects(ownerPages(async()=>({data:null,error:{message:'unavailable'}})));
const newer={...rows[0],slug:'casa-potilar-csv-1797967851325-0'};
assert.equal(batches([newer])[0].source,'Planilha');
assert.equal(batches([{...newer,created_at:'2000-01-01'}]).length,0);
assert.ok(!run({action:'resume',ids:[rows[0].id]},[{...paused[0],listing_expires_at:'2020-01-01'}],true)[0].patch);
assert.ok(!run({value:head+'\n'+one.replace(/"10"$/, '"9"')})[0].patch);
