'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Footer from './Footer';
import Logo from './Logo';

function ShortFooter() {
  return (
    <footer className="border-t border-sand-200 bg-white/80 px-4 py-6 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Logo />
        <nav className="flex flex-wrap gap-x-5 gap-y-2 font-semibold text-ocean-800 dark:text-ocean-200" aria-label="Rodapé">
          <Link href="/imoveis">Imóveis</Link>
          <Link href="/planos">Planos</Link>
          <Link href="/contato">Contato</Link>
          <Link href="/faq">FAQ</Link>
        </nav>
        <span className="text-xs text-slate-500">© 2026 Potilar</span>
      </div>
    </footer>
  );
}

export default function RouteFooter() {
  const pathname = usePathname();

  const account = pathname === '/mi-cuenta' || pathname.startsWith('/mi-cuenta/');
  if (account || pathname === '/admin' || pathname.startsWith('/admin/')) {
    return (
      <footer className={'border-t border-sand-200 px-3 py-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300 print:hidden' +
        (account ? ' mb-[calc(5rem+env(safe-area-inset-bottom))] desktop:mb-0' : '')}>
        <nav aria-label="Rodapé" className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
          <span>© {new Date().getFullYear()} PotiLar</span>
          <span aria-hidden="true">·</span>
          <Link className="py-1 hover:underline" href="/privacidade">Privacidade</Link>
          <span aria-hidden="true">·</span>
          <Link className="py-1 hover:underline" href="/termos-de-uso">Termos de Uso</Link>
          <span aria-hidden="true">·</span>
          <Link className="py-1 hover:underline" href="/faq">Ajuda</Link>
        </nav>
      </footer>
    );
  }

  if (/^\/(anunciante|vitrine|imoveis)\/[^/]+$/.test(pathname)) {
    return (
      <>
        <footer className="border-t border-sand-200 bg-white px-4 py-4 dark:border-slate-800 dark:bg-slate-950 desktop:hidden">
          <nav aria-label="Rodapé" className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm font-semibold text-ocean-800 dark:text-ocean-200">
            <Link href="/contato">Contato</Link>
            <Link href="/termos-de-uso">Termos</Link>
            <Link href="/privacidade">Privacidade</Link>
          </nav>
        </footer>
        <Footer className="hidden desktop:block" />
      </>
    );
  }

  if (pathname === '/login') {
    return (
      <footer className="border-t border-transparent bg-[#EAF3FF] px-4 py-4 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 desktop:border-sand-200 desktop:bg-white/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-4 gap-y-2">
          <span>Potilar &copy; 2026</span>
          <Link href="/termos-de-uso" className="font-semibold text-ocean-700">
            Termos
          </Link>
          <Link href="/privacidade" className="font-semibold text-ocean-700">
            Privacidade
          </Link>
        </div>
      </footer>
    );
  }

  if (pathname === '/imobiliarias' || pathname === '/planos' || pathname === '/contato' || pathname === '/faq') {
    return (
      <>
        <Footer className="desktop:hidden" />
        <div className="hidden desktop:block"><ShortFooter /></div>
      </>
    );
  }

  const lightMobileFooter = pathname === '/' || pathname === '/anunciar' || pathname === '/imoveis';

  return <Footer className={lightMobileFooter ? 'max-desktop:border-transparent max-desktop:bg-[#EAF3FF]' : ''} />;
}
