import {Courtesy} from '../Courtesy';
﻿import Link from 'next/link';
import { hasProfessionalDocumentNotice } from '@/lib/professionalDocumentNotice.server';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { needsXmlNotice } from '@/lib/crmSync.server';
import { dismissXmlNotice, openBrokerNotification } from './actions';

import ReadApprovals from './ReadApprovals';
import { isApproval, noticeLimit, type Notice } from './notices';

export default async function BrokerNotifications({ searchParams }: { searchParams?: { erro?: string } }) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/mi-cuenta/notificacoes');
  const [{ data, error }, { data: profile }] = await Promise.all([
    supabase.rpc('get_broker_notifications', { p_limit: noticeLimit }),
    supabase.from('profiles').select('account_type,creci').eq('id', user.id).maybeSingle()
  ]);
  const pendingDocuments = profile ? await hasProfessionalDocumentNotice(user, profile) : false;
  const pendingXml = await needsXmlNotice(user.id, profile?.account_type);
  const documents = profile?.account_type === 'imobiliaria' ? 'CNPJ e CRECI PJ' : 'CPF e CRECI';
  const items = (data?.items ?? []) as Notice[];

  const history = items.filter(item => item.read && isApproval(item));
  const visible = items.filter(item => !item.read || !isApproval(item));
  const unreadIds = visible.filter(item => !item.read && isApproval(item)).map(item => item.id);
  const renderNotice = (item: Notice) => (
    <article key={item.id} className={`space-y-2 rounded-xl border border-sand-200 p-4 dark:border-slate-800 ${item.read ? '' : 'bg-ocean-50 dark:bg-slate-900'}`}>
          <h2 className="font-semibold">{item.title}</h2>
          <p className="whitespace-pre-wrap break-words text-sm">{item.body}</p>
          <p className="text-xs text-slate-500">{new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Fortaleza' }).format(new Date(item.at))}</p>
          {(!item.read || item.href !== '/mi-cuenta/notificacoes') && <form action={openBrokerNotification}>
            <input type="hidden" name="id" value={item.id} />
            <button type="submit" className="text-sm font-semibold text-ocean-700 underline">
              {item.href === '/mi-cuenta/notificacoes' ? 'Marcar como lido' : 'Ver detalhes'}
            </button>
          </form>}
        </article>
  );

  return <main className="section-padding">
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/mi-cuenta" className="inline-flex text-sm font-semibold text-ocean-700 dark:text-ocean-200">Voltar ao painel</Link>
      <h1 className="text-3xl font-semibold">Notifica&ccedil;&otilde;es</h1>
      {(error || searchParams?.erro) && <p role="alert">N&atilde;o foi poss&iacute;vel atualizar as notifica&ccedil;&otilde;es.</p>}
      <Courtesy owner={user.id} notice/>
      {pendingDocuments && (
        <article className="space-y-2 rounded-xl border border-sand-200 bg-ocean-50 p-4 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-semibold">Dados profissionais pendentes</h2>
          <p className="text-sm">Complete {documents} em Dados da conta.</p>
          <Link href="/mi-cuenta/perfil#documentos" className="inline-block text-sm font-semibold text-ocean-700 underline">Completar dados da conta</Link>
        </article>
      )}
      {pendingXml && (
        <article className="space-y-3 rounded-xl border border-ocean-200 bg-ocean-50 p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-lg font-semibold">Mantenha seus imóveis sempre atualizados</h2>
          <p className="text-sm leading-6">Conecte seu CRM à PotiLar para atualizar preços, fotos e disponibilidade dos imóveis a cada 6 horas.</p>
          <Link href="/mi-cuenta/importar?source=xml&conectar=1" className="inline-flex rounded-xl bg-ocean-700 px-4 py-3 text-sm font-semibold text-white">Conectar meu XML</Link>
          <details className="text-sm leading-6">
            <summary className="cursor-pointer font-semibold underline">Como conseguir meu XML?</summary>
            <p className="mt-2">Procure a área de integrações com portais no seu CRM ou envie esta mensagem ao suporte do seu sistema:</p>
            <blockquote className="my-2 border-l-2 border-ocean-500 pl-3">Olá! Podem me enviar o link XML de integração com portais para a PotiLar, com código único, preço, fotos e disponibilidade de cada imóvel?</blockquote>
            <p>Já importou imóveis por planilha? Peça à equipe da PotiLar para vinculá-los ao XML antes de importar novamente.</p>
          </details>
          <form action={dismissXmlNotice}>
            <button className="text-sm underline">Não utilizo CRM</button>
            <p className="mt-1 text-xs">Oculta este aviso. Você ainda poderá conectar um XML em Importar carteira.</p>
          </form>
        </article>
      )}
      {!error && !pendingDocuments && !pendingXml && items.length === 0 && <p>Voc&ecirc; ainda n&atilde;o tem notifica&ccedil;&otilde;es.</p>}
      {unreadIds.length > 0 && <ReadApprovals ids={unreadIds} />}
      {visible.map(renderNotice)}
      {history.length > 0 && (
        <details className="space-y-3">
          <summary className="cursor-pointer text-sm font-semibold text-ocean-700 dark:text-ocean-100">
            Aprovações lidas ({history.length})
          </summary>
          {history.map(renderNotice)}
        </details>
      )}
    </div>
  </main>;
}
