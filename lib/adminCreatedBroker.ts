export const ADMIN_BROKER_LOGIN_DOMAIN = 'acesso.potilar.com.br';

export function isAdminCreatedBroker(user: {
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}) {
  return user.user_metadata?.admin_corretor === true
    && Boolean(user.email?.endsWith('@' + ADMIN_BROKER_LOGIN_DOMAIN));
}
