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
const migration = readFileSync(new URL('../supabase/admin_broker_capacity.sql', import.meta.url), 'utf8');
assert.match(migration, /free_limit integer not null default 20\b/);
