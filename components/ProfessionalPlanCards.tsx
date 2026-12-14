import Link from 'next/link';
import { ArrowRight, Check, Layers } from 'lucide-react';
import ProfessionalPlanCheckoutButton from '@/components/ProfessionalPlanCheckoutButton';
import { getFreeActiveLimit } from '@/lib/listingCapacity';
import { PLANS, formatPlanPrice } from '@/lib/plans';

const cards = [
  { id: 'corretor', range: '1 a 25', benefits: ['Perfil profissional', 'Contato direto e estatísticas'] },
  { id: 'imobiliaria', range: '26 a 48', benefits: ['Página com a sua marca', 'Gestão centralizada'] },
  { id: 'plus', range: '49 a 80', benefits: ['Página em destaque', '3 destaques por mês', 'Suporte prioritário'] }
] as const;

export default function ProfessionalPlanCards({ contactHref }: { contactHref: string }) {
  return (
    <div className="space-y-5 text-slate-950 dark:text-white">
      <div className="grid gap-5 lg:grid-cols-3">
        {cards.map(({ id, range, benefits }) => {
          const plan = PLANS.professional[id];
          const popular = id === 'imobiliaria';
          const account = id === 'corretor' ? 'corretor' : 'imobiliaria';
          const name = 'Profissional ' + plan.listingLimit;
          return (
            <article key={id} className={`relative flex flex-col rounded-3xl border bg-white p-6 shadow-sm dark:bg-slate-900 ${popular ? 'border-green-600 ring-1 ring-green-600' : 'border-sand-200 dark:border-slate-700'}`}>
              {popular && <span className="absolute -top-3 left-6 rounded-full bg-green-700 px-3 py-1 text-xs font-bold text-white">Mais popular</span>}
              <p className="text-xs font-bold uppercase tracking-widest text-slate-500 dark:text-slate-300">{account === 'corretor' ? 'Para corretores' : 'Para imobiliárias'}</p>
              <h3 className="mt-2 text-2xl font-bold">{name}</h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Recomendado para {range} imóveis</p>
              <p className="mt-6 flex flex-wrap items-baseline gap-1">
                <strong className="text-3xl font-extrabold tracking-tight">{formatPlanPrice(plan.price)}</strong>
                <span className="text-sm text-slate-500 dark:text-slate-300">/mês</span>
              </p>
              <p className={`mt-4 rounded-xl px-3 py-3 text-center font-bold ${popular ? 'bg-green-50 text-green-800' : 'bg-ocean-50 text-ocean-800'}`}>
                {plan.listingLimit} vagas incluídas
              </p>
              <ul className="my-5 flex-1 space-y-2 text-sm text-slate-700 dark:text-slate-200">
                {['Kit de divulgação profissional', plan.aiCredits + ' créditos de IA por mês', ...benefits].map(text => (
                  <li key={text} className="flex items-start gap-2"><Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />{text}</li>
                ))}
              </ul>
              <ProfessionalPlanCheckoutButton planId={id} fallbackHref={contactHref} showRepeatIcon={false} showArrow={false}
                className={`w-full rounded-xl px-3 py-3 text-sm font-bold text-white transition disabled:opacity-60 ${popular ? 'bg-green-700 hover:bg-green-800' : 'bg-ocean-700 hover:bg-ocean-800'}`}>
                {'Assinar ' + name}
              </ProfessionalPlanCheckoutButton>
              <Link href={'/login?mode=signup&account=' + account} className="mt-3 py-1 text-center text-sm font-semibold text-ocean-700 hover:underline dark:text-ocean-200">
                Começar grátis com {getFreeActiveLimit(account)} imóveis
              </Link>
            </article>
          );
        })}
      </div>
      <p className="rounded-xl bg-sand-50 px-5 py-4 text-sm leading-6 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
        <strong>Cada imóvel além das vagas incluídas custa {formatPlanPrice(PLANS.listing.avulsoPrice)} por {PLANS.listing.avulsoDurationDays} dias.</strong>{' '}
        Por exemplo, com 25 imóveis no Profissional 20, você paga {formatPlanPrice(PLANS.professional.corretor.price + 5 * PLANS.listing.avulsoPrice)} pela mensalidade e 5 anúncios avulsos.
      </p>
      <article className="flex flex-col gap-5 rounded-3xl border border-sand-200 bg-white p-6 dark:border-slate-700 dark:bg-slate-900 md:flex-row md:items-center">
        <Layers className="hidden h-8 w-8 text-ocean-600 md:block" aria-hidden="true" />
        <div className="flex-1">
          <h3 className="text-xl font-bold">Carteira personalizada</h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">A partir de 81 imóveis · Vagas conforme proposta</p>
        </div>
        <strong className="text-xl">Sob consulta</strong>
        <Link href={contactHref} className="inline-flex items-center justify-center gap-2 rounded-xl border border-ocean-600 px-5 py-3 text-sm font-bold text-ocean-700 hover:underline dark:text-ocean-200">
          Solicitar proposta <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </article>
    </div>
  );
}
