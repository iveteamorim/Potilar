import BackToPanel from '@/app/mi-cuenta/BackToPanel';
import { redirect } from 'next/navigation';
import BrokerAccessForm from './BrokerAccessForm';
import { isAdminCreatedBroker } from '@/lib/adminCreatedBroker';
import { readAdminReturnSession } from '@/lib/adminReturnSession';
import { createClient } from '@/lib/supabase/server';

export default async function SetupBrokerAccessPage() {
  const { data: { user } } = await createClient().auth.getUser();
  if (!user) redirect('/login');
  if (!isAdminCreatedBroker(user) || readAdminReturnSession()) redirect('/mi-cuenta');

  return (
    <main className="section-padding">
      <section className="glass-card mx-auto max-w-xl space-y-5 p-6 sm:p-8">
        <BackToPanel />
        <h1 className="text-2xl font-semibold">Configure seu acesso</h1>
        <BrokerAccessForm />
      </section>
    </main>
  );
}
