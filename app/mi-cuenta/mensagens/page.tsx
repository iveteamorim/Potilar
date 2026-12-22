import BackToPanel from '@/app/mi-cuenta/BackToPanel';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, Check, CheckCheck, Home, MessageSquareMore, Search } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { normalizeListingImageUrl } from '@/lib/imageUrls';
import { formatPrice } from '@/lib/pricing';
import MessageComposer from '@/components/MessageComposer';

type MessageRow = {
  id: string;
  listing_id: string;
  listing_owner_id: string;
  sender_user_id: string | null;
  sender_name: string;
  sender_email: string;
  message: string;
  owner_reply?: string | null;
  owner_replied_at?: string | null;
  status: string;
  created_at: string;
  read_at?: string | null;
  listings?: {
    title?: string | null;
    slug?: string | null;
    location?: string | null;
    contact_name?: string | null;
  } | null;
};

type ProfileRow = {
  id: string;
  full_name?: string | null;
  company_name?: string | null;
  email?: string | null;
};

type Thread = {
  key: string;
  conversationId?: string;
  isModern?: boolean;
  listingId: string;
  ownerId: string;
  seekerName: string;
  seekerEmail: string;
  latestAt: string;
  messages: MessageRow[];
};

function formatMessageTime(value: string) {
  return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date(value));
}

function formatShortDate(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(value));
}

function getOwnerName(message: MessageRow | undefined, profile: ProfileRow | undefined) {
  return message?.listings?.contact_name?.trim() || profile?.company_name || profile?.full_name || 'Anunciante';
}

function getLatestPreview(thread: Thread) {
  const latest = [...thread.messages].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];
  if (!latest) return '';
  const replies = latest.owner_reply?.split(/\n{2,}/).filter(Boolean);
  return replies?.at(-1) || latest.message;
}

const inboxPath = '/mi-cuenta/mensagens';

function normalizeInboxSearch(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

export default async function MensagensPage({ searchParams }: {
  searchParams?: { chat?: string | string[]; filtro?: string | string[]; busca?: string | string[] };
}) {
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) redirect('/login?next=/mi-cuenta/mensagens');

  let repliesEnabled = true;
  let modernThreads: Thread[] = [];

  const { data: conversationRows, error: conversationError } = await supabase
    .from('chat_conversations')
    .select('id,listing_id,listing_owner_id,seeker_user_id,seeker_name,seeker_email,advertiser_name,updated_at,listings(title,slug,location,contact_name),chat_messages(id,sender_user_id,body,created_at,read_at)')
    .or(`listing_owner_id.eq.${user.id},seeker_user_id.eq.${user.id}`)
    .order('updated_at', { ascending: false });

  if (!conversationError) {
    modernThreads = ((conversationRows ?? []) as any[]).map((conversation) => {
      const chatMessages = ((conversation.chat_messages ?? []) as any[])
        .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
        .map((message) => ({
          id: message.id,
          listing_id: conversation.listing_id,
          listing_owner_id: conversation.listing_owner_id,
          sender_user_id: message.sender_user_id,
          sender_name: message.sender_user_id === conversation.listing_owner_id ? conversation.listings?.contact_name || conversation.advertiser_name || 'Anunciante' : conversation.seeker_name,
          sender_email: conversation.seeker_email,
          message: message.body,
          status: 'sent',
          created_at: message.created_at,
          read_at: message.read_at,
          listings: conversation.listings
        })) as MessageRow[];

      return {
        key: conversation.id,
        conversationId: conversation.id,
        isModern: true,
        listingId: conversation.listing_id,
        ownerId: conversation.listing_owner_id,
        seekerName: conversation.seeker_name,
        seekerEmail: conversation.seeker_email,
        latestAt: conversation.updated_at,
        messages: chatMessages
      };
    });
  }

  let { data, error } = await supabase
    .from('listing_messages')
    .select('id,listing_id,listing_owner_id,sender_user_id,sender_name,sender_email,message,owner_reply,owner_replied_at,status,created_at,read_at,listings(title,slug,location,contact_name)')
    .or(`listing_owner_id.eq.${user.id},sender_user_id.eq.${user.id}`)
    .order('created_at', { ascending: false });

  if (error?.message.toLowerCase().includes('owner_reply')) {
    repliesEnabled = false;
    const fallback = await supabase
      .from('listing_messages')
      .select('id,listing_id,listing_owner_id,sender_user_id,sender_name,sender_email,message,status,created_at,read_at,listings(title,slug,location,contact_name)')
      .or(`listing_owner_id.eq.${user.id},sender_user_id.eq.${user.id}`)
      .order('created_at', { ascending: false });
    data = fallback.data as typeof data;
    error = fallback.error;
  }

  if (error?.message.toLowerCase().includes('permission denied')) {
    data = [];
    error = null;
  }

  const messages = (data ?? []) as MessageRow[];
  const ownerIds = Array.from(
    new Set([
      ...messages.map((message) => message.listing_owner_id).filter(Boolean),
      ...modernThreads.map((thread) => thread.ownerId).filter(Boolean)
    ])
  );
  let profiles = new Map<string, ProfileRow>();

  if (ownerIds.length > 0) {
    const { data: profileRows } = await supabase
      .from('profiles')
      .select('id,full_name,company_name,email')
      .in('id', ownerIds);

    profiles = new Map(((profileRows ?? []) as ProfileRow[]).map((profile) => [profile.id, profile]));
  }

  const legacyThreads = Array.from(
    messages
      .reduce((map, message) => {
        const key = `${message.listing_id}:${message.sender_email}`;
        const existing = map.get(key);

        if (existing) {
          existing.messages.push(message);
          if (new Date(message.created_at) > new Date(existing.latestAt)) {
            existing.latestAt = message.created_at;
          }
        } else {
          map.set(key, {
            key,
            listingId: message.listing_id,
            ownerId: message.listing_owner_id,
            seekerName: message.sender_name,
            seekerEmail: message.sender_email,
            latestAt: message.created_at,
            messages: [message]
          });
        }

        return map;
      }, new Map<string, Thread>())
      .values()
  ).sort((a, b) => new Date(b.latestAt).getTime() - new Date(a.latestAt).getTime());

  const threadMap = new Map<string, Thread>();

  for (const thread of legacyThreads) {
    threadMap.set(`${thread.listingId}:${thread.seekerEmail}`, thread);
  }

  for (const thread of modernThreads) {
    threadMap.set(`${thread.listingId}:${thread.seekerEmail}`, thread);
  }

  const threads = Array.from(threadMap.values()).sort(
    (a, b) => new Date(b.latestAt).getTime() - new Date(a.latestAt).getTime()
  );

  const listingIds = [...new Set(threads.map(thread => thread.listingId))];
  const { data: listings } = listingIds.length
    ? await supabase.from('listings').select('id,title,location,price,price_period,transaction,images').in('id', listingIds)
    : { data: [] };
  const listingById = new Map((listings ?? []).map(listing => [listing.id, listing]));
  const selectedKey = typeof searchParams?.chat === 'string' ? searchParams.chat : undefined;
  const filter = searchParams?.filtro === 'nao-lidas' || searchParams?.filtro === 'sem-responder'
    ? searchParams.filtro : 'todas';
  const search = typeof searchParams?.busca === 'string' ? searchParams.busca.trim().slice(0, 120) : '';
  const normalizedSearch = normalizeInboxSearch(search);

  function inboxHref(nextFilter: string, chat?: string) {
    const params = new URLSearchParams();
    if (nextFilter !== 'todas') params.set('filtro', nextFilter);
    if (search) params.set('busca', search);
    if (chat) params.set('chat', chat);
    return params.size ? inboxPath + '?' + params.toString() : inboxPath;
  }
  const selectedThread = selectedKey ? threads.find((thread) => thread.key === selectedKey) : undefined;
  const selectedMessages = selectedThread
    ? [...selectedThread.messages].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
    : [];
  const selectedFirstMessage = selectedMessages[0];
  const selectedLatestMessage = selectedMessages[selectedMessages.length - 1];
  const selectedOwnerProfile = selectedThread ? profiles.get(selectedThread.ownerId) : undefined;
  const selectedIsOwnerView = Boolean(selectedThread && selectedThread.ownerId === user.id);
  const selectedOwnerName = getOwnerName(selectedFirstMessage, selectedOwnerProfile);
  const selectedCounterpartName = selectedThread
    ? selectedIsOwnerView
      ? selectedThread.seekerName
      : selectedOwnerName
    : '';
  const selectedListingHref = selectedFirstMessage?.listings?.slug ? `/imoveis/${selectedFirstMessage.listings.slug}` : selectedThread ? `/ver-anuncio/${selectedThread.listingId}` : '/imoveis';
  const selectedListing = selectedThread ? listingById.get(selectedThread.listingId) : undefined;
  const listingPhoto = selectedListing?.images?.[0];
  const pricePeriod = selectedListing?.price_period;
  const periodLabel = pricePeriod === 'dia' || (!pricePeriod && selectedListing?.transaction === 'Temporada')
    ? ' / diária' : pricePeriod === 'semana' ? ' / semana'
      : pricePeriod === 'mes' || (!pricePeriod && selectedListing?.transaction === 'Aluguel') ? ' / mês' : '';
  const latestReplyTarget = selectedThread
    ? [...selectedMessages].reverse().find((item) => item.listing_owner_id === user.id) ?? selectedLatestMessage
    : undefined;

  const unreadReceivedIds = selectedMessages
    .filter(message => message.sender_user_id !== user.id && !message.read_at)
    .map(message => message.id);
  if (selectedThread && unreadReceivedIds.length) {
    const readAt = new Date().toISOString();
    if (selectedThread.conversationId) {
      await supabase.from('chat_messages').update({ read_at: readAt })
        .eq('conversation_id', selectedThread.conversationId).in('id', unreadReceivedIds).is('read_at', null);
    } else if (selectedIsOwnerView) {
      await supabase.from('listing_messages').update({ read_at: readAt, status: 'read' })
        .eq('listing_owner_id', user.id).in('id', unreadReceivedIds).is('read_at', null);
    }
  }

  const inboxThreads = threads.map(thread => {
    const ordered = [...thread.messages].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
    const first = ordered[0];
    const isOwnerView = thread.ownerId === user.id;
    const counterpartName = isOwnerView ? thread.seekerName : getOwnerName(first, profiles.get(thread.ownerId));
    const listing = listingById.get(thread.listingId);
    const title = listing?.title ?? first?.listings?.title ?? 'Anúncio';
    const isSelected = selectedThread?.key === thread.key;
    const unreadCount = isSelected || (!thread.isModern && !isOwnerView) ? 0
      : ordered.filter(message => message.sender_user_id !== user.id && !message.read_at).length;
    let latestTime = -Infinity;
    let waitingForReply = false;
    for (const message of ordered) {
      const sentAt = Date.parse(message.created_at);
      if (sentAt >= latestTime) {
        latestTime = sentAt;
        waitingForReply = message.sender_user_id ? message.sender_user_id !== user.id : isOwnerView;
      }
      if (!thread.isModern && message.owner_reply?.trim()) {
        const repliedAt = Date.parse(message.owner_replied_at || message.created_at);
        if (repliedAt >= latestTime) {
          latestTime = repliedAt;
          waitingForReply = !isOwnerView;
        }
      }
    }
    return {
      thread, counterpartName, title, isSelected, unreadCount, waitingForReply,
      thumbnail: listing?.images?.[0], preview: getLatestPreview(thread)
    };
  });
  const filters = [
    { key: 'todas', label: 'Todas', count: inboxThreads.length },
    { key: 'nao-lidas', label: 'Não lidas', count: inboxThreads.filter(item => item.unreadCount > 0).length },
    { key: 'sem-responder', label: 'Sem responder', count: inboxThreads.filter(item => item.waitingForReply).length }
  ];
  const visibleThreads = inboxThreads.filter(item =>
    (filter !== 'nao-lidas' || item.unreadCount > 0) &&
    (filter !== 'sem-responder' || item.waitingForReply) &&
    (!normalizedSearch || normalizeInboxSearch(item.counterpartName + ' ' + item.title).includes(normalizedSearch))
  );

  return (
    <main data-inbox-list={!selectedThread ? true : undefined} className={`${selectedThread ? 'overflow-x-hidden px-0 py-0 sm:px-6 sm:py-4' : 'flex flex-col px-3 py-4 sm:px-6 lg:flex-1 lg:px-0 lg:py-0'}`}>
      <div className={selectedThread ? 'mx-auto w-full max-w-6xl lg:px-8' : 'mx-auto flex w-full max-w-6xl flex-col lg:max-w-none lg:flex-1'}>
        <div className={threads.length ? 'hidden' : 'mb-4 flex lg:mx-8 lg:mt-5'}>
          <div>
            <BackToPanel className="mb-2" />
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Mensagens</h1>
          </div>
        </div>

        {error && modernThreads.length === 0 && (
          <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">
            {error.message}
          </div>
        )}

        {!error && threads.length === 0 && (
          <div className="glass-card p-6 text-sm text-slate-600 dark:text-slate-300">
            Ainda não há mensagens. Quando alguém enviar uma consulta por um anúncio, ela aparecerá aqui.
          </div>
        )}

        {threads.length > 0 && (
          <div className={selectedThread ? "grid w-full min-w-0 items-start gap-3 lg:grid-cols-[360px_minmax(0,1fr)]" : "grid w-full min-w-0 lg:flex-1 lg:grid-cols-[minmax(330px,37.5%)_minmax(0,1fr)]"}>
            <aside className={`min-w-0 overflow-hidden bg-white dark:bg-slate-950 ${selectedThread
              ? 'hidden rounded-2xl border border-sand-100 shadow-sm dark:border-slate-800 lg:block'
              : 'block rounded-2xl border border-sand-100 dark:border-slate-800 lg:rounded-none lg:border-y-0 lg:border-l-0 lg:border-r' }`}>
              <div className={selectedThread ? "border-b border-sand-100 px-4 py-4 dark:border-slate-800" : "px-4 py-4 lg:px-8 lg:pb-6 lg:pt-7"}>
                <BackToPanel className="mb-2" />
                <h1 className={`font-display font-semibold text-slate-950 dark:text-white ${selectedThread ? "text-xl" : "text-2xl lg:text-3xl"}`}>Mensagens</h1>
                <p className="mt-1 text-sm text-slate-500">{threads.length} conversa{threads.length > 1 ? 's' : ''}</p>
              </div>
              <div className={selectedThread ? 'space-y-3 px-4 pb-3 pt-3' : 'space-y-3 px-4 pb-3 lg:px-8'}>
                <nav className="flex flex-wrap gap-1.5" aria-label="Filtrar conversas">
                  {filters.map(option => (
                    <Link key={option.key} href={inboxHref(option.key)} prefetch={false}
                      aria-current={filter === option.key ? 'page' : undefined}
                      className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${filter === option.key
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-sand-200 text-slate-700 hover:border-blue-500 dark:border-slate-700 dark:text-slate-200'}`}>
                      {option.label} ({option.count})
                    </Link>
                  ))}
                </nav>
                <form action={inboxPath} method="get" className="flex items-center gap-2 rounded-full border border-sand-200 px-3 dark:border-slate-700">
                  {filter !== 'todas' && <input type="hidden" name="filtro" value={filter} />}
                  <button type="submit" className="py-2 text-slate-500 hover:text-blue-700" aria-label="Buscar conversas">
                    <Search className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <input name="busca" type="search" defaultValue={search} maxLength={120}
                    aria-label="Buscar por nome ou imóvel" placeholder="Buscar por nome ou imóvel"
                    className="min-w-0 flex-1 bg-transparent py-2 text-sm focus-visible:outline-none" />
                </form>
              </div>
              <div className="max-h-[max(8rem,calc(100dvh-19rem))] overflow-y-auto lg:max-h-[max(8rem,min(610px,calc(100dvh-17rem)))]">
                {visibleThreads.length === 0 && <p className="px-4 py-5 text-sm text-slate-500 lg:px-8">Nenhuma conversa encontrada.</p>}
                {visibleThreads.map(({ thread, counterpartName, title, isSelected, preview, thumbnail, unreadCount }) => {
                  return (
                    <Link
                      key={thread.key}
                      href={inboxHref(filter, thread.key)}
                      prefetch={false}
                      aria-current={isSelected ? 'page' : undefined}
                      className={`block border-b border-sand-100 px-4 py-4 transition last:border-b-0 dark:border-slate-800 ${isSelected ? 'border-l-2 border-l-blue-600 bg-blue-50 dark:bg-slate-900' : 'hover:bg-sand-50 dark:hover:bg-slate-900'} ${selectedThread ? '' : 'lg:mx-4 lg:px-4 lg:py-5 lg:last:border-b'}`}
                    >
                      <div className="flex items-start gap-3">
                        <div className={`flex h-14 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-sand-100 text-ocean-800 dark:bg-slate-800 dark:text-ocean-200 ${selectedThread ? "" : "lg:h-20 lg:w-24"}`}>
                          {thumbnail ? <img src={normalizeListingImageUrl(thumbnail)} alt="" className="h-full w-full object-cover" loading="lazy" />
                            : <Home className="h-5 w-5" aria-hidden="true" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate font-display text-base font-bold leading-tight text-slate-950 dark:text-white">{counterpartName}</p>
                            <p className="shrink-0 text-[11px] font-semibold text-slate-400">{formatShortDate(thread.latestAt)}</p>
                          </div>
                          <p className="mt-1 truncate text-xs font-semibold text-ocean-700">{title}</p>
                          <div className="mt-1 flex items-center justify-between gap-2">
                            <p className="line-clamp-1 text-xs text-slate-500">{preview}</p>
                            {unreadCount > 0 && <span className="shrink-0 rounded-full bg-blue-700 px-1.5 py-0.5 text-[10px] font-semibold text-white" aria-label={unreadCount + ' mensagens não lidas'}>{unreadCount}</span>}
                          </div>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </aside>

            {!selectedThread && (
              <section className="hidden min-w-0 items-center justify-center px-8 py-10 text-center lg:flex" aria-labelledby="selecionar-conversa">
                <div className="max-w-md">
                  <MessageSquareMore className="mx-auto mb-5 h-14 w-14 text-blue-700 dark:text-blue-400" strokeWidth={1.6} aria-hidden="true" />
                  <h2 id="selecionar-conversa" className="text-2xl font-bold text-slate-950 dark:text-white xl:text-3xl">Selecione uma conversa</h2>
                  <p className="mt-3 text-base text-slate-600 dark:text-slate-300">
                    Escolha uma conversa à esquerda para ver os detalhes e responder.
                  </p>
                </div>
              </section>
            )}

            {selectedThread && (
              <section className="flex broker-chat-height h-[calc(100dvh-5.5rem)] border-y-0 sm:h-[calc(100dvh-9rem)] sm:rounded-2xl sm:border-y min-h-0 min-w-0 flex-col overflow-hidden border border-sand-100 bg-white dark:border-slate-800 dark:bg-slate-950 lg:rounded-2xl lg:border-y">
                  <BackToPanel className="shrink-0 px-3 pt-2 lg:hidden" />
                  <div className="flex items-center justify-between gap-2 border-b border-sand-100 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950 sm:gap-3 sm:px-4 sm:py-4">
                    <div className="flex min-w-0 items-center gap-3">
                      <Link href={inboxHref(filter)} className="flex h-9 w-9 items-center justify-center rounded-full border border-sand-200 text-slate-600 lg:hidden" aria-label="Voltar para chats">
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      </Link>
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ocean-700 text-xs font-bold text-white sm:h-11 sm:w-11 sm:text-sm">
                        {selectedCounterpartName.slice(0, 1).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-display text-lg font-bold leading-tight text-slate-950 dark:text-white">{selectedCounterpartName}</p>
                      </div>
                    </div>
                  </div>

                  <Link href={selectedListingHref} className="mx-3 mt-3 flex shrink-0 items-center gap-3 rounded-xl border border-sand-200 p-2 shadow-sm hover:border-ocean-300 dark:border-slate-800 sm:mx-4 sm:gap-4">
                    <div className="flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-sand-100 text-ocean-800 dark:bg-slate-800 dark:text-ocean-200 sm:h-20 sm:w-32">
                      {listingPhoto ? <img src={normalizeListingImageUrl(listingPhoto)} alt="" className="h-full w-full object-cover" />
                        : <Home className="h-6 w-6" aria-hidden="true" />}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-display text-base font-semibold text-slate-950 dark:text-white">{selectedListing?.title ?? selectedFirstMessage?.listings?.title ?? 'Anúncio'}</p>
                      <p className="truncate text-xs text-slate-500">{selectedListing?.location ?? selectedFirstMessage?.listings?.location}</p>
                      {Number(selectedListing?.price) > 0 && <p className="mt-1 text-sm font-bold text-green-700 dark:text-green-300">{formatPrice(Number(selectedListing?.price))}{periodLabel}</p>}
                    </div>
                  </Link>

                  <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3 sm:space-y-4 sm:px-4 sm:py-5">
                    {selectedMessages.map((message) => {
                      const userWroteMessage = message.sender_user_id === user.id;
                      const userWroteReply = message.listing_owner_id === user.id;

                      return (
                        <div key={message.id} className="space-y-4">
                          <div className={`${userWroteMessage ? 'ml-auto bg-blue-100 text-slate-950 dark:bg-blue-950 dark:text-blue-50' : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100'} w-fit max-w-[90%] rounded-2xl ${userWroteMessage ? 'rounded-tr-md' : 'rounded-tl-md'} px-3.5 py-2.5 text-[13px] leading-5 shadow-sm sm:max-w-[82%] sm:px-4 sm:py-3 sm:text-sm sm:leading-6`}>
                            <p className="whitespace-pre-line">{message.message}</p>
                            <p className={`mt-2 flex items-center gap-1 text-[11px] font-semibold ${userWroteMessage ? 'justify-end text-blue-700 dark:text-blue-200' : 'text-slate-400'}`}>
                              {formatMessageTime(message.created_at)}
                              {userWroteMessage && (
                                message.read_at ? <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" /> : <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              {userWroteMessage && (message.read_at ? ' Lido' : ' Enviado')}
                            </p>
                          </div>

                          {message.owner_reply?.split(/\n{2,}/).filter(Boolean).map((reply, index) => (
                            <div key={`${message.id}-reply-${index}`} className={`${userWroteReply ? 'ml-auto bg-blue-100 text-slate-950 dark:bg-blue-950 dark:text-blue-50' : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100'} w-fit max-w-[90%] rounded-2xl ${userWroteReply ? 'rounded-tr-md' : 'rounded-tl-md'} px-3.5 py-2.5 text-[13px] leading-5 shadow-sm sm:max-w-[82%] sm:px-4 sm:py-3 sm:text-sm sm:leading-6`}>
                              <p className="whitespace-pre-line">{reply}</p>
                              {message.owner_replied_at && (
                                <p className={`mt-2 flex items-center gap-1 text-[11px] font-semibold ${userWroteReply ? 'justify-end text-blue-700 dark:text-blue-200' : 'text-slate-400'}`}>
                                  {formatMessageTime(message.owner_replied_at)}
                                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                  Enviado
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      );
                    })}
                  </div>

                  {selectedIsOwnerView && selectedThread.isModern && selectedThread.conversationId && (
                    <MessageComposer mode="message" conversationId={selectedThread.conversationId} />
                  )}

                  {selectedIsOwnerView && !selectedThread.isModern && repliesEnabled && latestReplyTarget && (
                    <MessageComposer mode="reply" messageId={latestReplyTarget.id} />
                  )}

                  {!selectedIsOwnerView && (
                    <MessageComposer
                      mode="message"
                      conversationId={selectedThread.conversationId}
                      listingId={selectedThread.listingId}
                      ownerId={selectedThread.ownerId}
                      senderName={selectedThread.seekerName}
                      senderEmail={selectedThread.seekerEmail || user.email || ''}
                    />
                  )}

                  {selectedIsOwnerView && !repliesEnabled && (
                    <div className="border-t border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-800">
                      Para responder por chat, aplique o SQL de respostas em Supabase.
                    </div>
                  )}
              </section>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
