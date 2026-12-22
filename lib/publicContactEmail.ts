import { ADMIN_BROKER_LOGIN_DOMAIN } from './adminCreatedBroker';
import { isPortfolioManagerEmail } from './portfolioManagerEmail';

export function publicContactEmail(value?: string | null, methods?: string[] | null) {
  if (typeof value !== 'string') return undefined;
  const email = value.trim();
  if (!email || (methods?.length && !methods.includes('email'))) return undefined;
  if (email.toLowerCase().endsWith('@' + ADMIN_BROKER_LOGIN_DOMAIN) || isPortfolioManagerEmail(email)) return undefined;
  return /^[^\s@?#&:<>]+@[^\s@?#&:<>]+\.[^\s@?#&:<>]+$/.test(email) ? email : undefined;
}
