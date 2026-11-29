/**
 * Projected balances (end of month, lowest point, room per day) are shown in whole currency units, rounded down:
 * 1 990,01 € reads "1 990 €" and −574,95 € reads "− 575 €". Rounding down never overstates a balance and keeps a
 * negative balance negative. Amounts the user entered (a balance, a purchase) keep their cents.
 */
export function wholeUnits(units: number, exponent = 2): number {
  const unit = 10 ** exponent;
  return Math.floor(units / unit) * unit + 0; // "+ 0" turns -0 into 0
}
