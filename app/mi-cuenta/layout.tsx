import { Suspense, type ReactNode } from 'react';
import { CreditCard, FileSpreadsheet, Globe2, Home, MessageCircle, Pencil, Sparkles } from 'lucide-react';
import MobileBrokerNavigation from '@/components/MobileBrokerNavigation';
import { hasPendingProfessionalDocuments, isPreparedAgency, isPreparedBroker } from '@/lib/adminCreatedBroker';
import { buildProfessionalProfileSlug, getPublicProfilePath, isProfessionalAccountType } from '@/lib/publicProfile';
import { hasProfessionalDocumentNotice } from '@/lib/professionalDocumentNotice.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

export default async function AccountLayout({ children }: { children: ReactNode }) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return children;

  const { data: profile } = await supabase.from('profiles')
    .select('account_type,full_name,company_name,public_slug,profile_image_url,creci').eq('id', user.id).maybeSingle();
  if (!profile) return children;
  const professional = isProfessionalAccountType(profile.account_type);
  const prepared = !professional && isPreparedBroker(user);
  let portfolio: { slug: string; display_name: string; photo_url: string | null } | null = null;
  if (!professional && !prepared) {
    try {
      const result = await createAdminClient().from('broker_portfolios')
        .select('slug,display_name,photo_url').eq('owner_id', user.id).maybeSingle();
      portfolio = result.data;
    } catch {
      return children;
    }
    if (!portfolio) return children;
  }

  const displayName = profile.company_name || portfolio?.display_name || profile.full_name || 'Corretor';
  const publicPath = getPublicProfilePath(portfolio?.slug || profile.public_slug || buildProfessionalProfileSlug(profile, user.id));
  const [{ data: balance }, { data: notifications }, pendingDocuments] = await Promise.all([
    supabase.rpc('get_ai_credit_balance'),
    supabase.rpc('get_broker_notifications', { p_limit: 0 }),
    hasProfessionalDocumentNotice(user, profile)
  ]);
  const profilePath = portfolio ? '/mi-cuenta/perfil#documentos' : '/mi-cuenta/perfil';
  const importHint = hasPendingProfessionalDocuments(user, profile.account_type)
    ? isPreparedAgency(user) ? 'Para importar, complete o CNPJ e o CRECI PJ.' : 'Para importar, complete o CPF e o CRECI.'
    : undefined;
  const menu = [
    ['Meus anúncios', '/mi-cuenta?secao=anuncios', Home, 'default'],
    ['Mensagens', '/mi-cuenta/mensagens', MessageCircle, 'default'],
    ['Minha página pública', publicPath, Globe2, 'default'],
    ['Editar perfil público', '/mi-cuenta?secao=perfil-publico', Pencil, 'default'],
    ['Importar carteira', '/mi-cuenta/importar', FileSpreadsheet, 'default'],
    [portfolio ? 'Completar perfil de corretor' : 'Dados da conta', profilePath, Pencil, 'default'],
    ['IA e créditos', '/mi-cuenta/creditos', Sparkles, 'ai'],
    ['Pagamentos', '/mi-cuenta/pagamentos', CreditCard, 'default']
  ] as const;

  return <div className="broker-account-layout">
    <Suspense fallback={null}>
      <MobileBrokerNavigation
        firstName={displayName.trim().split(/\s+/)[0] || 'Corretor'}
        photoUrl={profile.profile_image_url || portfolio?.photo_url || null}
        profilePath={profilePath}
        aiCreditBalance={Number(balance ?? 0)}
        unreadNotifications={Number(notifications?.unread ?? 0)}
        pendingDocuments={pendingDocuments}
        unreadMessages={Number(notifications?.unread_messages ?? 0)}
        menuItems={menu.filter(([, href]) => !portfolio || !['/mi-cuenta/importar', '/mi-cuenta/creditos', '/mi-cuenta?secao=perfil-publico'].includes(href))
          .map(([label, href, Icon, kind]) => ({ label, href, kind, hint: href === '/mi-cuenta/importar' ? importHint : undefined, icon: <Icon aria-hidden="true" className="h-5 w-5 shrink-0" /> }))}
      />
    </Suspense>
    {children}
  </div>;
}
