import { cleanEntry, entryAmount } from '../home-checkpoint-simulate/checkpoint-model';

/** The typed balance in minor units; negative with the "overdrawn" switch or a typed minus sign. */
export function openingAmount(text: string, overdrawn: boolean): number | undefined {
  const amount = entryAmount(cleanEntry(text));
  if (amount === undefined) return undefined;
  return overdrawn ? 0 - Math.abs(amount) : amount;
}
