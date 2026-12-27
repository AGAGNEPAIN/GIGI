import { describe, expect, it } from 'vitest';
import {
  INVITE_KEY,
  INVITE_PAUSE_DAYS,
  inviteRefused,
  refuseInvite,
} from '../../../src/ui/app/install-invite';

const DAY = 86_400_000;
const store = () => {
  const values = new Map<string, string>();
  return {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => void values.set(k, v),
  };
};

describe('refusal of the invitation to install', () => {
  it('is remembered for a while, then forgotten', () => {
    const s = store();
    const now = Date.parse('2026-12-27');
    expect(inviteRefused(s, now)).toBe(false);
    refuseInvite(s, now);
    expect(inviteRefused(s, now + (INVITE_PAUSE_DAYS - 1) * DAY)).toBe(true);
    expect(inviteRefused(s, now + INVITE_PAUSE_DAYS * DAY)).toBe(false);
  });
  it('survives a broken or missing storage', () => {
    const s = store();
    s.setItem(INVITE_KEY, 'abc');
    expect(inviteRefused(s, 0)).toBe(false);
    expect(inviteRefused(undefined, 0)).toBe(false);
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(inviteRefused(broken, 0)).toBe(false);
    expect(() => refuseInvite(broken, 0)).not.toThrow();
  });
});
