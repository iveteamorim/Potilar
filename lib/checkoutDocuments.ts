export function missingCheckoutDocuments(profile: {
  account_type: string;
  advertiser_document?: string | null;
  creci?: string | null;
}) {
  const agency = profile.account_type === 'imobiliaria';
  const missing: string[] = [];
  if (agency && (profile.advertiser_document ?? '').replace(/[^0-9]/g, '').length !== 14) {
    missing.push('CNPJ');
  }
  if ((profile.creci ?? '').trim().length < 3) missing.push(agency ? 'CRECI PJ' : 'CRECI PF');
  return missing;
}
