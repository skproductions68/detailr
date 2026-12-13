// currency.js
// Single source of truth for money formatting across the app.
// The shop's currency code and locale live in shop_settings
// (currency, locale); applyTheme() calls setMoneyLocale().

export const CURRENCIES = [
  { code: "AED", label: "AED — UAE Dirham" },
  { code: "SAR", label: "SAR — Saudi Riyal" },
  { code: "USD", label: "USD — US Dollar" },
  { code: "QAR", label: "QAR — Qatari Riyal" },
  { code: "PKR", label: "PKR — Pakistani Rupee" },
  { code: "MYR", label: "MYR — Malaysian Ringgit" },
  { code: "INR", label: "INR — Indian Rupee" },
  { code: "GBP", label: "GBP — British Pound" },
  { code: "EUR", label: "EUR — Euro" },
];

let moneyLocale;
export function setMoneyLocale(locale) {
  moneyLocale = locale || undefined;
}

// Format a number as money in the given currency code.
// null/undefined means "price on request".
export function formatMoney(amount, currency = "AED") {
  if (amount === null || amount === undefined) return "On request";
  const n = Number(amount) || 0;
  try {
    return new Intl.NumberFormat(moneyLocale, {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(n);
  } catch {
    // Unknown currency code or locale — show the number with the code prefixed.
    return `${currency} ${n.toLocaleString()}`;
  }
}
