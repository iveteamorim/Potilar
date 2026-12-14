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
        <Link href={contactHref} className="inline-flex items-center gap-2 text-sm font-semibold text-ocean-800 dark:text-ocean-200">
          Falar com a Potilar
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="mt-8">
        <ProfessionalPlanCards contactHref={contactHref} />
      </div>
    </section>
  );
}
