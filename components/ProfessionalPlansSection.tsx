import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import ProfessionalPlanCards from './ProfessionalPlanCards';

export default function ProfessionalPlansSection({ id }: { id: string }) {
  const contactHref = '/contato';
  return (
    <section id={id} className="scroll-mt-24 bg-white dark:bg-slate-950">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.22em] text-ocean-600">Planos profissionais</p>
          <h2 className="mt-4 text-3xl font-semibold text-slate-950 dark:text-white">
            Escolha o plano pelo tamanho da sua carteira.
          </h2>
        </div>
        <div className="flex shrink-0 flex-col items-center gap-3 sm:flex-row md:flex-col lg:flex-row">
          <Link href={contactHref} className="text-sm font-semibold text-ocean-800 hover:underline dark:text-ocean-200">
            Falar com a PotiLar
          </Link>
          <Link href="/login?mode=signup" className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-ocean-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-ocean-800 sm:w-auto">
            Começar grátis
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="mt-8">
        <ProfessionalPlanCards contactHref={contactHref} />
      </div>
    </section>
  );
}
