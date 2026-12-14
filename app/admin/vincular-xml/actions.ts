'use server';
import { adminOnly } from './access';
import { previewLinks, saveLinks } from '@/lib/crmSync.server';
import { revalidatePath } from 'next/cache';

export async function preview(owner: string, url: string) {
  await adminOnly();
  if (!/^[a-f0-9-]{36}$/.test(owner)) return null;
  try {
    return await previewLinks(owner, url);
  } catch {
    return null;
  }
}
export async function confirm(owner: string, url: string, digest: string, pairs: [string, string][]) {
  await adminOnly();
  if (!/^[a-f0-9-]{36}$/.test(owner) || !Array.isArray(pairs) || !pairs.length || pairs.length > 400)
    return false;
  try {
    await saveLinks(owner, url, digest, pairs);
  } catch {
    return false;
  }
  revalidatePath('/mi-cuenta/importar');
  revalidatePath('/admin/vincular-xml');
  return true;
}
