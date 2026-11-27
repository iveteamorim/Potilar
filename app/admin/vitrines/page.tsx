import { requireBrokerAdmin } from '@/lib/brokerPortfolio.server';
import PortfolioUpload from './upload';

export default async function BrokerPortfoliosPage() {
  await requireBrokerAdmin();
  return <main className="mx-auto max-w-4xl space-y-5 p-6">
    <h1 className="text-2xl font-bold">Preparar vitrine de corretor</h1>
    <PortfolioUpload />
  </main>;
}
