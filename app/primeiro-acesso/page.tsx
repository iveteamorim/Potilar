import { cookies } from 'next/headers';
import type { Metadata } from 'next';
import FirstAccessForm from './FirstAccessForm';

export const metadata: Metadata = {
  title: 'Primeiro acesso | PotiLar',
  referrer: 'no-referrer',
  robots: { index: false, follow: false }
};

export default function FirstAccessPage({ searchParams }: { searchParams?: { estado?: string } }) {
  return <main className="section-padding">
    <section className="glass-card mx-auto max-w-xl space-y-4 p-6 sm:p-8">
      <h1 className="text-2xl font-semibold">Primeiro acesso &agrave; PotiLar</h1>
      {searchParams?.estado === 'admin' && <p role="alert">Abra o link em uma janela privativa fora da sess&atilde;o de Admin.</p>}
      {searchParams?.estado === 'tente-novamente' && <p role="alert">N&atilde;o foi poss&iacute;vel iniciar a sess&atilde;o. Tente novamente com este link.</p>}
      {searchParams?.estado !== 'admin' && <FirstAccessForm initialToken={cookies().get('potilar-primeiro-acesso')?.value ?? null} invalid={searchParams?.estado === 'invalido'} />}
    </section>
  </main>;
}
