import { channels } from '@/lib/ownerContacts.server';
import { publicContactEmail } from '@/lib/publicContactEmail';
import { isAdminCreatedBroker } from '@/lib/adminCreatedBroker';
import { isPortfolioManagerEmail } from '@/lib/portfolioManagerEmail';
import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { isValidContactPhone, normalizeContactPhone } from '@/lib/contactPhone';

type ProfileAccountBody = {
  contact_methods?: string[];
  full_name?: string | null;
  contact_email?: string | null;
  email?: string | null;
  phone?: string | null;
};

export async function PATCH(request: Request) {
  const supabase = createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
  }

  const body = (await request.json()) as ProfileAccountBody;
  const fullName = String(body.full_name ?? '').trim();
  const managed = isAdminCreatedBroker(user) || isPortfolioManagerEmail(user.email);
  const editEmail = body.email !== undefined && !managed;
  const editContact = managed && body.contact_email !== undefined;
  const contactEmail = String(body.contact_email ?? '').trim();
  if (editContact && contactEmail && (contactEmail.length > 254 || !publicContactEmail(contactEmail))) {
    return NextResponse.json({ error: 'Informe um e-mail de contato válido.' }, { status: 400 });
  }
  const nextEmail = String(body.email ?? '').trim().toLowerCase();
  const phone = normalizeContactPhone(String(body.phone ?? ''));

  if (body.full_name !== undefined && !fullName) {
    return NextResponse.json({ error: 'Informe seu nome.' }, { status: 400 });
  }

  if (editEmail && (!nextEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail))) {
    return NextResponse.json({ error: 'Informe um email válido.' }, { status: 400 });
  }

  if (phone && !isValidContactPhone(phone)) {
    return NextResponse.json({ error: 'Informe o telefone com DDI, por exemplo +55 84 96972-4141 ou +55 84 3443-5655.' }, { status: 400 });
  }

  const methods = body.contact_methods;
  if (methods !== undefined && (!Array.isArray(methods) || methods.some(key => !channels.includes(key)))) {
    return NextResponse.json({ error: 'Escolha formas de contato válidas.' }, { status: 400 });
  }
  const metadata: Record<string, unknown> = {};
  if (methods) {
    const needsPhone = methods.includes('phone') || methods.includes('whatsapp');
    if (needsPhone && !phone) return NextResponse.json({ error: 'Informe o número para telefone ou WhatsApp.' }, { status: 400 });
    const address = managed ? contactEmail : user.email_confirmed_at ? publicContactEmail(user.email) : undefined;
    if (methods.includes('email') && !address) return NextResponse.json({ error: 'Informe um e-mail válido para receber contatos.' }, { status: 400 });
    metadata.listing_contact_methods = [...new Set(methods)];
    metadata.public_listing_phone = needsPhone ? phone : null;
    if (!managed) metadata.public_listing_email = methods.includes('email') ? address : null;
  } else if (body.phone !== undefined && Array.isArray(user.user_metadata?.listing_contact_methods)
    && user.user_metadata.listing_contact_methods.some((key: string) => key === 'phone' || key === 'whatsapp')) {
    metadata.public_listing_phone = phone || null;
  }
  if (editContact) metadata.public_listing_email = contactEmail || null;

  const changes: { full_name?: string; phone?: string | null } = {};
  if (body.full_name !== undefined) changes.full_name = fullName;
  if (body.phone !== undefined) changes.phone = phone || null;
  if (Object.keys(changes).length) {
    const { error } = await supabase.from('profiles').update(changes).eq('id', user.id).select('id').single();
    if (error) return NextResponse.json({ error: 'Não foi possível salvar os dados.' }, { status: 500 });
  }

  if (Object.keys(metadata).length) {
    const { error } = await supabase.auth.updateUser({ data: metadata });
    if (error) return NextResponse.json({ error: 'Não foi possível salvar as preferências de contato.' }, { status: 500 });
  }

  let emailConfirmationSent = false;
  if (editEmail && nextEmail !== (user.email ?? '').toLowerCase()) {
    const { error: emailError } = await supabase.auth.updateUser({ email: nextEmail });

    if (emailError) {
      return NextResponse.json({ error: emailError.message || 'Não foi possível alterar o email.' }, { status: 500 });
    }

    emailConfirmationSent = true;
  }

  revalidatePath('/mi-cuenta');
  revalidatePath('/mi-cuenta/perfil');

  return NextResponse.json({ ok: true, emailConfirmationSent });
}
