export const noticeLimit = 10000;

export type Notice = {
  id: string;
  title: string;
  body: string;
  at: string;
  read: boolean;
  href: string;
  type?: string;
  kind?: string;
};

export function isApproval(item: Notice) {
  const title = item.title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const kind = item.type || item.kind || '';
  if (/^(listing|property)[_:-]approved$/i.test(kind) || /^(listing|property)[_:-]approved[:_-]/i.test(item.id)) return true;
  return /\b(anuncios?|imoveis|imovel)\s+(?:(?:foi|foram)\s+)?aprovados?\b/.test(title)
    && !/\b(nao|pagamento|destaque|pendente|reprovado)\b/.test(title);
}
