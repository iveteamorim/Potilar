import type { Metadata } from 'next';
import { Suspense } from 'react';
import AuthForm from '@/components/AuthForm';

export const metadata: Metadata = {
  title: 'Entrar | Potilar',
  description: 'Acesse sua conta para salvar favoritos, criar alertas e publicar anúncios na Potilar.'
};

export default function LoginPage() {
  return (
    <div className="flex flex-1 flex-col bg-[#EAF3FF] dark:bg-slate-950 desktop:bg-white">
    <main className="bg-[#EAF3FF] px-4 py-4 dark:bg-slate-950 sm:px-6 sm:py-8 desktop:bg-white desktop:px-8 desktop:py-14">
      <div className="mx-auto grid max-w-6xl items-start gap-5 desktop:grid-cols-[0.9fr_1.1fr] desktop:gap-10">
        <Suspense fallback={<div className="glass-card col-span-full h-80 animate-pulse p-6" />}>
          <AuthForm />
        </Suspense>
      </div>
    </main>
    </div>
  );
}
