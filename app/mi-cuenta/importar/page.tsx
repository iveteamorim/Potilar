import { hasPendingProfessionalDocuments } from '@/lib/adminCreatedBroker';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, FileSpreadsheet, Globe2, Link2, Upload } from 'lucide-react';
import { notFound } from 'next/navigation';
import { requireBrokerAdmin } from '@/lib/brokerPortfolio.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { importPendingBrokerCsv } from '@/app/admin/vitrines/actions';
import { createClient } from '@/lib/supabase/server';
import { importListingsFromCsv, importListingsFromPortal, importListingsFromXml } from './actions';
import { SpreadsheetImportForm } from './SpreadsheetImportForm';

export const metadata: Metadata = {
  title: 'Importar carteira | Potilar'
};

const methods = [
  { id: 'xml', title: 'Link XML', Icon: Link2 },
  { id: 'planilha', title: 'Planilha ou CSV', Icon: FileSpreadsheet },
  { id: 'portal', title: 'Link de outro portal', Icon: Globe2 }
] as const;

function getErrorMessage(error?: string, limit?: string, available?: string) {
  if (!error) return null;
  if (error === 'launch_import') return 'N\u00e3o foi poss\u00edvel enviar o lote para revis\u00e3o. Tente novamente.';
  if (error === 'launch_no_rows') return 'Nenhum im\u00f3vel novo foi importado. As fichas j\u00e1 existem ou o cupo de 20 foi usado.';
  if (error === 'plan_required') return 'A importacao respeita o mesmo limite de imoveis ativos da publicacao manual.';
  if (error === 'import_limit') {
    const limitText = limit ? `Seu limite atual e de ${limit} imoveis ativos.` : 'Voce atingiu o limite de imoveis ativos.';
    const availableText = available === '0' ? ' Nao ha vagas gratis disponiveis. Nao criamos cobrancas automaticas na importacao.' : available ? ` Voce ainda pode importar ${available} anuncio(s) agora.` : '';
    return `${limitText}${availableText}`;
  }
  if (error === 'xml_url') return 'Informe uma URL XML publica e valida.';
  if (error === 'xml_fetch') return 'Nao conseguimos acessar essa URL XML. Verifique se o link esta publico e tente novamente.';
  if (error === 'xml_empty') return 'Nao encontramos imoveis reconheciveis nesse XML. Confirme se o feed contem anuncios ativos.';
  if (error === 'portal_url') return 'Informe uma URL publica valida de um portal compativel.';
  if (error === 'portal_fetch') return 'Nao conseguimos acessar esse portal automaticamente. Alguns portais bloqueiam leitura externa; neste caso use XML ou planilha.';
  if (error === 'portal_empty') return 'O portal abriu, mas nao trouxe dados suficientes para importar com seguranca. O melhor caminho e usar XML ou planilha.';
  if (error === 'empty') return 'Nao encontramos linhas validas na planilha. Verifique cabecalho, separadores e campos obrigatorios.';
  return 'Nao foi possivel importar. Revise os dados ou tente importar menos anuncios por vez.';
}

export default async function ImportarPage({
  searchParams
}: {
  searchParams?: { available?: string; error?: string; limit?: string; skipped?: string; success?: string; request?: string; source?: string; vitrine?: string; imported?: string; importError?: string };
}) {
  const slug = searchParams?.vitrine;
  let pendingBrokerName: string | null = null;
  if (slug) {
    await requireBrokerAdmin();
    const { data, error } = await createAdminClient().from('broker_portfolios')
      .select('display_name').eq('slug', slug).is('owner_id', null).maybeSingle();
    if (error || !data) notFound();
    pendingBrokerName = data.display_name;
  } else {
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) redirect('/login?next=/mi-cuenta/importar');

  const { data: profile } = await supabase
    .from('profiles')
    .select('account_type,professional_plan')
    .eq('id', user.id)
    .single();

  if (hasPendingProfessionalDocuments(user, profile?.account_type)) redirect('/mi-cuenta/perfil#documentos');
  if (!profile || !['corretor', 'imobiliaria'].includes(profile.account_type)) {
    redirect('/mi-cuenta');
  }
  }

  const errorMessage = getErrorMessage(searchParams?.error, searchParams?.limit, searchParams?.available);
  const portalImportNeedsFallback = searchParams?.error === 'portal_fetch' || searchParams?.error === 'portal_empty';

  const requestedMethod = searchParams?.source ??
    (searchParams?.error?.startsWith('portal_') ? 'portal' : searchParams?.error === 'empty' || searchParams?.success ? 'planilha' : 'xml');
  const method = slug ? 'planilha' : methods.find((item) => item.id === requestedMethod)?.id ?? 'xml';
  const isPortal = method === 'portal';

  return (
    <main className="section-padding">
      <div className="mx-auto max-w-4xl space-y-6">
        <Link href={slug ? '/mi-cuenta?vitrine=' + encodeURIComponent(slug) : '/mi-cuenta'} className="inline-flex items-center gap-2 text-sm font-semibold text-ocean-700 dark:text-ocean-200">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Voltar para minha conta
        </Link>

        <header className="text-center">
          <h1 className="text-3xl font-bold text-slate-950 dark:text-white sm:text-4xl">Importar carteira</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Revise os im&oacute;veis importados antes de publicar.</p>
        </header>

        {pendingBrokerName && <p className="text-center text-sm font-semibold text-ocean-700">Modo administrador &middot; {pendingBrokerName}</p>}
        {!slug && <nav aria-label="M&eacute;todos de importa&ccedil;&atilde;o" className="grid grid-cols-3 divide-x divide-sand-200 overflow-hidden rounded-xl border border-sand-200 dark:divide-slate-700 dark:border-slate-700">
          {methods.map(({ id, title, Icon }) => (
            <Link key={id} href={id === 'xml' ? '/mi-cuenta/importar' : '/mi-cuenta/importar?source=' + id}
              aria-current={method === id ? 'page' : undefined}
              className={'flex min-h-11 items-center justify-center gap-1.5 px-2 py-2 text-center text-xs font-semibold transition sm:gap-2 sm:text-sm ' +
                (method === id ? 'bg-ocean-100 text-ocean-800 dark:bg-ocean-950 dark:text-ocean-100' : 'bg-white text-slate-700 hover:bg-sand-50 dark:bg-slate-900 dark:text-slate-200')}
            >
              <Icon className="hidden h-4 w-4 shrink-0 sm:block" aria-hidden="true" />
              {title}
            </Link>
          ))}
        </nav>}

            {searchParams?.success && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
                {searchParams.success} anuncios importados por {searchParams.source === 'xml' ? 'XML' : searchParams.source === 'portal' ? 'portal' : 'planilha'} e enviados para revisao.
                {searchParams.skipped && Number(searchParams.skipped) > 0
                  ? ` Os ${searchParams.skipped} restantes ficaram de fora por duplicidade ou pelo limite de importação. Nenhuma cobranca foi criada.`
                  : ''}
              </div>
            )}

            {searchParams?.request && (
              <div className="rounded-2xl border border-ocean-200 bg-ocean-50 px-4 py-3 text-sm font-semibold text-ocean-800">
                Recebemos sua solicitacao. A equipe Potilar vai verificar a importacao.
              </div>
            )}

            {errorMessage && (
              <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                {errorMessage}
              </div>
            )}

            {portalImportNeedsFallback && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm leading-6 text-amber-900">
                <p className="font-semibold">Importacao por portal pode depender do site de origem.</p>
                <p className="mt-1">
                  Para uma carga mais rapida e confiavel, solicite ao seu CRM ou portal a URL do XML, ou exporte os anuncios em Excel/CSV e cole na area de planilha.
                </p>
              </div>
            )}


        {slug && searchParams?.importError && <p role="alert" className="text-sm text-red-700">N&atilde;o foi poss&iacute;vel importar. Confira a planilha e tente novamente.</p>}
        {slug && searchParams?.imported !== undefined && <p role="status" className="text-sm text-emerald-700">{Number(searchParams.imported) || 0} im&oacute;veis adicionados aos rascunhos.</p>}
        <section className="rounded-xl border border-sand-200 bg-white p-4 sm:p-5 dark:border-slate-700 dark:bg-slate-900">
          {method === 'planilha' ? (
            <SpreadsheetImportForm action={slug ? importPendingBrokerCsv.bind(null, slug) : importListingsFromCsv} />
          ) : (
            <form action={isPortal ? importListingsFromPortal : importListingsFromXml} className="space-y-3">
              <div>
                <label htmlFor="import-url" className="font-semibold text-slate-950 dark:text-white">{isPortal ? 'Link da página' : 'URL do XML'}</label>
                <p id="import-url-help" className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  {isPortal ? 'Cole o link público do seu catálogo em outro portal.' : 'Use o link gerado pelo seu site ou CRM.'}
                </p>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row">
                <input id="import-url" name={isPortal ? 'url' : 'xml_url'} type="url" required aria-describedby="import-url-help"
                  placeholder={isPortal ? 'https://www.portalimobiliario.com.br/seu-perfil' : 'https://seusite.com.br/imoveis.xml'}
                  className="min-h-11 min-w-0 flex-1 rounded-xl border border-sand-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
                <button type="submit" className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-ocean-700 px-4 text-sm font-semibold text-white hover:bg-ocean-800">
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  {isPortal ? 'Verificar e importar' : 'Importar XML'}
                </button>
              </div>
            </form>
          )}
        </section>

        {!slug && <p className="text-center text-sm">
          <Link href="/anunciar" className="font-medium text-ocean-700 underline dark:text-ocean-200">Cadastrar um im&oacute;vel manualmente</Link>
        </p>}
      </div>
    </main>
  );
}
