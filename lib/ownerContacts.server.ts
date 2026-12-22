import { cache } from 'react';
import { createAdminClient } from './supabase/admin';
import { publicContactEmail } from './publicContactEmail';
import { isValidContactPhone, normalizeContactPhone } from './contactPhone';

export const channels = ['phone', 'whatsapp', 'email'];

export function selectedContacts(meta: Record<string, unknown> | undefined) {
  if (!Array.isArray(meta?.listing_contact_methods)) return null;
  const methods = meta.listing_contact_methods.filter((key): key is string => channels.includes(key));
  const raw = meta.public_listing_phone;
  const phone = typeof raw === 'string' && isValidContactPhone(raw) ? normalizeContactPhone(raw) : undefined;
  const email = typeof meta.public_listing_email === 'string' ? publicContactEmail(meta.public_listing_email) : undefined;
  return {
    contactMethods: methods,
    contactPhone: methods.includes('phone') ? phone : undefined,
    contactWhatsapp: methods.includes('whatsapp') ? phone : undefined,
    contactEmail: methods.includes('email') ? email : undefined
  };
}

export const ownerContacts = cache(async (id: string) => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  try {
    const { data, error } = await createAdminClient().auth.admin.getUserById(id);
    if (!error && data.user) {
      const meta = data.user.user_metadata;
      return { selected: selectedContacts(meta), legacyEmail: publicContactEmail(meta.public_listing_email) };
    }
  } catch {
    // Don't expose a previous contact when preferences cannot be checked.
  }
  return { selected: selectedContacts({ listing_contact_methods: [] }), legacyEmail: undefined };
});

export async function applyOwnerContacts<T extends { ownerId?: string }>(items: T[]) {
  return Promise.all(items.map(async item => {
    const contacts = item.ownerId && await ownerContacts(item.ownerId);
    return contacts && contacts.selected ? { ...item, ...contacts.selected } : item;
  }));
}
