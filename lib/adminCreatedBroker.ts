export const ADMIN_BROKER_LOGIN_DOMAIN = 'acesso.potilar.com.br';

export function isAdminCreatedBroker(user: {
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}) {
  return user.user_metadata?.admin_corretor === true
    && Boolean(user.email?.endsWith('@' + ADMIN_BROKER_LOGIN_DOMAIN));
}

export function isPreparedBroker(user: Parameters<typeof isAdminCreatedBroker>[0] & {
  app_metadata?: Record<string, unknown> | null;
}) {
  return isAdminCreatedBroker(user) || user.app_metadata?.potilar_prepared_broker === true;
}

export function isPreparedAgency(user: Parameters<typeof isPreparedBroker>[0]) {
  return isPreparedBroker(user) && (
    user.app_metadata?.potilar_prepared_account_type === 'imobiliaria'
    || (isAdminCreatedBroker(user) && Boolean(user.email?.startsWith('imobiliaria.')))
  );
}

export function isPendingPreparedAgency(user: Parameters<typeof isPreparedAgency>[0], accountType?: string | null) {
  return accountType !== 'imobiliaria' && isPreparedAgency(user);
}

export function hasPendingProfessionalDocuments(user: Parameters<typeof isPreparedAgency>[0], accountType?: string | null) {
  return (accountType === 'particular' && isPreparedBroker(user)) || isPendingPreparedAgency(user, accountType);
}
