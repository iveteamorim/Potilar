import 'server-only';

import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';

function encryptionKey() {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error('Missing broker activation encryption key');
  return createHmac('sha256', secret).update('potilar-broker-activation-v1').digest();
}

export function sealBrokerPassword(password: string, context: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  cipher.setAAD(Buffer.from(context));
  const value = Buffer.concat([cipher.update(password, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), value]).toString('base64url');
}

export function openBrokerPassword(sealed: string, context: string) {
  const payload = Buffer.from(sealed, 'base64url');
  const cipher = createDecipheriv('aes-256-gcm', encryptionKey(), payload.subarray(0, 12));
  cipher.setAAD(Buffer.from(context));
  cipher.setAuthTag(payload.subarray(12, 28));
  return Buffer.concat([cipher.update(payload.subarray(28)), cipher.final()]).toString('utf8');
}

export async function sendBrokerActivation(email: string, url: string) {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) return false;
  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sender: { email: 'contato@potilar.com.br', name: 'PotiLar' },
        to: [{ email }],
        subject: 'Confirme seu acesso à PotiLar',
        textContent: 'Confirme seu novo e-mail na PotiLar em até 20 minutos: ' + url,
        tags: ['broker-activation']
      }),
      signal: AbortSignal.timeout(10000)
    });
    return response.ok;
  } catch {
    return false;
  }
}
