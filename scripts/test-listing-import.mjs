import { whatsappHrefFor, initialContactMethods } from '../lib/contactPhone.ts';
import { readFileSync } from 'node:fs';
﻿import assert from 'node:assert/strict';
import { formatPropertyPrice, formatMapMarkerPrice } from '../lib/pricing.ts';
import { parseSpreadsheet } from '../lib/listingSpreadsheet.ts';
import { photoLimitFor, validGallery } from '../lib/photoLimits.ts';
import { listingPlace } from '../lib/listingPlace.ts';
import { getCleanPropertyTitle } from '../lib/displayTitle.ts';
import { formatListingDateLabel } from '../lib/dateLabels.ts';
import config from '../next.config.js';
assert.deepEqual(listingPlace('Natal', 'Praia de Barreta, Nísia Floresta/Rn.'), { location: 'Nísia Floresta', neighborhood: 'Praia de Barreta' });
assert.equal(listingPlace('Natal', 'Ponta Negra').location, 'Natal');
for (const [title, neighborhood, location] of [
  ['Casa com 2 quartos - Nova Mossoró', 'Nova Mossoró', 'Mossoró'],
  ['Apartamento - Cond. Corais de Ponta Negra', 'Ponta Negra', 'Natal']
]) assert.equal(getCleanPropertyTitle({title, neighborhood, location}), title);
assert.equal(formatListingDateLabel('2026-12-24T23:30:00Z', null, new Date('2026-12-25T02:30:00Z')), 'Atualizado hoje');

for (const account of ['corretor', 'imobiliaria']) {
  assert.equal(photoLimitFor(account, 'free'), 10);
  assert.equal(photoLimitFor(account, null), 10);
  for (const kind of ['plan', 'avulso']) assert.equal(photoLimitFor(account, kind), 15);
}
assert.equal(photoLimitFor('particular', 'free'), 10);
assert.equal(photoLimitFor('particular', 'avulso'), 10);
const gallery = Array.from({ length: 16 }, (_, i) => String(i));
for (const limit of [10, 15]) {
  assert.ok(validGallery(gallery.slice(0, limit), [], limit));
  assert.ok(!validGallery(gallery.slice(0, limit + 1), [], limit));
}
const legacy = gallery.slice(0, 12);
assert.ok(validGallery([...legacy].reverse(), legacy, 10));
assert.ok(validGallery(legacy.slice(1), legacy, 10));
assert.ok(!validGallery(gallery.slice(1, 13), legacy, 10));



const header = 'título;tipo;operação;preço;cidade;bairro;quartos;banheiros;vagas;area;descricao;fotos';
const photo = 'https://imgs1.cdn-imobibrasil.com.br/imagens/imoveis/test.jpg';
const base = ['Terreno em Br304 – Fazenda Real III', 'Terreno', 'Venda', '70000', 'Macaíba', 'Br304', '', '', '', '750', 'Terreno à venda em Br304, Macaíba, RN.', photo];
function valid(raw) {
  const { rows, error } = parseSpreadsheet(raw);
  assert.equal(error, '');
  assert.equal(rows.length, 1);
  return rows[0].listing;
}
assert.ok(config.images.remotePatterns.some(p => p.hostname === new URL(photo).hostname));
for (const sep of [';', ',', '\t']) {
  const cells = base.map(v => v.includes(sep) ? '"' + v + '"' : v);
  const row = valid('\uFEFF' + header.replaceAll(';', sep) + '\r\n' + cells.join(sep));
  assert.equal(row.transaction, 'Compra');
  assert.equal(row.description, base[10]);
  assert.deepEqual(row.images, [photo]);
  assert.equal(row.price, 70000);
}
const raw = base.join(';');
for (const op of ['Aluguel', 'Compra', 'Temporada']) assert.equal(valid(raw.replace('Venda', op)).transaction, op);
assert.equal(valid(raw.replace('750', '58,73')).areaSqm, 58.73);
assert.equal(valid(raw.replace('70000', 'R$ 70.000,00')).price, 70000);
assert.equal(valid(raw.replace(base[10], '"Texto; ""teste""\noutra linha"')).description, 'Texto; "teste"\noutra linha');
assert.equal(valid(raw + '|' + photo).images.length, 2);
assert.deepEqual(valid(raw.replace(photo, '')).images, []);
for (const bad of [raw.replace('Venda','??'), raw.replace('Terreno;Venda','??;Venda'), raw.replace(photo,'invalid'), raw + ';extra', raw.replace('70000',''), '"' + raw, Array(121).fill(raw).join('\n')]) {
  assert.ok(parseSpreadsheet(bad).error);
}
for (const value of ['Sob consulta', ' SOB CONSULTA ', 'sob   consulta']) {
  const item = valid(raw.replace('70000', value));
  assert.equal(item.price, 0);
  assert.equal(item.description, base[10]);
  assert.deepEqual(item.images, [photo]);
  assert.equal(formatPropertyPrice(item), 'Sob consulta');
  assert.equal(formatMapMarkerPrice({...item, transaction:'Temporada', pricePeriod:'dia'}), 'Sob consulta');
}
for (const badPrice of ['0','-1','R$ 0','abc','Sob consulta 123']) {
  assert.ok(parseSpreadsheet(raw.replace('70000', badPrice)).error);
}
const largeCsv = Array(250).fill(raw).join('\n');
assert.ok(parseSpreadsheet(largeCsv).error);
assert.equal(parseSpreadsheet(largeCsv, true).error, '');
assert.equal(parseSpreadsheet(largeCsv, true).rows.length, 250);
assert.ok(parseSpreadsheet(raw.replace('70000', '-10'), true).error);
const mixed = parseSpreadsheet([header,raw,raw.replace('70000','Sob consulta')].join('\n'));
assert.equal(mixed.error,'');
assert.deepEqual(mixed.rows.map(row=>row.listing.price),[70000,0]);
console.log('CSV regression checks passed');

// Guard against deploying the old single-page importer or a default quota again.
const accountPage = name => readFileSync(new URL('../app/mi-cuenta/' + name + 'page.tsx', import.meta.url), 'utf8');
const importer = accountPage('importar/') + readFileSync(new URL('../app/mi-cuenta/importar/ImportTabs.tsx', import.meta.url), 'utf8');
for (const id of ['xml', 'planilha', 'history']) assert.ok(importer.includes("id: '" + id + "'"), id);
const batchAction = readFileSync(new URL('../app/mi-cuenta/importar/historico/actions.ts', import.meta.url), 'utf8');
assert.match(batchAction, /if \(!ctx.admin\) throw/);
assert.match(accountPage('importar/historico/'), /if \(!ctx.admin\)\s*return/);
assert.doesNotMatch(readFileSync(new URL('../app/mi-cuenta/importar/actions.ts', import.meta.url), 'utf8'), /importListingsFromPortal|parseRowsFromPortalHtml/);
assert.doesNotMatch(importer, /portal|PortfolioHeader|Atualizar imóveis|Histórico de importações/);
assert.match(importer, /aria-current={method === id/);
assert.match(importer, /<SpreadsheetImportForm[^>]*slots={importableSlots}/);
assert.match(accountPage(''), /adminBrokerLimit: await getAdminBrokerLimit/);

for (const input of ['(84) 91234-5678', '+55 84 91234-5678', '5584912345678']) {
  assert.equal(whatsappHrefFor(input, 'Olá!'), 'https://wa.me/5584912345678?text=Ol%C3%A1!');
}
assert.equal(whatsappHrefFor('55 91234-5678', ''), 'https://wa.me/5555912345678?text=');
assert.equal(whatsappHrefFor('+34 612345678', ''), 'https://wa.me/34612345678?text=');
assert.equal(whatsappHrefFor('', ''), null);

import { listingPrice } from '../lib/listingPrice.ts';
for (const account of ['corretor', 'imobiliaria', 'particular']) {
  assert.equal(listingPrice('R$ 250.000,00', false, account), 250000);
  assert.equal(listingPrice('123', true, account), account === 'particular' ? null : 0);
  for (const invalid of ['', '0', '-1', 'Sob consulta', 'abc123']) assert.equal(listingPrice(invalid, false, account), null);
}
assert.equal(listingPrice('', true, undefined), null);
console.log('Listing price options passed');

assert.ok(config.images.remotePatterns.some(p =>
  p.protocol === 'https' && p.hostname === 'mariadocarmo.victorbezerraimoveis.com.br' && p.pathname === '/assets/**'
), 'Allow the original Maria do Carmo photos through the image optimizer');

const previous = { contact_methods: ['whatsapp'], contact_whatsapp: '84991234567', contact_phone: null };
const preferred = (saved, row = previous) => initialContactMethods(saved, '+55 84 99123-4567', [row]);
assert.deepEqual(preferred(undefined), ['whatsapp']);
assert.deepEqual(preferred(undefined, {...previous, contact_methods:null}), ['whatsapp']);
assert.deepEqual(preferred(undefined, {...previous, contact_methods:['phone']}), []);
assert.deepEqual(preferred(undefined, {...previous, contact_whatsapp:'84999999999'}), []);
assert.deepEqual(preferred([]), []);
assert.deepEqual(preferred(['phone']), ['phone']);
assert.deepEqual(preferred(['phone','whatsapp']), ['phone','whatsapp']);
