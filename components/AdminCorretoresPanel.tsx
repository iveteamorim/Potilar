'use client';

import CreciVerification from './CreciVerification';
import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useFormStatus } from 'react-dom';
import { issueCorretorFirstAccess, restoreBrokerType, type AdminAccountType, createPendingCorretores, grantCorretorAccess, openCorretorPanel, removePendingCorretor, type CreatedCorretorAccess } from '@/app/admin/corretores/actions';

export type AdminCorretorItem = {
  id: string;
  accountType: string | null;
  canRestore: boolean;
  fullName: string;
  creci: string | null;
  verified: boolean;
  phone: string | null;
  loginEmail: string | null;
  accessGrantedAt: string | null;
};

function formatWhen(value: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(value));
}

function OpenPanelButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="h-10 rounded-2xl border border-[#07194A] px-4 text-sm font-semibold text-[#07194A] disabled:opacity-60"
    >
      {pending ? 'Abrindo...' : 'Abrir painel'}
    </button>
  );
}

function accessText(item: CreatedCorretorAccess) {
  return `${item.name}\nUsuário: ${item.login}\nSenha: ${item.password}`;
}

export default function AdminCorretoresPanel({ brokers }: { brokers: AdminCorretorItem[] }) {
  const router = useRouter();
  const [accountType, setAccountType] = useState<AdminAccountType>('corretor');
  const [lines, setLines] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState('');
  const [created, setCreated] = useState<CreatedCorretorAccess[]>([]);

  const [firstAccess, setFirstAccess] = useState<{ id: string; url: string } | null>(null);

  async function generateFirstAccess(id: string) {
    setBusy(id);
    setStatus('');
    setFirstAccess(null);
    try {
      const result = await issueCorretorFirstAccess(id);
      if (result.url) setFirstAccess({ id, url: result.url });
      else setStatus(result.error ?? 'Não foi possível gerar o link.');
    } catch {
      setStatus('Não foi possível gerar o link.');
    } finally {
      setBusy('');
    }
  }

  const pending = brokers.filter((broker) => !broker.accessGrantedAt);

  async function addBrokers(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy('add');
    setStatus('');

    try {
      const result = await createPendingCorretores(lines, accountType);
      setStatus(
        result.skipped.length
          ? `${result.created} cadastrado(s). ${result.skipped.join(' ')}`
          : `${result.created} conta(s) cadastrada(s) sem acesso.`
      );
      if (result.created > 0) setLines('');
      router.refresh();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Não foi possível cadastrar.');
    } finally {
      setBusy('');
    }
  }

  async function grantOne(broker: AdminCorretorItem) {
    setBusy(broker.id);
    setStatus('');

    try {
      const access = await grantCorretorAccess(broker.id);
      setCreated((current) => [access, ...current.filter((item) => item.id !== access.id)]);
      router.refresh();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Não foi possível gerar o acesso.');
    } finally {
      setBusy('');
    }
  }

  async function grantPending() {
    setBusy('all');
    setStatus('');
    const next: CreatedCorretorAccess[] = [];
    const failures: string[] = [];

    for (const broker of pending) {
      try {
        next.push(await grantCorretorAccess(broker.id));
      } catch (error) {
        failures.push(`${broker.fullName}: ${error instanceof Error ? error.message : 'erro'}`);
      }
    }

    setCreated((current) => [...next, ...current]);
    setStatus(
      failures.length
        ? `${next.length} acesso(s) gerado(s). Falhou: ${failures.slice(0, 3).join(' · ')}`
        : `${next.length} acesso(s) gerado(s). Copie a lista agora; a senha não fica gravada.`
    );
    setBusy('');
    router.refresh();
  }

  async function removeOne(id: string) {
    setBusy(id);
    setStatus('');

    try {
      await removePendingCorretor(id);
      router.refresh();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Não foi possível remover.');
    } finally {
      setBusy('');
    }
  }

  async function copyText(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setStatus('Copiado.');
    } catch {
      setStatus('Não foi possível copiar. Selecione o texto e copie manualmente.');
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={addBrokers} className="rounded-3xl border border-sand-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <h2 className="text-lg font-semibold text-slate-950 dark:text-white">Cadastrar sem e-mail</h2>
        <label className="mt-4 block text-sm font-semibold">Tipo de conta
          <select className="mt-1 block w-full rounded-xl border p-3 dark:bg-slate-900" value={accountType}
            disabled={busy === 'add'} onChange={event => setAccountType(event.target.value as AdminAccountType)}>
            <option value="corretor">Corretor</option>
            <option value="imobiliaria">Imobiliária</option>
            <option value="particular">Particular</option>
          </select>
        </label>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Um nome por linha. Campos opcionais na ordem indicada abaixo.
        </p>
        <textarea
          value={lines}
          onChange={(event) => setLines(event.target.value)}
          rows={8}
          placeholder={accountType === 'particular' ? 'Nome | | Telefone | CPF' : accountType === 'imobiliaria' ? 'Razão social | CRECI | Telefone | CNPJ' : 'Nome | CRECI | Telefone | CPF'}
          className="mt-4 w-full rounded-2xl border border-sand-200 px-4 py-3 text-sm outline-none focus:border-ocean-700 dark:border-slate-700 dark:bg-slate-900"
        />
        <button
          type="submit"
          disabled={busy === 'add' || lines.trim().length < 2}
          className="mt-4 h-11 rounded-2xl bg-ocean-700 px-5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy === 'add' ? 'Salvando...' : 'Cadastrar contas'}
        </button>
      </form>

      {status && (
        <p className="rounded-2xl border border-sand-200 bg-sand-50 px-4 py-3 text-sm font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
          {status}
        </p>
      )}

      {created.length > 0 && (
        <section className="rounded-3xl border border-emerald-200 bg-emerald-50 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-emerald-950">Acessos para entregar</h2>
            <button
              type="button"
              onClick={() => copyText(created.map(accessText).join('\n\n'))}
              className="h-10 rounded-2xl bg-emerald-700 px-4 text-sm font-semibold text-white"
            >
              Copiar lista
            </button>
          </div>
          <p className="mt-2 text-sm text-emerald-900">
            A senha aparece só agora. O usuário entra no campo de e-mail do login, mesmo quando não é uma caixa de correio real.
          </p>
          <div className="mt-4 space-y-3">
            {created.map((item) => (
              <div key={`${item.id}-${item.password}`} className="rounded-2xl bg-white p-4 text-sm text-slate-800">
                <p className="font-semibold">{item.name}</p>
                <p className="mt-1">Usuário: {item.login}</p>
                <p>Senha: {item.password}</p>
                {item.note && <p className="mt-1 text-amber-800">{item.note}</p>}
                <button type="button" onClick={() => copyText(accessText(item))} className="mt-2 text-sm font-semibold text-ocean-700">
                  Copiar
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-3xl border border-sand-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-950 dark:text-white">
            Lista ({brokers.length}) · sem acesso ({pending.length})
          </h2>
          {pending.length > 0 && (
            <button
              type="button"
              onClick={grantPending}
              disabled={busy === 'all'}
              className="h-10 rounded-2xl border border-ocean-200 px-4 text-sm font-semibold text-ocean-700 disabled:opacity-60"
            >
              {busy === 'all' ? 'Gerando...' : 'Gerar acesso dos pendentes'}
            </button>
          )}
        </div>

        {brokers.length === 0 && (
          <p className="mt-4 text-sm text-slate-500">Nenhuma conta cadastrada por aqui ainda.</p>
        )}

        <div className="mt-4 space-y-3">
          {brokers.map((broker) => (
            <article key={broker.id} className="rounded-2xl border border-sand-100 px-4 py-3 dark:border-slate-800">
              <div className="grid min-w-0 gap-3">
                <div className="min-w-0">
                  <p className="break-words font-semibold text-slate-950 dark:text-white">{broker.fullName}</p>
                  <p className="text-sm font-semibold text-ocean-700">
                    {broker.accountType === 'imobiliaria' ? 'Imobiliária' : broker.accountType === 'corretor' ? 'Corretor' : broker.accountType === 'particular' ? 'Particular' : 'Sem perfil'}
                  </p>
                  {['corretor','imobiliaria'].includes(broker.accountType || '') && (
                    <Link href={'/admin/vincular-xml?owner='+broker.id} className="block text-sm font-semibold text-ocean-700 underline">Vincular anúncios existentes ao XML</Link>
                  )}
                  {broker.canRestore && <button type="button" className="text-sm font-semibold underline" disabled={!!busy}
                    onClick={async () => {
                      setBusy(broker.id);
                      try {
                        await restoreBrokerType(broker.id);
                        setStatus('Conta de corretor restaurada.');
                        router.refresh();
                      } catch (error) {
                        setStatus(error instanceof Error ? error.message : 'Erro ao restaurar conta.');
                      } finally {
                        setBusy('');
                      }
                    }}>Restaurar como corretor</button>}
                  <p className="mt-1 text-sm text-slate-500">
                    {[broker.creci ? `CRECI ${broker.creci}` : 'Sem CRECI', broker.phone ? broker.phone : 'Sem telefone'].join(' · ')}
                  </p>
                  {['corretor', 'imobiliaria'].includes(broker.accountType || '') && (
                    <CreciVerification ownerId={broker.id} creci={broker.creci} verified={broker.verified} />
                  )}
                  {broker.accessGrantedAt ? (
                    <p className="mt-1 break-words text-sm text-slate-600 dark:text-slate-300">
                      Acesso entregue: {broker.loginEmail}
                      {` · ${formatWhen(broker.accessGrantedAt)}`}
                    </p>
                  ) : broker.loginEmail ? (
                    <p className="mt-1 text-sm font-semibold text-amber-700">Painel pronto. A senha ainda não foi entregue.</p>
                  ) : (
                    <p className="mt-1 text-sm font-semibold text-amber-700">Sem acesso</p>
                  )}
                </div>
                <div className="flex min-w-0 flex-wrap items-start gap-2 border-t border-sand-100 pt-3 dark:border-slate-800">
                  <form action={openCorretorPanel}>
                    <input type="hidden" name="id" value={broker.id} />
                    <OpenPanelButton />
                  </form>
                  <button
                    type="button"
                    onClick={() => grantOne(broker)}
                    disabled={busy === broker.id || busy === 'all'}
                    className="min-h-10 rounded-2xl border border-sand-200 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200"
                  >
                    {busy === broker.id ? 'Gerando...' : broker.accessGrantedAt ? 'Nova senha' : 'Gerar acesso'}
                  </button>
                  <button type="button" onClick={() => generateFirstAccess(broker.id)} disabled={Boolean(busy)}
                    className="h-10 rounded-2xl bg-ocean-700 px-4 text-sm font-semibold text-white disabled:opacity-60">
                    Gerar link de primeiro acesso
                  </button>
                  {firstAccess?.id === broker.id && (
                    <div className="w-full space-y-2">
                      <input aria-label="Link de primeiro acesso" readOnly value={firstAccess.url}
                        className="w-full rounded-xl border border-sand-200 px-3 py-2 text-sm" />
                      <button type="button" onClick={() => copyText(firstAccess.url)} className="text-sm font-semibold underline">
                        Copiar link privado
                      </button>
                      <p className="text-xs">Válido por até 7 dias. Pode ser reaberto até a confirmação do e-mail e da senha. Gerar outro link invalida o anterior.</p>
                    </div>
                  )}
                  {!broker.accessGrantedAt && (
                    <button
                      type="button"
                      onClick={() => removeOne(broker.id)}
                      disabled={busy === broker.id}
                      className="h-10 rounded-2xl border border-sand-200 px-4 text-sm font-semibold text-slate-600 disabled:opacity-60"
                    >
                      Remover
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
