import {feedSummary} from '@/lib/crmSync.server';
import { hasAdminImportAccess, readAdminReturnSession } from '@/lib/adminReturnSession';
import { getListingCapacitySnapshot } from '@/lib/listingCapacity.server';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, FileSpreadsheet, Globe2, Link2, Upload } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { manageXml, importListingsFromCsv, importListingsFromPortal, importListingsFromXml } from './actions';
import { SpreadsheetImportForm } from './SpreadsheetImportForm';

export const metadata: Metadata = {
  title: 'Importar carteira | Potilar'
};

const methods = [
  { id: 'xml', title: 'Link XML', Icon: Link2 },
  { id: 'planilha', title: 'Planilha', Icon: FileSpreadsheet },
  { id: 'portal', title: 'Link de outro portal', Icon: Globe2 }
] as const;

function getErrorMessage(error?: string, limit?: string, available?: string) {
  if (error === 'duplicates') return 'Nenhum imóvel novo. Os registros já constam na carteira.';
  if (error === 'csv') return 'Confira as colunas, os dados e o limite de 120 imóveis por vez.';
  if (!error) return null;
  if (error === 'launch_import') return 'N\u00e3o foi poss\u00edvel enviar o lote para revis\u00e3o. Tente novamente.';
  if (error === 'launch_no_rows') return 'Nenhum im\u00f3vel novo foi importado. As fichas j\u00e1 existem ou o cupo de 20 foi usado.';
  if (error === 'plan_required') return 'A importacao respeita o mesmo limite de imoveis ativos da publicacao manual.';
  if (error === 'import_limit') {
    const limitText = limit ? `Seu limite atual e de ${limit} imoveis ativos.` : 'Voce atingiu o limite de imoveis ativos.';
    const availableText = available === '0' ? ' Nao ha vagas gratis disponiveis. Nao criamos cobrancas automaticas na importacao.' : available ? ` Voce ainda pode importar ${available} anuncio(s) agora.` : '';
    return `${limitText}${availableText}`;
  }
  if(error==='xml_busy') return 'Já existe uma conexão ou sincronização em andamento. Atualize a página.';
  if(error==='xml_id') return 'Cada imóvel precisa de um código único e permanente no XML.';
  if(error==='xml_size') return 'O arquivo XML supera o limite de 8 MB.';
  if(error==='xml_storage') return 'Não foi possível concluir o processamento. Confira os anúncios e tente novamente.';
  if(error==='xml_invalid') return 'Não foi possível ler o XML completo. Confira o link, a cidade e o preço dos imóveis.';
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
  searchParams?: { conectar?: string; repaired?: string; unchanged?: string; available?: string; error?: string; limit?: string; skipped?: string; success?: string; request?: string; source?: string };
}) {
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) redirect('/login?next=/mi-cuenta/importar');

  const { data: profile } = await supabase
    .from('profiles')
    .select('role,account_type,professional_plan')
    .eq('id', user.id)
    .single();

  if (!profile || (profile.role !== 'admin' && !['corretor', 'imobiliaria'].includes(profile.account_type))) {
    redirect('/mi-cuenta');
  }

  const managingBroker = await hasAdminImportAccess(user.id);
  const unlimited = profile.role === 'admin' || managingBroker;
  const importableSlots = unlimited ? Infinity : (await getListingCapacitySnapshot(user.id, profile)).importableSlots;
  const errorMessage = unlimited && searchParams?.error === 'csv' ? 'Confira as colunas e os dados da planilha.' : getErrorMessage(searchParams?.error, searchParams?.limit, searchParams?.available);
  const portalImportNeedsFallback = searchParams?.error === 'portal_fetch' || searchParams?.error === 'portal_empty';

  const requestedMethod = searchParams?.source ??
    (searchParams?.error?.startsWith('portal_') ? 'portal' : searchParams?.repaired || searchParams?.error === 'csv' || searchParams?.error === 'empty' || searchParams?.success ? 'planilha' : 'xml');
  const method = methods.find((item) => item.id === requestedMethod)?.id ?? 'xml';
  const feed=method==='xml'?await feedSummary(user.id).catch(()=>undefined):null;
  const isPortal = method === 'portal';

  return (
    <main className="section-padding">
      <div className="mx-auto max-w-4xl space-y-6 sm:space-y-9">
        <Link href="/mi-cuenta" className="inline-flex items-center gap-2 text-sm font-semibold text-ocean-700 dark:text-ocean-200">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Voltar para minha conta
        </Link>

        <header className="text-center">
          <h1 className="font-display text-4xl font-bold text-slate-950 dark:text-white sm:text-5xl">Importar carteira</h1>
          <p className="mt-3 text-base sm:text-xl text-slate-600 dark:text-slate-300">Revise os im&oacute;veis importados antes de publicar.</p>
          {!unlimited && readAdminReturnSession() && (
            <p role="alert" className="mt-3 text-sm font-semibold text-amber-800">
              Para importar como administrador, volte ao painel administrativo e abra novamente a conta do corretor. Não é preciso contratar um plano.
            </p>
          )}
        </header>

        <nav aria-label="M&eacute;todos de importa&ccedil;&atilde;o" className="grid grid-cols-3 divide-x divide-sand-200 overflow-hidden rounded-xl border border-sand-200 dark:divide-slate-700 dark:border-slate-700">
          {methods.map(({ id, title, Icon }) => (
            <Link key={id} href={id === 'xml' ? '/mi-cuenta/importar' : '/mi-cuenta/importar?source=' + id}
              aria-current={method === id ? 'page' : undefined}
              className={'flex min-h-11 items-center justify-center gap-1.5 px-2 py-2 text-center text-xs font-semibold transition sm:gap-3 sm:min-h-14 sm:text-base ' +
                (method === id ? 'bg-ocean-100 text-ocean-800 dark:bg-ocean-950 dark:text-ocean-100' : 'bg-white text-slate-700 hover:bg-sand-50 dark:bg-slate-900 dark:text-slate-200')}
            >
              <Icon className="hidden h-5 w-5 shrink-0 sm:block" aria-hidden="true" />
              {title}
            </Link>
          ))}
        </nav>

            {searchParams?.repaired && (
              <p role="status" className="rounded-xl border p-4">
                Anúncios recuperados: {searchParams.repaired}. Sem alteração: {searchParams.unchanged}.
              </p>
            )}
            {searchParams?.success && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
                {searchParams.success} anúncios importados por {searchParams.source === 'xml' ? 'XML' : searchParams.source === 'portal' ? 'portal' : 'planilha'} e enviados para revisão.
                {searchParams.skipped && Number(searchParams.skipped) > 0
                  ? ` Os ${searchParams.skipped} restantes ficaram de fora por duplicidade ou pelo limite de importação. Nenhuma cobrança foi criada.`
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


        <section className="rounded-xl border border-sand-200 bg-white p-4 sm:p-7 dark:border-slate-700 dark:bg-slate-900">
          {feed===undefined ? <p role="alert">{getErrorMessage('xml_storage')}</p> : feed ? (
            <div className="space-y-3">
              <h2 className="text-lg font-bold">XML conectado · {feed.host}</h2>
              {feed.linkedOnly && <p>Somente anúncios vinculados serão atualizados. Novos imóveis não serão importados automaticamente.</p>}
              <p>Sincronização a cada 6 horas. Última tentativa em {new Date(feed.at).toLocaleString('pt-BR',{timeZone:'America/Fortaleza'})} (RN).</p>
              <p role="status" className={feed.error?'text-red-600':'font-semibold'}>{feed.error?getErrorMessage(feed.message):feed.message}</p>
              <form action={manageXml} className="flex flex-wrap gap-4">
                <button name="action" value="run" className="rounded-xl bg-ocean-700 px-5 py-3 font-semibold text-white">Sincronizar agora</button>
                <button name="action" value="disconnect" className="underline">Desconectar sem excluir anúncios</button>
              </form>
            </div>
          ) : method === 'planilha' ? (
            <SpreadsheetImportForm canRepair={managingBroker} slots={importableSlots} action={importListingsFromCsv} />
          ) : (
            <form action={isPortal ? importListingsFromPortal : importListingsFromXml} className="space-y-4">
              <div>
                <label htmlFor="import-url" className="font-bold sm:text-lg text-slate-950 dark:text-white">{isPortal ? 'Link da página' : 'URL do XML'}</label>
                <p id="import-url-help" className="mt-1 text-sm sm:text-base text-slate-600 dark:text-slate-300">
                  {isPortal ? 'Cole o link público do seu catálogo em outro portal.' : 'Use o link gerado pelo seu site ou CRM.'}
                </p>
              </div>
              {!isPortal && <div className="space-y-1">
                <label className="flex items-center gap-2 font-semibold"><input type="checkbox" defaultChecked={searchParams?.conectar === '1'} name="action" value="connect" />Sincronizar automaticamente a cada 6 horas</label>
                <p className="text-sm">Use códigos únicos no XML. Novos imóveis vão para revisão dentro da sua cota. Atualizamos preços e fotos e pausamos anúncios vendidos, alugados ou retirados pelo CRM. Anúncios antigos não são vinculados automaticamente.</p>
              </div>}
              <div className="flex flex-col gap-3 sm:flex-row">
                <input id="import-url" name={isPortal ? 'url' : 'xml_url'} type="url" required aria-describedby="import-url-help"
                  placeholder={isPortal ? 'https://www.portalimobiliario.com.br/seu-perfil' : 'https://seusite.com.br/imoveis.xml'}
                  className="min-h-12 sm:text-base min-w-0 flex-1 rounded-xl border border-sand-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
                <button type="submit" className="inline-flex min-h-12 sm:px-7 sm:text-base shrink-0 items-center justify-center gap-2 rounded-xl bg-ocean-700 px-4 text-sm font-semibold text-white hover:bg-ocean-800">
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  {isPortal ? 'Verificar e importar' : 'Importar XML'}
                </button>
              </div>
            </form>
          )}
        </section>

        <p className="text-center text-sm sm:text-base">
          <Link href="/anunciar" className="font-medium text-ocean-700 underline dark:text-ocean-200">Cadastrar um im&oacute;vel manualmente</Link>
        </p>
      </div>
    </main>
  );
}
