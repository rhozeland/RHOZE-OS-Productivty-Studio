/**
 * Fixed locales so a CAD amount does not change shape between browsers.
 * The numbers themselves still come from CoinGecko.
 */

export function formatCad(value: number): string {
  return new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(value);
}

/** Pitch totals read as CA$10,000. Whole dollars drop the cents. */
export function formatCadShort(value: number): string {
  const whole = Number.isInteger(value);
  const amount = new Intl.NumberFormat("en-CA", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(value);
  return `CA$${amount}`;
}

export function formatUsd(value: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
}

export function formatSol(value: number): string {
  return `${value.toLocaleString("en-US", { maximumFractionDigits: 6 })} SOL`;
}

export function formatCompactUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: value >= 100 ? 0 : 2,
  }).format(value);
}

