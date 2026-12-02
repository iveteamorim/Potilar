import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';

async function requireAdmin() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/admin/comunicados');
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (profile?.role !== 'admin') redirect('/mi-cuenta');
}

async function publishAnnouncement(formData: FormData) {
  'use server';
  await requireAdmin();
  const title = String(formData.get('title') ?? '').trim();
  const body = String(formData.get('body') ?? '').trim();
  if (!title || title.length > 100 || !body || body.length > 1500) redirect('/admin/comunicados?estado=erro');

  const { error } = await createAdminClient().from('broker_announcements').insert({ title, body });
  redirect('/admin/comunicados?estado=' + (error ? 'erro' : 'publicado'));
}

export default async function AdminAnnouncements({ searchParams }: { searchParams?: { estado?: string } }) {
  await requireAdmin();
  return <main className="section-padding">
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-3xl font-semibold">Comunicados</h1>
      <p>Envie um aviso para as contas profissionais atuais da PotiLar.</p>
      {searchParams?.estado === 'publicado' && <p role="status">Comunicado publicado.</p>}
      {searchParams?.estado === 'erro' && <p role="alert">N&atilde;o foi poss&iacute;vel publicar o comunicado.</p>}
      <form action={publishAnnouncement} className="space-y-4">
        <label className="block font-semibold">T&iacute;tulo
          <input name="title" required maxLength={100} className="mt-1 w-full rounded-xl border border-sand-200 px-3 py-2" />
        </label>
        <label className="block font-semibold">Mensagem
          <textarea name="body" required maxLength={1500} rows={5} className="mt-1 w-full rounded-xl border border-sand-200 px-3 py-2" />
        </label>
        <button type="submit" className="rounded-xl bg-ocean-700 px-5 py-3 font-semibold text-white">Publicar comunicado</button>
      </form>
    </div>
  </main>;
}
