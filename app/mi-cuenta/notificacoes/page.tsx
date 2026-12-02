import Link from 'next/link';
import { isPreparedAgency } from '@/lib/adminCreatedBroker';
import { hasProfessionalDocumentNotice } from '@/lib/professionalDocumentNotice.server';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { openBrokerNotification } from './actions';

type Notice = { id: string; title: string; body: string; at: string; read: boolean; href: string };

export default async function BrokerNotifications({ searchParams }: { searchParams?: { erro?: string } }) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/mi-cuenta/notificacoes');
  const [{ data, error }, { data: profile }] = await Promise.all([
    supabase.rpc('get_broker_notifications', { p_limit: 100 }),
    supabase.from('profiles').select('account_type,creci').eq('id', user.id).maybeSingle()
  ]);
  const pendingDocuments = profile ? await hasProfessionalDocumentNotice(user, profile) : false;
  const documents = isPreparedAgency(user) ? 'CNPJ e CRECI PJ' : 'CPF e CRECI';
  const items = (data?.items ?? []) as Notice[];

  return <main className="section-padding">
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-3xl font-semibold">Notifica&ccedil;&otilde;es</h1>
      {(error || searchParams?.erro) && <p role="alert">N&atilde;o foi poss&iacute;vel atualizar as notifica&ccedil;&otilde;es.</p>}
      {pendingDocuments && (
        <article className="space-y-2 rounded-xl border border-sand-200 bg-ocean-50 p-4 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-semibold">Dados profissionais pendentes</h2>
          <p className="text-sm">Complete {documents} em Dados da conta.</p>
          <Link href="/mi-cuenta/perfil#documentos" className="inline-block text-sm font-semibold text-ocean-700 underline">Completar dados da conta</Link>
        </article>
      )}
      {!error && !pendingDocuments && items.length === 0 && <p>Voc&ecirc; ainda n&atilde;o tem notifica&ccedil;&otilde;es.</p>}
      {items.map(item => (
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
      ))}
    </div>
  </main>;
}
