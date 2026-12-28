// All money in the game is an integer number of cents.
export const fmt = (cents) => {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.round(cents));
  return `${sign}$${Math.floor(abs / 100).toLocaleString('en-US')}.${String(abs % 100).padStart(2, '0')}`;
};
// Short form for large totals: $1,250 / $12.4k / $1.25M
export const fmtShort = (cents) => {
  const d = Math.abs(cents) / 100, sign = cents < 0 ? '-' : '';
  if (d >= 1e6) return `${sign}$${(d / 1e6).toFixed(2)}M`;
  if (d >= 1e4) return `${sign}$${(d / 1e3).toFixed(1)}k`;
  return fmt(cents);
};
export const CHIPS = [10000, 5000, 2000, 1000, 500, 100, 50, 25, 10, 5, 1];   // cash denominations in cents
