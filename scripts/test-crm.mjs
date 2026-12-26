import assert from 'node:assert/strict';
import { xmlReview, parseCrm, crmPatch, crmId, checkedUrl } from '../lib/crmXml.ts';
const item =
  '<Listing><ListingID>001</ListingID><Title><![CDATA[Casa & jardim]]></Title><Location><City>Natal</City></Location><Details><ListPrice currency="BRL">250000.00</ListPrice></Details><Media><Item medium="image">https://example.com/a.jpg</Item></Media></Listing>';
const [row] = parseCrm('<Listings>' + item + '</Listings>');
assert.equal(row.values.price, 250000);
assert.equal(row.code, '001');
assert.deepEqual(row.values.images, ['https://example.com/a.jpg']);
assert.equal(row.values.title, 'Casa & jardim');
const [pt] = parseCrm(
  '<Imoveis><Imovel><Codigo>abc</Codigo><Cidade>Natal</Cidade><Valor>R$ 350.000,00</Valor></Imovel></Imoveis>',
);
assert.equal(pt.values.price, 350000);
const current = { status: 'approved', images: ['old'], price: 20 };
assert.deepEqual(crmPatch(current, false, pt.values), { price: 350000 });
assert.deepEqual(crmPatch(current, false, row.values), { price: 250000, images: row.values.images });
assert.equal(crmPatch({ ...current, ...row.values }, false, row.values), null);
const [sold] = parseCrm('<Imovel><Codigo>001</Codigo><Status>Vendido</Status></Imovel>');
assert.deepEqual(crmPatch(current, sold.removed, sold.values), { status: 'paused' });
assert.equal(crmPatch({ ...current, status: 'paused' }, false, row.values), null);
const id = crmId('a', 'feed', '001');
assert.equal(crmId('a', 'feed', row.code), id);
assert.notEqual(crmId('b', 'feed', row.code), id);
assert.notEqual(crmId('a', 'other', row.code), id);
for (const invalid of [
  '<empty/>',
  '<Listings>' + item,
  '<Listings>' + item + item + '</Listings>',
  item.replace('001', ''),
  '<!DOCTYPE Listing>' + item,
])
  assert.throws(() => parseCrm(invalid));
for (const host of [
  '127.0.0.1',
  '[::1]',
  '169.254.169.254',
  '10.0.0.1',
  '192.168.1.1',
  'localhost',
  '0x7f000001',
])
  assert.throws(() => checkedUrl('https://' + host));
console.log('CRM XML checks passed');

import { comparePortfolio, confirmPairs } from '../lib/crmLinks.ts';
const csv = { ...row.values, id: 'original', status: 'approved', price: 100 };
const entry = { ...row, key: id };
const review = comparePortfolio(
  [csv, { ...csv, id: 'other' }, { ...csv, id: 'hidden', status: 'paused' }],
  [entry],
  {},
);
assert.equal(review.homes.length, 2);
assert.deepEqual(review.homes[0].suggestions, [id]);
const links = confirmPairs(review, [['original', id]], {});
assert.equal(links[id], 'original');
assert.throws(() =>
  confirmPairs(
    review,
    [
      ['other', id],
      ['original', id],
    ],
    {},
  ),
);
assert.throws(() => confirmPairs(review, [['hidden', id]], {}));
assert.throws(() => confirmPairs(review, [['original', 'unseen']], {}));
assert.throws(() => confirmPairs(review, [['original', id]], { old: 'original' }));
assert.throws(() => confirmPairs(review, [], {}));
assert.equal(comparePortfolio([csv], [entry], links).options.length, 0);
assert.equal(comparePortfolio([{ ...csv, id }], [entry], {}).options.length, 0);
assert.equal(comparePortfolio([csv], [entry], links).homes.length, 0);
assert.deepEqual(crmPatch(csv, true, row.values), { status: 'paused' });
console.log('CSV to XML linking checks passed');

const sample = (price, code = 'a') =>
  '<Imovel><Codigo>' + code + '</Codigo><Cidade>Natal</Cidade><ValorVenda>' + price + '</ValorVenda></Imovel>';
for (const price of ['Sob consulta', 'SOB CONSULTA', '0', 'R$ 0,00']) {
  const mixed = parseCrm('<Imoveis>' + sample(price) + sample('120000', 'b') + '</Imoveis>');
  assert.equal(mixed[0].values.price, 0);
  assert.equal(mixed[0].values.bedrooms, null);
  assert.equal(mixed[0].values.bathrooms, null);
  assert.equal(mixed[1].values.price, 120000);
}
for (const price of ['', 'invalido', '-1', '999999999999']) assert.throws(() => parseCrm(sample(price)));
assert.equal(parseCrm(sample('100', ''), 'once').length, 1);
assert.throws(() => parseCrm(sample('100', '')));
assert.equal(parseCrm(sample('100').replace('</Imovel>', '<Quartos>0</Quartos></Imovel>'))[0].values.bedrooms, 0);
const large = '<Imoveis>' + Array.from({length:500}, (_, i) => sample('250000', String(i))).join('') + '</Imoveis>';
assert.equal(parseCrm(large).length, 500);
console.log('Mixed XML, unknown counts, one-time and 500 property checks passed');

const feedUrl = 'https://example.com/feed.xml';
const batchPreview = xmlReview(large, feedUrl, 'sync', 'owner');
assert.equal(batchPreview.summary.sample.length, 5);
assert.equal(batchPreview.summary.total, 500);
assert.equal(batchPreview.summary.sample[0].bedrooms, null);
assert.notEqual(batchPreview.summary.digest, xmlReview(large, feedUrl, 'once', 'owner').summary.digest);
assert.notEqual(batchPreview.summary.digest, xmlReview(large, feedUrl, 'sync', 'other').summary.digest);
assert.notEqual(batchPreview.summary.digest, xmlReview(large.replace('250000','250001'), feedUrl, 'sync', 'owner').summary.digest);
assert.equal(xmlReview('<Imovel><Codigo>abc</Codigo><Status>Vendido</Status></Imovel>', feedUrl, 'once','owner').active.length,0);
