import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import { assertionIsValid, fromBase64Url, toBase64Url } from '../../../src/device/webauthn';

const enc = new TextEncoder();
const challenge = new Uint8Array([1, 2, 3, 4, 250, 251, 252, 253]);

function clientData(over: Record<string, unknown> = {}): Uint8Array {
  return enc.encode(
    JSON.stringify({
      type: 'webauthn.get',
      challenge: toBase64Url(challenge),
      origin: 'x',
      ...over,
    }),
  );
}
function authData(flags: number, length = 37): Uint8Array {
  const a = new Uint8Array(length);
  a[32] = flags;
  return a;
}

describe('base64url', () => {
  it('round-trips any bytes, with no padding or unsafe characters', () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 64 }), (bytes) => {
        const text = toBase64Url(bytes);
        expect(text).toMatch(/^[A-Za-z0-9_-]*$/);
        expect([...fromBase64Url(text)]).toEqual([...bytes]);
      }),
    );
  });
});

describe('assertionIsValid', () => {
  it('accepts a fresh assertion with user present and verified', () => {
    expect(
      assertionIsValid({
        clientDataJSON: clientData(),
        authenticatorData: authData(0x05),
        challenge,
      }),
    ).toBe(true);
  });
  it('refuses a user that was present but not verified', () => {
    expect(
      assertionIsValid({
        clientDataJSON: clientData(),
        authenticatorData: authData(0x01),
        challenge,
      }),
    ).toBe(false);
  });
  it('refuses another challenge (replay)', () => {
    expect(
      assertionIsValid({
        clientDataJSON: clientData({ challenge: toBase64Url(new Uint8Array([9, 9])) }),
        authenticatorData: authData(0x05),
        challenge,
      }),
    ).toBe(false);
  });
  it('refuses another ceremony type', () => {
    expect(
      assertionIsValid({
        clientDataJSON: clientData({ type: 'webauthn.create' }),
        authenticatorData: authData(0x05),
        challenge,
      }),
    ).toBe(false);
  });
  it('refuses truncated or unreadable data', () => {
    expect(
      assertionIsValid({
        clientDataJSON: clientData(),
        authenticatorData: authData(0x05, 20),
        challenge,
      }),
    ).toBe(false);
    expect(
      assertionIsValid({
        clientDataJSON: enc.encode('not json'),
        authenticatorData: authData(0x05),
        challenge,
      }),
    ).toBe(false);
  });
});
