import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import * as measurement from '../lib/searchMeasurement.ts';
import * as details from '../lib/searchDetails.ts';

const require = createRequire(import.meta.url);
const writes = [],
  requests = [],
  storage = new Map(),
  timers = [];
let now = Date.now();
const env = { NODE_ENV: 'production', VERCEL_ENV: 'production', SUPABASE_SERVICE_ROLE_KEY: 'test-only' };
const browser = {
  document: { visibilityState: 'visible' },
  location: { pathname: '/imoveis', search: '' },
  navigator: { webdriver: false },
  window: {
    dispatchEvent() {},
    setTimeout(fn) {
      timers.push(fn);
      return timers.length;
    },
  },
  localStorage: { getItem: (k) => storage.get(k), setItem: (k, v) => storage.set(k, v) },
  fetch: async (_, init) => requests.push(JSON.parse(init.body)),
};
function load(file, imports = {}) {
  const code = ts.transpile(readFileSync(file, 'utf8'), {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
  });
  const output = {};
  const globals = {
    ...browser,
    process: { env },
    Date: { now: () => now },
    exports: output,
    require: (id) => imports[id] ?? require(id),
  };
  new Function(...Object.keys(globals), code)(...Object.values(globals));
  return output;
}
const imports = {
  './searchDetails': details,
  './searchMeasurement': measurement,
  '@/lib/supabase/admin': {
    createAdminClient: () => ({
      from(name) {
        assert.equal(name, 'search_events');
        return {
          insert(row) {
            writes.push(row);
            return { abortSignal: async () => ({ error: null }) };
          },
        };
      },
    }),
  },
};
const server = load('lib/searchEvents.server.ts', imports);
const client = load('lib/searchIntent.ts', imports);
const api = load('app/api/search-events/route.ts', { '@/lib/searchEvents.server': server });
const url = 'https://potilar.com.br';
async function submit(body, extra = {}, admin = false) {
  const headers = new Headers({
    origin: url,
    'sec-fetch-site': 'same-origin',
    'user-agent': 'Mozilla/5.0',
    'content-type': 'application/json',
    'content-length': '512',
    ...extra,
  });
  await api.POST({ nextUrl: new URL(url), cookies: { has: () => admin }, headers, json: async () => body });
}
function render(query, count, active = false) {
  const p = new URLSearchParams(query);
  browser.location.search = '?' + query;
  if (active) client.markSearch(p, 'filters', true);
  const receipt = server.searchReceipt(Object.fromEntries(p), count);
  client.scheduleSearch(receipt);
}
function settle() {
  timers.splice(0).forEach((fn) => fn());
}
const q = 'city=Natal&propertyType=Casa&transaction=Compra';
for (const query of [q, q, q + '&page=2', q + '&sort=price-asc', 'city=Acari', 'city=Açu']) render(query, 0);
settle();
assert.equal(requests.length, 0);
assert.equal(writes.length, 0);
render(q + '&minPrice=1', 4, true);
render(q + '&minPrice=12', 3, true);
render(q, 0, true);
settle();
render('propertyType=Casa&city=Natal&transaction=Compra&sort=price-desc', 0, true);
settle();
assert.equal(requests.length, 1);
const [post] = requests;
for (const h of [
  { purpose: 'prefetch' },
  { 'sec-purpose': 'prerender' },
  { 'next-router-prefetch': '1' },
  { origin: 'https://other.invalid' },
])
  await submit(post, h);
await submit(post, {}, true);
await submit({ ...post, value: post.value + ' ' });
env.VERCEL_ENV = 'preview';
await submit(post);
env.VERCEL_ENV = 'production';
assert.equal(writes.length, 0);
await Promise.all([submit(post), submit(post)]);
assert.equal(writes.length, 1);
assert.equal(writes[0].outcome, 'empty');
assert.equal(writes[0].search_details.minPrice, undefined);
assert.notEqual(writes[0].search_details._visitor, post.visitor);
now += 61000;
render(q, 3, true);
settle();
await submit(requests.at(-1));
assert.equal(writes.length, 2);
for (const agent of ['meta-webindexer/1.1', 'Googlebot/2.1', 'bingbot', 'HeadlessChrome']) {
  await submit({ ...post, visitor: crypto.randomUUID() }, { 'user-agent': agent });
}
await submit({ ...post, visitor: crypto.randomUUID(), webdriver: true });
await submit({ ...post, visitor: crypto.randomUUID() }, { 'user-agent': '' });
const legacy = { outcome: 'empty', search_details: { city: 'Natal' } };
const stats = measurement.summarize([...writes, legacy], ['Natal']);
assert.deepEqual(stats.origins, { human: 2, automated: 5, unknown: 1, legacy: 1 });
assert.deepEqual([stats.count, stats.empty, stats.visitors, stats.places[0].visitors.size], [2, 1, 1, 1]);
assert.deepEqual(stats.types, [['Casa', 2]]);
assert.equal(legacy.search_details._version, undefined);
console.log('Search interaction, deduplication, origin and aggregate checks passed');

assert.deepEqual(measurement.legacyPatterns([
  {...legacy, created_at:'2026-12-16T08:18:12.020Z'},
  {...legacy, created_at:'2026-12-16T08:18:12.700Z'},
  {...writes[0], created_at:'2026-12-16T08:18:12.001Z'},
]),{peak:2,repetitions:1});
