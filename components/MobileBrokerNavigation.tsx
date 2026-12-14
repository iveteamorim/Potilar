'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Bell, Home, LayoutGrid, Mail, Menu, MessageCircle, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

export default function MobileBrokerNavigation({ firstName, photoUrl, profilePath, menuItems, aiCreditBalance, unreadNotifications, pendingDocuments, pendingXml, unreadMessages }: {
  firstName: string;
  photoUrl: string | null;
  profilePath: string;
  menuItems: { label: string; href: string; kind: 'default' | 'ai'; icon: ReactNode; hint?: string }[];
  aiCreditBalance: number;
  unreadNotifications: number;
  pendingDocuments: boolean;
  pendingXml: boolean;
  unreadMessages: number;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const navigationRef = useRef<HTMLDivElement>(null);
  const showNavigation = !pathname.startsWith('/mi-cuenta/configurar-acesso')
    && !pathname.startsWith('/mi-cuenta/demo') && !searchParams.has('vitrine');

  useEffect(() => {
    if (pathname === '/mi-cuenta' && !searchParams.has('secao') && window.location.hash === '#anuncios') {
      const params = new URLSearchParams(searchParams.toString());
      params.set('secao', 'anuncios');
      router.replace('/mi-cuenta?' + params.toString());
    }
  }, [pathname, router, searchParams]);

  useEffect(() => {
    const navigation = navigationRef.current;
    const viewport = window.visualViewport;
    if (!navigation || !viewport) return;

    const bar = navigation.querySelector('nav');
    if (!bar) return;

    let appliedBottom = 0;
    let frame = 0;

    function updateViewport() {
      if (!navigation || !viewport || !bar) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const naturalBottom = bar.getBoundingClientRect().bottom + appliedBottom;
        const visibleBottom = viewport.offsetTop + viewport.height;
        appliedBottom = viewport.scale === 1 ? Math.max(0, Math.round(naturalBottom - visibleBottom)) : 0;
        navigation.style.setProperty('--broker-viewport-bottom', appliedBottom + 'px');
      });
    }

    updateViewport();
    viewport.addEventListener('resize', updateViewport);
    viewport.addEventListener('scroll', updateViewport);
    window.addEventListener('resize', updateViewport);
    return () => {
      cancelAnimationFrame(frame);
      navigation.style.removeProperty('--broker-viewport-bottom');
      viewport.removeEventListener('resize', updateViewport);
      viewport.removeEventListener('scroll', updateViewport);
      window.removeEventListener('resize', updateViewport);
    };
  }, [showNavigation]);

  const [menuOpen, setMenuOpen] = useState(false);
  const [counts, setCounts] = useState({ notifications: unreadNotifications, messages: unreadMessages });
  useEffect(() => {
    const supabase = createClient();
    let active = true;
    async function refreshCounts() {
      if (document.visibilityState !== 'visible') return;
      const { data, error } = await supabase.rpc('get_broker_notifications', { p_limit: 0 });
      if (active && !error && data) {
        setCounts({ notifications: Number(data.unread ?? 0), messages: Number(data.unread_messages ?? 0) });
      }
    }
    const interval = window.setInterval(refreshCounts, 20000);
    window.addEventListener('focus', refreshCounts);
    void refreshCounts();
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshCounts);
    };
  }, [pathname, searchParams, counts.notifications, unreadMessages]);
  const notificationCount = counts.notifications + Number(pendingDocuments) + Number(pendingXml);
  const section = searchParams.get('secao');
  const overview = pathname === '/mi-cuenta' && !section;
  const listingSection = (pathname === '/mi-cuenta' && section === 'anuncios') || pathname.startsWith('/mi-cuenta/editar/');
  if (!showNavigation) return null;

  async function logout() {
    await createClient().auth.signOut();
    setMenuOpen(false);
    router.push('/');
    router.refresh();
  }

  return (
    <div ref={navigationRef} data-mobile-broker-home className="bg-[#F6F4F0] text-[#0B1B4A] desktop:hidden">
      <header className="flex items-center justify-between px-5 pb-2 pt-[max(1rem,env(safe-area-inset-top))]">
        <Link href="/" className="inline-flex items-baseline leading-none" aria-label="Potilar">
          <span className="text-[1.65rem] font-black tracking-[-0.04em]" style={{ color: '#07194A' }}>
            Poti
          </span>
          <span className="text-[1.65rem] font-black tracking-[-0.04em]" style={{ color: '#44B536' }}>
            Lar
          </span>
        </Link>
        <div className="flex items-center gap-3">
          <Link href="/mi-cuenta/notificacoes" className="relative grid h-11 w-11 place-items-center"
            aria-label={notificationCount ? 'Notificações: ' + notificationCount + ' não lidas' : 'Notificações'}>
            <Bell className="h-6 w-6" aria-hidden="true" />
            {notificationCount > 0 && (
              <span aria-hidden="true" className="absolute right-0 top-0 rounded-full bg-red-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
                {notificationCount > 99 ? '99+' : notificationCount}
              </span>
            )}
          </Link>
          <Link href={profilePath} aria-label="Meu perfil" className="block h-10 w-10 overflow-hidden rounded-full bg-[#E7E2D8]">
            {photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photoUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-sm font-bold">{(firstName[0] ?? 'P').toUpperCase()}</span>
            )}
          </Link>
        </div>
      </header>

      <nav aria-label="Navegação da conta" className="fixed inset-x-0 bottom-[var(--broker-viewport-bottom,0px)] z-30 border-t border-slate-200 bg-white px-2 pb-[calc(0.4rem+env(safe-area-inset-bottom))] pt-2">
        <div className="mx-auto grid max-w-lg grid-cols-4 text-center text-[clamp(0.625rem,3vw,0.6875rem)] font-semibold text-slate-500">
          <Link href="/mi-cuenta" className={`flex min-w-0 min-h-11 flex-col items-center justify-center gap-1 rounded-2xl py-2 ${overview ? 'bg-[#EAF3FF] text-[#07194A]' : ''}`} aria-current={overview ? 'page' : undefined}>
            <Home className="h-5 w-5" />
            Início
          </Link>
          <Link href="/mi-cuenta?secao=anuncios" className={`flex min-h-11 flex-col items-center justify-center gap-1 rounded-2xl py-2 ${listingSection ? 'bg-[#EAF3FF] text-[#07194A]' : ''}`} aria-current={listingSection ? 'page' : undefined}>
            <LayoutGrid className="h-5 w-5" />
            Anúncios
          </Link>
          <Link href="/mi-cuenta/mensagens" className="flex min-h-11 flex-col items-center justify-center gap-1 py-2"
            aria-label={counts.messages ? 'Mensagens: ' + counts.messages + ' não lidas' : 'Mensagens'}>
            <span className="relative">
              <MessageCircle className="h-5 w-5" aria-hidden="true" />
              {counts.messages > 0 && (
                <span aria-hidden="true" className="absolute -right-3 -top-2 rounded-full bg-red-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {counts.messages > 99 ? '99+' : counts.messages}
                </span>
              )}
            </span>
            Mensagens
          </Link>
          <button type="button" onClick={() => setMenuOpen(true)} className="flex min-h-11 flex-col items-center justify-center gap-1 py-2">
            <Menu className="h-5 w-5" />
            Menu
          </button>
        </div>
      </nav>

      {menuOpen ? (
        <div className="fixed inset-x-0 top-0 bottom-[var(--broker-viewport-bottom,0px)] z-40 desktop:hidden">
          <button type="button" aria-label="Fechar menu" className="absolute inset-0 bg-[#07194A]/40" onClick={() => setMenuOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[min(85dvh,100%)] overflow-y-auto overscroll-contain rounded-t-3xl bg-white px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-lg font-bold">Menu</p>
              <button type="button" aria-label="Fechar" onClick={() => setMenuOpen(false)} className="rounded-full p-2">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid gap-1">
              {menuItems.map(({ label, href, kind, icon, hint }) => (
                <Link key={href} href={href} onClick={() => setMenuOpen(false)}
                  className={`flex min-h-11 items-center gap-3 rounded-xl px-2 py-2 text-base font-semibold ${kind === 'ai' ? 'bg-ocean-50 text-ocean-800' : ''}`}>
                  {icon}
                  <span className="min-w-0 flex-1">
                    {label}
                    {hint && <span className="mt-0.5 block text-xs font-normal text-slate-600">{hint}</span>}
                  </span>
                  {kind === 'ai' && <span className="rounded-full bg-white px-2 text-sm">{aiCreditBalance}</span>}
                </Link>
              ))}
              <a href="mailto:contato@potilar.com.br?subject=Ajuda%20com%20minha%20conta%20PotiLar"
                className="flex min-h-11 items-center gap-3 rounded-xl px-2 py-2 text-base font-semibold">
                <Mail className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>Fale com a PotiLar</span>
              </a>
              <button type="button" onClick={logout} className="rounded-xl px-2 py-3 text-left text-base font-semibold">
                Sair
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
