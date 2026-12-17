import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

registerHooks({
  resolve(name, context, next) {
    if (name === '@/lib/plans' || name === './plans' || name === './listingCapacity') {
      return next(new URL('../lib/' + name.split('/').pop() + '.ts', import.meta.url).href, context);
    }
    return next(name, context);
  }
});
await import('../lib/listingCapacity.test.ts');
const migration = readFileSync(new URL('../supabase/professional_quota_20261218.sql', import.meta.url), 'utf8');
const { PROFESSIONAL_QUOTA_START, NEW_PROFESSIONAL_LIMIT } = await import('../lib/listingCapacity.ts');
assert.ok(migration.includes(PROFESSIONAL_QUOTA_START));
assert.ok(migration.includes('alter column free_limit set default ' + NEW_PROFESSIONAL_LIMIT));
const creation = readFileSync(new URL('../app/admin/corretores/actions.ts', import.meta.url), 'utf8');
assert.ok(creation.includes('freeLimit = NEW_PROFESSIONAL_LIMIT'));
assert.ok(creation.includes('free_limit: freeLimit'));
assert.ok(creation.includes('ignoreDuplicates: true'));
