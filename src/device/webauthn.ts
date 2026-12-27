/**
 * Biometrics on the web: a WebAuthn platform credential (Face ID, fingerprint, device PIN of the phone) used as a
 * convenience in addition to the PIN. There is no server, so nothing here proves anything to a third party: the
 * authenticator checks the user (userVerification "required") and we check, locally, that the answer is a fresh
 * assertion for our credential with the "user verified" flag set. It is a local gate, not remote authentication.
 * Every failure or cancellation resolves to "no biometric": the caller falls back to the PIN without an error.
 */

export interface WebAuthnApi {
  /** A built-in authenticator that verifies the user is available (and the context is secure). */
  available(): Promise<boolean>;
  /** Creates a platform credential. Needs a user gesture. Returns its id (base64url), or undefined. */
  create(): Promise<string | undefined>;
  /** Asks the user to verify. True only for a valid, user-verified assertion of this credential. */
  authenticate(credentialId: string): Promise<boolean>;
}

const TIMEOUT_MS = 60_000;
const FLAG_USER_PRESENT = 0x01;
const FLAG_USER_VERIFIED = 0x04;

export function toBase64Url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const padded = text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4);
  const s = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/**
 * Local checks of an assertion: it answers our challenge for a "webauthn.get" ceremony, and the authenticator says
 * the user was present and verified (flags byte at offset 32 of the authenticator data).
 */
export function assertionIsValid(input: {
  clientDataJSON: Uint8Array;
  authenticatorData: Uint8Array;
  challenge: Uint8Array;
}): boolean {
  try {
    const client = JSON.parse(new TextDecoder().decode(input.clientDataJSON)) as {
      type?: unknown;
      challenge?: unknown;
    };
    if (client.type !== 'webauthn.get') return false;
    if (client.challenge !== toBase64Url(input.challenge)) return false;
    if (input.authenticatorData.length < 37) return false;
    const flags = input.authenticatorData[32]!;
    return (flags & FLAG_USER_PRESENT) !== 0 && (flags & FLAG_USER_VERIFIED) !== 0;
  } catch {
    return false;
  }
}

function randomBytes(n: number): Uint8Array<ArrayBuffer> {
  return globalThis.crypto.getRandomValues(new Uint8Array(new ArrayBuffer(n)));
}

export class BrowserWebAuthn implements WebAuthnApi {
  async available(): Promise<boolean> {
    try {
      if (typeof window === 'undefined' || !window.isSecureContext) return false;
      if (typeof PublicKeyCredential === 'undefined' || !navigator.credentials) return false;
      return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch {
      return false;
    }
  }

  async create(): Promise<string | undefined> {
    try {
      const credential = (await navigator.credentials.create({
        publicKey: {
          rp: { name: 'GIGI' },
          user: { id: randomBytes(16), name: 'gigi', displayName: 'GIGI' },
          challenge: randomBytes(32),
          pubKeyCredParams: [
            { type: 'public-key', alg: -7 },
            { type: 'public-key', alg: -257 },
          ],
          authenticatorSelection: {
            authenticatorAttachment: 'platform',
            userVerification: 'required',
            residentKey: 'discouraged',
          },
          attestation: 'none',
          timeout: TIMEOUT_MS,
        },
      })) as PublicKeyCredential | null;
      return credential ? toBase64Url(new Uint8Array(credential.rawId)) : undefined;
    } catch {
      return undefined;
    }
  }

  async authenticate(credentialId: string): Promise<boolean> {
    try {
      const challenge = randomBytes(32);
      const id = fromBase64Url(credentialId);
      const credential = (await navigator.credentials.get({
        publicKey: {
          challenge,
          allowCredentials: [{ type: 'public-key', id, transports: ['internal'] }],
          userVerification: 'required',
          timeout: TIMEOUT_MS,
        },
      })) as PublicKeyCredential | null;
      if (!credential || toBase64Url(new Uint8Array(credential.rawId)) !== credentialId)
        return false;
      const response = credential.response as AuthenticatorAssertionResponse;
      return assertionIsValid({
        clientDataJSON: new Uint8Array(response.clientDataJSON),
        authenticatorData: new Uint8Array(response.authenticatorData),
        challenge,
      });
    } catch {
      return false;
    }
  }
}
