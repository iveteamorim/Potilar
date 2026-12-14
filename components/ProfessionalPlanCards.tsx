import Link from 'next/link';
import { ArrowRight, Check, Layers } from 'lucide-react';
import ProfessionalPlanCheckoutButton from '@/components/ProfessionalPlanCheckoutButton';
import { createClient } from '@/lib/supabase/server';
import { getAdminBrokerLimit } from '@/lib/listingCapacity.server';
import { getFreeActiveLimit, isPlanAllowedForAccount } from '@/lib/listingCapacity';
import { PLANS, formatPlanPrice } from '@/lib/plans';

const cards = [
  { id: 'corretor', range: '1 a 25', benefits: ['Perfil profissional', 'Contato direto e estatísticas'] },
  { id: 'imobiliaria', range: '26 a 48', benefits: ['Página com a sua marca', 'Gestão centralizada'] },
  { id: 'plus', range: '49 a 80', benefits: ['Página em destaque', '3 destaques por mês', 'Suporte prioritário'] }
] as const;

export default async function ProfessionalPlanCards({ contactHref }: { contactHref: string }) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const profile = user ? (await supabase.from('profiles').select('account_type').eq('id', user.id).maybeSingle()).data : null;
  const type = profile?.account_type;
  const limit = user && type
    ? await getAdminBrokerLimit(user.id, type).then(value => getFreeActiveLimit(type, value)).catch(() => null)
    : null;

  return (
    <div className="space-y-5 text-slate-950 dark:text-white">
      <div className="grid gap-5 lg:grid-cols-3">
        {cards.map(({ id, range, benefits }) => {
          const plan = PLANS.professional[id];
          const recommended = id === 'imobiliaria';
          const name = 'Profissional ' + plan.listingLimit;
          return (
            <article key={id} className={`relative flex flex-col rounded-3xl border bg-white p-6 shadow-sm dark:bg-slate-900 ${recommended ? 'border-green-600 ring-1 ring-green-600' : 'border-sand-200 dark:border-slate-700'}`}>
              {recommended && <span className="absolute -top-3 left-6 rounded-full bg-green-700 px-3 py-1 text-xs font-bold text-white">Recomendado</span>}
              <h3 className="text-2xl font-bold">{name}</h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Recomendado para {range} imóveis</p>
              <p className="mt-6 flex flex-wrap items-baseline gap-1">
                <strong className="text-3xl font-extrabold tracking-tight">{formatPlanPrice(plan.price)}</strong>
                <span className="text-sm text-slate-500 dark:text-slate-300">/mês</span>
              </p>
              <p className={`mt-4 rounded-xl px-3 py-3 text-center font-bold ${recommended ? 'bg-green-50 text-green-800' : 'bg-ocean-50 text-ocean-800'}`}>
                {plan.listingLimit} vagas incluídas
                <span className="mt-1 block text-sm font-medium">Vagas adicionais por {formatPlanPrice(PLANS.listing.avulsoPrice)} cada, por {PLANS.listing.avulsoDurationDays} dias.</span>
              </p>
              <ul className="my-5 flex-1 space-y-2 text-sm text-slate-700 dark:text-slate-200">
                {['Kit de divulgação profissional', plan.aiCredits + ' créditos de IA por mês', ...benefits].map(text => (
                  <li key={text} className="flex items-start gap-2"><Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />{text}</li>
                ))}
              </ul>
              {type && !isPlanAllowedForAccount(type, id) ? (
                <Link href={contactHref} className="rounded-xl border border-ocean-600 px-3 py-3 text-center text-sm font-bold text-ocean-700 hover:underline dark:text-ocean-200">
                  Consultar {name}
                </Link>
              ) : (
              <ProfessionalPlanCheckoutButton planId={id} fallbackHref={contactHref} showRepeatIcon={false} showArrow={false}
                className={`w-full rounded-xl px-3 py-3 text-sm font-bold text-white transition disabled:opacity-60 ${recommended ? 'bg-green-700 hover:bg-green-800' : 'bg-ocean-700 hover:bg-ocean-800'}`}>
                {'Assinar ' + name}
              </ProfessionalPlanCheckoutButton>
              )}
            </article>
          );
        })}
      </div>
      <div className="flex flex-col gap-3 rounded-2xl bg-sand-50 px-5 py-4 dark:bg-slate-800 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-bold">Conta gratuita</p>
          <p className="mt-1 text-sm leading-6 text-slate-700 dark:text-slate-200">
            {user ? (limit === null ? 'Confira sua cota gratuita no painel.' : 'Sua conta inclui ' + limit + ' imóveis grátis.') : (
              <>Particular · {getFreeActiveLimit('particular')} imóveis grátis &nbsp; | &nbsp; Corretor · {getFreeActiveLimit('corretor')} imóveis grátis &nbsp; | &nbsp; Imobiliária · {getFreeActiveLimit('imobiliaria')} imóveis grátis</>
            )}
          </p>
        </div>
        <Link href={user ? '/mi-cuenta' : '/login?mode=signup'} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-ocean-700 px-5 py-3 text-sm font-bold text-white hover:bg-ocean-800">
          {user ? 'Ver minha conta' : 'Começar grátis'} <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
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
