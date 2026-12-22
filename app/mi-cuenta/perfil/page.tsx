import { initialContactMethods } from '@/lib/contactPhone';
import { ownerPages } from '@/lib/ownerPages.server';
import { publicContactEmail } from '@/lib/publicContactEmail';
import { getProfessionalPlan, formatPlanPrice } from '@/lib/plans';
import { isAdminCreatedBroker } from '@/lib/adminCreatedBroker';
import { isPortfolioManagerEmail } from '@/lib/portfolioManagerEmail';
import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { cancelProfessionalSubscription, requestAccountDeletion } from '../actions';
import { redirect } from 'next/navigation';
import AccountTabs from '@/components/AccountTabs';
import ProfileEditorForm from '@/components/ProfileEditorForm';
import { createAdminClient } from '@/lib/supabase/admin';
import { saveProfessionalCredentials } from './actions';
import { createClient } from '@/lib/supabase/server';
import { buildProfessionalProfileSlug, getPublicProfilePath, isProfessionalAccountType } from '@/lib/publicProfile';

export default async function PerfilPublicoPage({ searchParams }: { searchParams?: { documentos?: string; assinatura?: string } }) {
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) redirect('/login?next=/mi-cuenta/perfil');

  let { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('full_name,company_name,bio,public_slug,account_type,phone,creci,creci_verified')
    .eq('id', user.id)
    .single();

  if (profileError) {
    const fallback = await supabase
      .from('profiles')
      .select('full_name,company_name,bio,public_slug,account_type,phone,creci')
      .eq('id', user.id)
      .single();
    profile = fallback.data ? { ...fallback.data, creci_verified: false } : null;
  }

  if (profile && isProfessionalAccountType(profile.account_type) && !profile.public_slug) {
    const generatedSlug = buildProfessionalProfileSlug(profile, user.id);
    const { error: profileSlugError } = await supabase
      .from('profiles')
      .update({
        public_slug: generatedSlug,
        company_name: profile.account_type === 'imobiliaria' ? profile.company_name || profile.full_name || null : profile.company_name || null
      })
      .eq('id', user.id);

    if (!profileSlugError) {
      profile = { ...profile, public_slug: generatedSlug };
    }
  }

  const publicSlug = profile?.public_slug || buildProfessionalProfileSlug(profile ?? {}, user.id);
  const isProfessional = isProfessionalAccountType(profile?.account_type);
  let portfolio: { slug: string; creci: string | null } | null = null;
  let document = '';
  try {
    const admin = createAdminClient();
    if (profile?.account_type === 'particular') {
      const result = await admin.from('broker_portfolios').select('slug,creci')
        .eq('owner_id', user.id).maybeSingle();
      portfolio = result.data;
    }
    if (isProfessional || portfolio) {
      const { data } = await admin.from('profiles').select('advertiser_document')
        .eq('id', user.id).maybeSingle();
      document = data?.advertiser_document ?? '';
    }
  } catch {
    // The document is only retrieved for the authenticated profile.
  }
  const savedMethods = user.user_metadata?.listing_contact_methods;
  const previousContacts = savedMethods == null && profile?.phone
    ? await ownerPages((from, to) => supabase.from('listings')
        .select('contact_methods,contact_whatsapp,contact_phone')
        .eq('owner_id', user.id).in('status', ['approved', 'pending'])
        .order('id').range(from, to)).catch(() => [])
    : [];
  const initialMethods = initialContactMethods(savedMethods, profile?.phone ?? null, previousContacts);
  const creci = profile?.creci || portfolio?.creci || '';
  const hideEmail = isAdminCreatedBroker(user) || isPortfolioManagerEmail(user.email);
  const isAgency = profile?.account_type === 'imobiliaria';
  const documentLabel = isAgency ? 'CNPJ' : 'CPF';
  const creciLabel = isAgency ? 'CRECI PJ' : 'CRECI';

  const {data:sub,error:subError} = await supabase.from('professional_plan_subscriptions')
    .select('provider_subscription_id,status,plan_id,current_period_ends_at,price')
    .eq('user_id',user.id).eq('provider','mercadopago').maybeSingle();
  const plan = getProfessionalPlan(sub?.plan_id);
  const end = sub?.current_period_ends_at && Date.parse(sub.current_period_ends_at) > Date.now()
    ? new Date(sub.current_period_ends_at).toLocaleString('pt-BR',{timeZone:'America/Fortaleza',dateStyle:'short',timeStyle:'short'}) : null;
  const professionalFields = (isProfessional || portfolio) && (
    <form id="documentos" action={saveProfessionalCredentials} noValidate className="glass-card space-y-3 p-6">
    <h2 className="text-sm font-semibold">Dados profissionais</h2>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block text-sm font-semibold">
        {documentLabel}
        {!document && searchParams?.documentos === 'invalidos' && <span className="ml-2 text-xs text-red-700 dark:text-red-300">Atenção: preencha</span>}
        <input name="document" defaultValue={document} inputMode="numeric" autoComplete="off"
          required maxLength={18} className="mt-2 w-full rounded-2xl border border-sand-200 bg-white px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-900" />
      </label>
      <label className="block text-sm font-semibold">
        {creciLabel}
        {!creci && searchParams?.documentos === 'invalidos' && <span className="ml-2 text-xs text-red-700 dark:text-red-300">Atenção: preencha</span>}
        <input name="creci" defaultValue={creci} required minLength={3} maxLength={40}
          className="mt-2 w-full rounded-2xl border border-sand-200 bg-white px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-900" />
        {creci && <span className="mt-1 block text-xs text-slate-500">
          {profile?.creci_verified ? 'CRECI verificado pela Potilar.' : 'CRECI informado, aguardando verificação.'}
        </span>}
      </label>
    </div>
    {searchParams?.documentos === 'invalidos' && <p role="alert" className="text-sm text-red-700">Confira o {documentLabel} e o {creciLabel}.</p>}
    {searchParams?.documentos === 'salvos' && <p role="status" className="text-sm text-green-700">Dados profissionais salvos.</p>}
    <button type="submit" form="documentos" className="rounded-xl border border-ocean-200 px-4 py-2 text-sm font-semibold text-ocean-800 dark:border-ocean-900 dark:text-ocean-200">Salvar dados profissionais</button>
  </form>
  );

  return (
    <main className="section-padding">
      <div className="mx-auto max-w-6xl space-y-6">
        {(isProfessional || portfolio) && <Link href="/mi-cuenta" className="inline-flex text-sm font-semibold text-ocean-700 dark:text-ocean-200">Voltar ao painel</Link>}
        <div>
          <h1 className="text-3xl font-semibold text-slate-900 dark:text-white">Dados da conta</h1>
          {profile?.public_slug && (
            <p className="mt-3 text-sm font-semibold text-ocean-700">
              Sua página:{' '}
              <Link href={getPublicProfilePath(profile.public_slug)} className="break-all underline">
                {getPublicProfilePath(profile.public_slug)}
              </Link>
            </p>
          )}
        </div>
        {!isProfessional && !portfolio && <div className="broker-legacy-credit-tabs"><AccountTabs active="perfil" /></div>}
        <ProfileEditorForm
          subscription={(isProfessional || sub || portfolio) && <section id="assinatura" className="scroll-mt-24 space-y-3 rounded-2xl border border-ocean-200 p-5 text-sm">
          <h2 className="text-xl font-semibold">Minha assinatura</h2>
          {subError ? <p role="alert">Não foi possível consultar a assinatura. Tente novamente.</p> :
            !sub || !plan ? <Link href="/planos#planos" className="underline">Ver planos mensais</Link> : <>
            <p className="font-semibold">Profissional {plan.listingLimit} · {formatPlanPrice(Number(sub.price),{perMonth:true})}</p>
            {sub.status === 'cancelled' ? <p role="status">Renovação cancelada. Não haverá novas cobranças.{end && ' Benefícios até '+end+' (RN).'}</p> :
              <p>{sub.status === 'pending' && 'Aguardando confirmação do pagamento. '}Cobrança mensal automática. Sem fidelidade. Cancele quando quiser.</p>}
            {end && sub.status !== 'cancelled' && <p>Período pago até {end} (RN).</p>}
            <p>Ao cancelar, você mantém os benefícios até o fim do período pago. Depois, sua conta profissional volta à cota gratuita. Anúncios excedentes ficam pausados, sem exclusão.</p>
            {searchParams?.assinatura === 'confirm' && <p role="alert">Digite CANCELAR para confirmar.</p>}
            {searchParams?.assinatura === 'error' && <p role="alert">Não foi possível confirmar o cancelamento. Verifique a assinatura no Mercado Pago e tente novamente.</p>}
            {searchParams?.assinatura === 'sync' && <p role="alert">O Mercado Pago confirmou o cancelamento. Atualize a página e tente novamente se o status não mudar.</p>}
            {sub.status !== 'cancelled' && sub.provider_subscription_id && <details>
              <summary className="cursor-pointer font-semibold text-red-700">Cancelar assinatura</summary>
              <form action={cancelProfessionalSubscription} className="mt-3 flex flex-wrap items-end gap-3">
                <input type="hidden" name="subscription" value={sub.provider_subscription_id}/>
                <label>Digite CANCELAR para confirmar
                  <input required name="confirmation" autoComplete="off" className="mt-1 block h-11 rounded-xl border px-3 dark:bg-slate-950"/>
                </label>
                <button className="h-11 rounded-xl bg-red-700 px-4 font-semibold text-white">Confirmar cancelamento</button>
              </form>
            </details>}
          </>}
        </section>}
          fullName={profile?.full_name ?? ''}
          contactEmail={publicContactEmail(user.user_metadata?.public_listing_email)}
          initialMethods={initialMethods}
          email={hideEmail ? undefined : user.email ?? ''}
          phone={profile?.phone ?? ''}
          publicSlug={publicSlug}
          accountType={isAgency ? 'imobiliaria' : profile?.account_type ?? 'particular'}
          userId={user.id}
          professionalFields={professionalFields}
        />
        {(isProfessional || portfolio) && <section id="zona-risco" className="border border-red-200 bg-white p-5 shadow-sm dark:border-red-900 dark:bg-slate-900">
          <div className="flex items-start gap-3">
            <span className="rounded-2xl bg-red-50 p-3 text-red-700 dark:bg-red-950/40 dark:text-red-200">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-xl font-semibold text-slate-950 dark:text-white">Zona de risco</h3>
              <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
                Ações sensíveis da conta profissional. Use apenas quando tiver certeza.
              </p>
            </div>
          </div>

          <div className="mt-5">
            <form action={requestAccountDeletion} className="border border-red-100 bg-red-50/60 p-4 dark:border-red-900 dark:bg-red-950/20">
              <h4 className="font-semibold text-red-800 dark:text-red-100">Eliminar conta pública</h4>
              <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                Retira a página profissional do ar e pausa seus anúncios. Para confirmar, escreva EXCLUIR.
              </p>
              <input
                name="confirmation"
                placeholder="EXCLUIR"
                className="mt-4 h-11 w-full border border-red-200 bg-white px-3 text-sm font-semibold dark:border-red-900 dark:bg-slate-950"
              />
              <button type="submit" className="mt-3 inline-flex h-11 w-full items-center justify-center rounded-xl border border-red-300 bg-white px-4 text-sm font-semibold text-red-700 dark:border-red-900 dark:bg-slate-950 dark:text-red-200">
                Eliminar conta pública
              </button>
            </form>
          </div>
        </section>}
      </div>
    </main>
  );
}
