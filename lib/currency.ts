/** The app records every receipt in Canadian dollars. */
export const APP_CURRENCY = 'CAD';

/** Formats an amount as money, e.g. $12.50 for CAD or US$12.50 for USD. */
export function formatMoney(amount: number, currency: string | null | undefined = APP_CURRENCY) {
  return new Intl.NumberFormat('en-CA', {
    style: 'currency',
    currency: currency || APP_CURRENCY,
  }).format(amount);
}
