import assert from 'node:assert/strict';
import { searchDetails, describeSearch } from '../lib/searchDetails.ts';

const phrase = searchDetails({searchMode: 'phrase', searchText: 'Casa com piscina em Natal',
  city: 'Natal', q: 'piscina', propertyType: 'Casa', maxPrice: '300000', bedrooms: '2', petFriendly: '1'});
assert.equal(phrase.searchText, 'Casa com piscina em Natal');
assert.match(describeSearch(phrase), /Casa · Natal · Até R\$\s300\.000 · 2\+ quartos · Aceita pets/);
assert.deepEqual(searchDetails({transaction: 'Aluguel', q: ' Ponta Negra ', searchText: 'stale',
  furnished: '0', minPrice: '0', token: 'ignored'}), {transaction: 'Aluguel', q: 'Ponta Negra'});
for (const q of ['+55 (84) 91234-5678', '123.456.789-10', 'contato@example.com', '12.345.678/0001-90']) {
  assert.equal(searchDetails({q}).q, '[oculto]');
}
assert.equal(searchDetails({ q: 'c'.repeat(500) }).q.length, 250);
console.log('Search details checks passed');
