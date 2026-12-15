export const FALLBACK_CURRENCY = 'USD';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'RUB', 'KZT', 'UAH', 'BYN', 'PLN', 'TRY', 'GEL', 'AMD'];

export function getCurrencyOptions(current) {
  const codes = !current || CURRENCIES.includes(current) ? CURRENCIES : [current, ...CURRENCIES];
  return codes.map((code) => ({ value: code, label: code }));
}

export function formatAmount(amount, currency) {
  if (!currency) return String(amount);
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
}

export function formatRange(from, to, currency) {
  if (from != null && to != null) return `${formatAmount(from, currency)} – ${formatAmount(to, currency)}`;
  if (from != null) return `from ${formatAmount(from, currency)}`;
  if (to != null) return `up to ${formatAmount(to, currency)}`;
  return 'Not set';
}
