import { readFileSync } from 'node:fs';
﻿import assert from 'node:assert/strict';
import { parseSpreadsheet } from '../lib/listingSpreadsheet.ts';
import config from '../next.config.js';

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
console.log('CSV regression checks passed');

// Guard against deploying the old single-page importer or a default quota again.
const accountPage = name => readFileSync(new URL('../app/mi-cuenta/' + name + 'page.tsx', import.meta.url), 'utf8');
const importer = accountPage('importar/');
for (const id of ['xml', 'planilha', 'portal']) assert.ok(importer.includes("id: '" + id + "'"), id);
assert.match(importer, /aria-current={method === id/);
assert.match(importer, /<SpreadsheetImportForm[^>]*slots={importableSlots}/);
assert.match(accountPage(''), /adminBrokerLimit: await getAdminBrokerLimit/);
