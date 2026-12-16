import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const routes = [
  '/primeiro-acesso/page', '/primeiro-acesso/iniciar/route',
  '/mi-cuenta/configurar-acesso/page', '/mi-cuenta/configurar-acesso/confirmar/page',
  '/mi-cuenta/page', '/mi-cuenta/importar/page', '/mi-cuenta/notificacoes/page',
  '/admin/corretores/page', '/resgatar-vitrine/page'
];

function check(file, ...required) {
  const source = readFileSync(file, 'utf8');
  for (const fragment of required) assert.ok(source.includes(fragment), file + ' missing ' + fragment);
}

for (const path of routes) check('app' + path + (path.endsWith('/route') ? '.ts' : '.tsx'));
check('components/AdminCorretoresPanel.tsx', 'issueCorretorFirstAccess(id)', 'generateFirstAccess(broker.id)', 'copyText(firstAccess.url)');
check('app/admin/corretores/actions.ts', 'account_type: accountType', 'saved?.account_type !== accountType',
  'registerBrokerCapacity(admin, data.user.id)', '/primeiro-acesso/iniciar?token=', 'broker-first-access:');
check('app/admin/corretores/actions.ts', '7 * 24 * 60 * 60 * 1000', "onConflict: 'state_hash'");
check('app/primeiro-acesso/actions.ts', 'invitedBroker(token)');
check('lib/firstAccess.server.ts', 'broker-first-access:', 'firstAccessInProgress', ".gt('expires_at'");
check('app/mi-cuenta/configurar-acesso/actions.ts', 'invitedBroker(invitation)', ".eq('claim_hash', originalProof)", "delete().eq('state_hash', invitationKey(brokerId))");
check('app/mi-cuenta/configurar-acesso/BrokerAccessForm.tsx', 'useFormState(configureBrokerAccess');
check('app/mi-cuenta/configurar-acesso/confirmar/page.tsx', 'action={confirmBrokerAccess}');
check('app/mi-cuenta/page.tsx', '<ProfessionalDashboard', '<MobileBrokerPanel', '?secao=anuncios', '?secao=perfil-publico');
check('app/mi-cuenta/actions.ts', 'creciChanged ? { creci,', 'isAdminCreatedBroker(user)', 'managed ? createAdminClient() : supabase');
check('app/mi-cuenta/importar/page.tsx', 'importListingsFromCsv', 'getListingCapacitySnapshot', 'canRepair=');
check('package.json', 'npm run test:release && npm run test:import && npm run test:capacity');

check('app/anunciante/[slug]/page.tsx', 'whatsappHrefFor(profile.phone,');
for (const file of ['app/imoveis/[slug]/page.tsx', 'components/PropertyCard.tsx']) {
  check(file, 'whatsappHrefFor(whatsappSource, whatsappMessage)', 'const whatsappMessage =', '${displayTitle}', '${detailUrl}');
}

check('app/admin/page.tsx', '<BulkApproval ids={eligibleIds}');
check('app/admin/actions.ts', 'approvePendingListings', ".lte('updated_at', snapshot.toISOString())");
check('app/admin/buscas/page.tsx', 'search_details', 'describeSearch(');
check('app/imoveis/page.tsx', '<SearchMeasurement receipt={receipt}');
assert.ok(!readFileSync('app/imoveis/page.tsx','utf8').includes('recordSearchOutcome('));
for (const name of ['HeroSearch','MobileHome','PropertyFilters']) check('components/'+name+'.tsx','markSearch(params');
check('lib/searchEvents.server.ts', 'searchDetails(params)', 'timingSafeEqual', 'recordInteraction');
check('components/ProfessionalPlansSection.tsx', 'href="/login?mode=signup"', 'Começar grátis');
check('components/ProfessionalPlanCards.tsx', 'ProfessionalPlanCheckoutButton planId={id}', "'Assinar ' + name");
assert.ok(!readFileSync('components/ProfessionalPlanCards.tsx', 'utf8').includes('Consultar {name}'));
if (process.argv.includes('--compiled')) {
  const paths = JSON.parse(readFileSync('.next/server/app-paths-manifest.json', 'utf8'));
  for (const path of routes) assert.ok(paths[path], 'Missing compiled route ' + path);
}
console.log('PotiLar release checks passed');
