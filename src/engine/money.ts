import { add, allocate, dinero, subtract, toSnapshot, type Dinero } from 'dinero.js';

/** "Money" layer: the only engine file that knows Dinero. Values are minor units (safe integers). */
export interface Currency {
  code: string;
  exponent: number;
}
export const EUR: Currency = { code: 'EUR', exponent: 2 };

function check(units: number): number {
  if (!Number.isSafeInteger(units))
    throw new RangeError('Money: safe integer expected (minor units)');
  return units;
}

export class Money {
  private constructor(private readonly d: Dinero<number>) {}

  static fromMinorUnits(units: number, currency: Currency = EUR): Money {
    check(units);
    return new Money(
      dinero({
        amount: units,
        currency: { code: currency.code, base: 10, exponent: currency.exponent },
      }),
    );
  }
  get minorUnits(): number {
    return toSnapshot(this.d).amount;
  }
  get currency(): Currency {
    const c = toSnapshot(this.d).currency;
    return { code: c.code, exponent: c.exponent };
  }
  plus(other: Money): Money {
    const r = new Money(add(this.d, other.d));
    check(r.minorUnits);
    return r;
  }
  minus(other: Money): Money {
    const r = new Money(subtract(this.d, other.d));
    check(r.minorUnits);
    return r;
  }
  /** Splits by integer ratios >= 0 (sum > 0); the parts always add up to the total. */
  allocate(ratios: number[]): Money[] {
    if (ratios.length === 0) throw new RangeError('allocate: no ratios');
    if (!ratios.every((r) => Number.isSafeInteger(r) && r >= 0))
      throw new RangeError('allocate: integer ratios >= 0 expected');
    if (ratios.every((r) => r === 0)) throw new RangeError('allocate: ratios sum to zero');
    return allocate(this.d, ratios).map((p) => new Money(p));
  }
  /**
   * Builds the decimal string from integers (no floats) and hands it to Intl for layout only.
   * `trimZeros` drops the decimals of whole amounts ("2 460 €" instead of "2 460,00 €").
   */
  format(locale = 'fr-FR', opts: { trimZeros?: boolean } = {}): string {
    const { amount, currency } = toSnapshot(this.d);
    const e = currency.exponent;
    const abs = String(Math.abs(amount)).padStart(e + 1, '0');
    const decimal = (amount < 0 ? '-' : '') + (e ? `${abs.slice(0, -e)}.${abs.slice(-e)}` : abs);
    const digits = opts.trimZeros && amount % 10 ** e === 0 ? 0 : e;
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currency.code,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(decimal as unknown as number);
  }
}
