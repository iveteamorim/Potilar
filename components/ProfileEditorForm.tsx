'use client';

import { useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { formatContactPhoneInput } from '@/lib/contactPhone';
import { buildPublicProfileSlug, getPublicProfilePath } from '@/lib/publicProfile';
import { slugify } from '@/lib/slugify';

type Props = {
  fullName: string;
  email?: string;
  contactEmail?: string;
  phone: string;
  publicSlug: string;
  accountType: string;
  userId: string;
  professionalFields?: ReactNode;
};

function getAccountTypeLabel(accountType: string) {
  if (accountType === 'corretor') return 'Corretor';
  if (accountType === 'imobiliaria') return 'Imobiliaria';
  return 'Particular';
}

export default function ProfileEditorForm({
  fullName,
  email,
  contactEmail,
  phone,
  publicSlug,
  accountType,
  userId,
  professionalFields
}: Props) {
  const router = useRouter();
  const isProfessional = accountType === 'corretor' || accountType === 'imobiliaria';

  const [name, setName] = useState(fullName);
  const [accountEmail, setAccountEmail] = useState(email ?? contactEmail ?? '');
  const [accountPhone, setAccountPhone] = useState(phone ? formatContactPhoneInput(phone) : '');
  const [accountStatus, setAccountStatus] = useState('');
  const [accountLoading, setAccountLoading] = useState(false);

  const [slug, setSlug] = useState(publicSlug || buildPublicProfileSlug(fullName, userId));
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);

  const [saved, setSaved] = useState({ name, accountEmail, accountPhone });

  async function saveAccount(field: 'name' | 'phone' | 'email' | 'both') {
    const changes = {
      ...(field === 'name' || field === 'both' ? { full_name: name } : {}),
      ...(field === 'phone' || field === 'both' ? { phone: accountPhone } : {}),
      ...(field === 'email' ? email === undefined ? { contact_email: accountEmail } : { email: accountEmail } : {})
    };
    setAccountLoading(true);
    setAccountStatus('');
    try {
      const response = await fetch('/api/profile/account', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(changes)
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Não foi possível salvar.');
      setSaved(previous => ({
        name: changes.full_name ?? previous.name,
        accountPhone: changes.phone ?? previous.accountPhone,
        accountEmail: field === 'email' ? accountEmail : previous.accountEmail
      }));
      setAccountStatus(payload.emailConfirmationSent ? 'Confirme a alteração no novo e-mail.' :
        field === 'email' ? 'E-mail de contato atualizado.' : field === 'name' ? 'Nome salvo.' :
        field === 'phone' ? 'Telefone salvo.' : 'Nome e telefone salvos.');
      router.refresh();
    } catch (error) {
      setAccountStatus(error instanceof Error ? error.message : 'Não foi possível salvar.');
    } finally {
      setAccountLoading(false);
    }
  }

  function saveButton(field: 'name' | 'phone' | 'email' | 'both', label: string) {
    return <button type="button" disabled={accountLoading} onClick={() => saveAccount(field)}
      className="mt-2 text-sm font-bold text-ocean-700 hover:underline disabled:opacity-50 dark:text-ocean-100">{label}</button>;
  }

  async function handlePublicSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isProfessional) return;

    setLoading(true);
    setStatus('');

    const normalizedSlug = slugify(slug);
    if (!normalizedSlug) {
      setStatus('Informe um endereco publico valido.');
      setLoading(false);
      return;
    }

    const response = await fetch('/api/profile/public', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        public_slug: normalizedSlug
      })
    });

    const payload = await response.json();
    setLoading(false);

    if (!response.ok) {
      setStatus(payload.error ?? 'Nao foi possivel salvar o perfil.');
      return;
    }

    setStatus('Endereço público atualizado.');
    router.refresh();
  }

  return (
    <div className="grid min-w-0 grid-cols-1 gap-6">
      <div className="glass-card space-y-5 p-6">
        <section className="space-y-5">
          <div>
            <h2 className="text-xl font-semibold text-slate-950 dark:text-white">Dados da conta</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Salve cada alteração separadamente.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">Nome</label>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="mt-2 w-full rounded-2xl border border-sand-200 bg-white px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
              {name !== saved.name && saveButton('name', 'Salvar nome')}
            </div>

            <div>
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">Tipo de conta</label>
              <input
                value={getAccountTypeLabel(accountType)}
                disabled
                className="mt-2 w-full rounded-2xl border border-sand-200 bg-sand-50 px-4 py-3 text-sm font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              />
            </div>


            <div>
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">{email === undefined ? 'E-mail de contato (opcional)' : 'E-mail de acesso'}</label>
              <input
                type="email"
                value={accountEmail}
                onChange={(event) => setAccountEmail(event.target.value)}
                className="mt-2 w-full rounded-2xl border border-sand-200 bg-white px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
              <p className="mt-1 text-xs text-slate-500">{email === undefined
                ? 'Aparece nas fichas sem outro contato ou com e-mail interno. Não altera seu acesso.'
                : 'Alterações precisam de confirmação no novo e-mail.'}</p>
              {accountEmail !== saved.accountEmail && saveButton('email', 'Salvar e-mail')}
            </div>

            <div>
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">Telefone</label>
              <input
                value={accountPhone}
                onChange={(event) => setAccountPhone(formatContactPhoneInput(event.target.value))}
                placeholder="+55 84 96972-4141"
                inputMode="tel"
                maxLength={20}
                className="mt-2 w-full rounded-2xl border border-sand-200 bg-white px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
              {accountPhone !== saved.accountPhone && saveButton('phone', 'Salvar telefone')}
            </div>
          </div>

          {name !== saved.name && accountPhone !== saved.accountPhone && saveButton('both', 'Salvar nome e telefone')}
          <p role="status" className="text-sm font-semibold text-ocean-700">{accountLoading ? 'Salvando...' : accountStatus}</p>
        </section>
        {professionalFields}
      </div>

      {isProfessional && (
        <form onSubmit={handlePublicSubmit} className="glass-card space-y-4 p-6">
          <div>
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">Endereco publico</label>
            <div className="mt-2 flex min-w-0 flex-col gap-2 text-sm text-slate-500 sm:flex-row sm:items-center">
              <span>potilar.com.br{getPublicProfilePath('')}</span>
              <input
                value={slug}
                onChange={(event) => setSlug(event.target.value)}
                className="w-full min-w-0 flex-1 rounded-2xl border border-sand-200 bg-white px-4 py-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>

          {status && <p className="text-sm font-semibold text-ocean-700">{status}</p>}
          <button type="submit" disabled={loading} className="rounded-2xl bg-ocean-700 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60">
            {loading ? 'Salvando...' : 'Salvar endereço público'}
          </button>
        </form>
      )}
    </div>
  );
}
