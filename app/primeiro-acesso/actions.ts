'use server';

import { redirect } from 'next/navigation';
import { readAdminReturnSession } from '@/lib/adminReturnSession';
import { invitedBroker } from '@/lib/firstAccess.server';

export async function checkFirstAccess(_previous: string, formData: FormData) {
  if (readAdminReturnSession()) redirect('/primeiro-acesso?estado=admin');
  const token = String(formData.get('token') ?? '');
  let valid = false;
  try {
    valid = Boolean(await invitedBroker(token));
  } catch {
    redirect('/primeiro-acesso?estado=tente-novamente');
  }
  if (!valid) redirect('/primeiro-acesso?estado=invalido');
  return token;
}
