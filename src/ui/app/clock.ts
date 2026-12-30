import type { Day } from '../../engine';

/** Local calendar day of the device, as YYYY-MM-DD (the engine itself never reads the clock). */
export function deviceToday(): Day {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The exact time, as stored with the online copy (ISO date and time). */
export const deviceNow = (): string => new Date().toISOString();
