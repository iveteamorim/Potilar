import assert from 'node:assert/strict';
import { missingCheckoutDocuments } from '../lib/checkoutDocuments.ts';

const broker = { account_type: 'corretor', creci: '12345' };
assert.deepEqual(missingCheckoutDocuments({ ...broker, advertiser_document: null }), []);
assert.deepEqual(missingCheckoutDocuments({ ...broker, advertiser_document: '123' }), []);
assert.deepEqual(missingCheckoutDocuments({ ...broker, creci: ' ' }), ['CRECI PF']);
const agency = { account_type: 'imobiliaria' };
assert.deepEqual(missingCheckoutDocuments(agency), ['CNPJ', 'CRECI PJ']);
assert.deepEqual(missingCheckoutDocuments({ ...agency, creci: '12345' }), ['CNPJ']);
assert.deepEqual(missingCheckoutDocuments({ ...agency, creci: '12345', advertiser_document: '12.345.678/0001-90' }), []);
console.log('Checkout document checks passed');
