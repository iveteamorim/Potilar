import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireBrokerAdmin } from '@/lib/brokerPortfolio.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createPendingBroker } from './actions';
import PortfolioUpload from './upload';


export default async function BrokerPortfoliosPage({
  searchParams
}: {
  searchParams?: { vitrine?: string; error?: string };
}) {
  await requireBrokerAdmin();
  const admin = createAdminClient();
  const slug = searchParams?.vitrine;

  if (slug) redirect('/mi-cuenta?vitrine=' + encodeURIComponent(slug));

  const { data: portfolios, error } = await admin.from('broker_portfolios')
    .select('slug,display_name,owner_id').order('display_name');
  if (error) throw new Error(error.message);

  return <main className="mx-auto max-w-4xl space-y-5 p-6">
    <h1 className="text-2xl font-bold">Preparar vitrine de corretor</h1>
    <form action={createPendingBroker} className="space-y-3 rounded-lg border p-4">
      <h2 className="text-lg font-semibold">Preparar novo corretor</h2>
      <label className="block text-sm font-semibold" htmlFor="broker-name">Nome p&uacute;blico</label>
      <div className="flex flex-wrap gap-2">
        <input id="broker-name" name="name" required maxLength={120} className="min-w-0 flex-1 rounded-lg border px-3 py-2" />
        <button type="submit" className="btn-primary">Criar e abrir painel</button>
      </div>
      {searchParams?.error && <p role="alert">{searchParams.error === 'duplicado' ? 'Já existe uma vitrine com esse nome.' : 'Confira o nome e tente novamente.'}</p>}
    </form>
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">Vitrines guardadas</h2>
      {portfolios.length ? portfolios.map((portfolio) => (
        <Link key={portfolio.slug} href={'/mi-cuenta?vitrine=' + portfolio.slug} className="flex justify-between gap-3 rounded-lg border p-4">
          <strong>{portfolio.display_name}</strong>
          <span>{portfolio.owner_id ? 'Vinculada' : 'Abrir painel de corretor'}</span>
        </Link>
      )) : <p>Nenhuma vitrine guardada.</p>}
    </section>
    <PortfolioUpload />
  </main>;
}
