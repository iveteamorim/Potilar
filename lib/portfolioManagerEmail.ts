export function isPortfolioManagerEmail(value?: string | null) {
  const managerEmail = process.env.BROKER_PORTFOLIO_MANAGER_EMAIL?.trim().toLowerCase();
  return Boolean(managerEmail && value?.trim().toLowerCase() === managerEmail);
}
