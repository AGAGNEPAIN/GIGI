import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  ACCESS_MS,
  BASE_URL,
  CODE_MS,
  FRESH_SIGN_IN_MS,
  GRANT_MS,
  MCP_URL,
  REUSE_MS,
  SCOPE,
} from './config';
import { assistantOf, registering, type Assistant } from './clients';
import type { Accounts, Grant, Store } from './store';

/**
 * The sign-in between an assistant (Claude, Muse) and GIGI: OAuth 2.1 with PKCE, as the MCP specification asks. Who the user is comes from
 * Google, through Firebase, like in the app. Which assistants are accepted is in clients.ts.
 */

export const RESOURCE_METADATA = {
  resource: MCP_URL,
  authorization_servers: [BASE_URL],
  scopes_supported: [SCOPE],
  bearer_methods_supported: ['header'],
  resource_name: 'GIGI',
};

export const SERVER_METADATA = {
  issuer: BASE_URL,
  authorization_endpoint: `${BASE_URL}/authorize`,
  token_endpoint: `${BASE_URL}/token`,
  registration_endpoint: `${BASE_URL}/register`,
  // Every connection can be renewed; some assistants only do it when they see this one.
  scopes_supported: [SCOPE, 'offline_access'],
  response_types_supported: ['code'],
  response_modes_supported: ['query'],
  grant_types_supported: ['authorization_code', 'refresh_token'],
  token_endpoint_auth_methods_supported: ['none'],
  code_challenge_methods_supported: ['S256'],
  client_id_metadata_document_supported: true,
  authorization_response_iss_parameter_supported: true,
};

export interface OAuthDeps {
  store: Store;
  accounts: Accounts;
  /** Addresses allowed to connect, in lower case. */
  allowed: ReadonlySet<string>;
  /** Milliseconds. */
  now: () => number;
  /** Fetches the document of a client. */
  fetch: typeof fetch;
}

/** An error of the protocol, as OAuth names it. */
export class OAuthError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

const hash = (text: string) => createHash('sha256').update(text).digest('hex');
const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const random = (bytes: number) => randomBytes(bytes).toString('hex');

// ---------------------------------------------------------------------------------------------------------------
// Who asks

const LOOPBACK = new Set(['localhost', '127.0.0.1']);

/** Without its port: a program of the computer listens on whichever one is free. */
function comparable(uri: string): string | undefined {
  if (!URL.canParse(uri)) return undefined;
  const url = new URL(uri);
  if (url.protocol === 'http:' && LOOPBACK.has(url.hostname)) url.port = '';
  return url.href;
}

async function checkClient(
  d: OAuthDeps,
  clientId: string,
  redirectUri: string,
): Promise<Assistant> {
  const refused = (why: string) => new OAuthError('invalid_client', why);
  const assistant = assistantOf(clientId);
  if (!assistant) throw refused('This application cannot connect to GIGI');
  const uris =
    assistant.registered?.clientId === clientId
      ? assistant.registered.redirectUris
      : await published(d, clientId);
  const asked = comparable(redirectUri);
  if (asked === undefined || !uris.some((u) => comparable(u) === asked))
    throw refused('redirect_uri is not one of this client');
  return assistant;
}

/** The addresses in the document of a client. `clientId` was checked: it is one of an assistant. */
async function published(d: OAuthDeps, clientId: string): Promise<string[]> {
  let document: { client_id?: unknown; redirect_uris?: unknown };
  try {
    const answer = await d.fetch(clientId, {
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (!answer.ok) throw new Error(`status ${answer.status}`);
    document = (await answer.json()) as typeof document;
  } catch {
    throw new OAuthError('temporarily_unavailable', 'The client document is unreachable', 503);
  }
  if (document?.client_id !== clientId || !Array.isArray(document.redirect_uris))
    throw new OAuthError('invalid_client', 'The document of the client is not valid');
  return document.redirect_uris.filter((u) => typeof u === 'string');
}

/** Registration (RFC 7591): only says to an assistant which identifier is already its own. */
export function register(body: string): object {
  let asked: { redirect_uris?: unknown } | null;
  try {
    asked = JSON.parse(body) as typeof asked;
  } catch {
    throw new OAuthError('invalid_client_metadata', 'The body is not valid JSON');
  }
  const uris = Array.isArray(asked?.redirect_uris) ? asked.redirect_uris : [];
  const assistant = registering(uris);
  if (!assistant) {
    // Not secret, and the only way to know that an assistant changed its address.
    console.warn('registration refused', JSON.stringify(uris).slice(0, 300));
    throw new OAuthError('invalid_redirect_uri', 'This application cannot connect to GIGI');
  }
  return {
    client_id: assistant.registered!.clientId,
    client_name: assistant.name,
    redirect_uris: uris,
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    token_endpoint_auth_method: 'none',
    scope: SCOPE,
  };
}

export interface AuthRequest {
  assistant: Assistant;
  clientId: string;
  redirectUri: string;
  challenge: string;
  state?: string;
}

/** Checks what an assistant asks for. Nothing is sent to an address that was not checked. */
export async function readRequest(d: OAuthDeps, query: URLSearchParams): Promise<AuthRequest> {
  const need = (name: string) => {
    const values = query.getAll(name);
    if (values.length !== 1 || values[0] === '')
      throw new OAuthError('invalid_request', `${name} is missing or repeated`);
    return values[0]!;
  };
  const clientId = need('client_id');
  const redirectUri = need('redirect_uri');
  const assistant = await checkClient(d, clientId, redirectUri);
  if (need('response_type') !== 'code')
    throw new OAuthError('unsupported_response_type', 'response_type must be code');
  const challenge = need('code_challenge');
  if (need('code_challenge_method') !== 'S256' || !/^[\w-]{43}$/.test(challenge))
    throw new OAuthError('invalid_request', 'PKCE with S256 is required');
  checkResource(query);
  const state = query.get('state');
  return { assistant, clientId, redirectUri, challenge, ...(state === null ? {} : { state }) };
}

function checkResource(params: URLSearchParams): void {
  const resource = params.get('resource');
  if (resource !== null && resource !== MCP_URL)
    throw new OAuthError('invalid_target', `resource must be ${MCP_URL}`);
}

// ---------------------------------------------------------------------------------------------------------------
// The user agrees

export type Approval =
  { redirect: string } | { refused: 'account' | 'sign-in' /** Too old, or not valid. */ };

/** The user signed in with Google on the approval page: gives the assistant its code, by way of the browser. */
export async function approve(
  d: OAuthDeps,
  query: URLSearchParams,
  idToken: string,
): Promise<Approval> {
  const request = await readRequest(d, query);
  const signIn = await d.accounts.verify(idToken);
  if (!signIn || signIn.provider !== 'google.com' || d.now() - signIn.at > FRESH_SIGN_IN_MS)
    return { refused: 'sign-in' };
  if (!signIn.verified || !d.allowed.has(signIn.email)) return { refused: 'account' };
  const code = random(32);
  await d.store.addCode(hash(code), {
    uid: signIn.uid,
    clientId: request.clientId,
    redirectUri: request.redirectUri,
    challenge: request.challenge,
    expiresAt: d.now() + CODE_MS,
  });
  const redirect = new URL(request.redirectUri);
  redirect.searchParams.set('code', code);
  if (request.state !== undefined) redirect.searchParams.set('state', request.state);
  redirect.searchParams.set('iss', BASE_URL);
  return { redirect: redirect.href };
}

// ---------------------------------------------------------------------------------------------------------------
// Tokens: "<id of the grant>.<secret>"

const TOKEN = /^([0-9a-f]{32})\.([0-9a-f]{64})$/;
const parseToken = (token: string) => {
  const match = TOKEN.exec(token);
  return match ? { id: match[1]!, hash: hash(match[2]!) } : undefined;
};

const accessMs = (clientId: string) => assistantOf(clientId)?.accessMs ?? ACCESS_MS;

const answer = (id: string, access: string, refresh: string, clientId: string) => ({
  access_token: `${id}.${access}`,
  token_type: 'Bearer',
  expires_in: accessMs(clientId) / 1000,
  refresh_token: `${id}.${refresh}`,
  scope: SCOPE,
});
export type TokenAnswer = ReturnType<typeof answer>;

/** The token address: exchanges a code, or renews a connection. */
export async function token(d: OAuthDeps, form: URLSearchParams): Promise<TokenAnswer> {
  checkResource(form);
  const type = form.get('grant_type');
  if (type === 'authorization_code') return exchange(d, form);
  if (type === 'refresh_token') return renew(d, form);
  throw new OAuthError('unsupported_grant_type', 'grant_type is not supported');
}

const invalid = () => new OAuthError('invalid_grant', 'The code or the token is no longer valid');

async function exchange(d: OAuthDeps, form: URLSearchParams): Promise<TokenAnswer> {
  const code = await d.store.takeCode(hash(form.get('code') ?? ''));
  const verifier = form.get('code_verifier') ?? '';
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  if (
    !code ||
    code.expiresAt <= d.now() ||
    code.clientId !== form.get('client_id') ||
    code.redirectUri !== form.get('redirect_uri') ||
    !same(code.challenge, challenge)
  )
    throw invalid();
  const [id, access, refresh] = [random(16), random(32), random(32)];
  await d.store.addGrant(id, {
    uid: code.uid,
    clientId: code.clientId,
    access: [{ hash: hash(access), expiresAt: d.now() + accessMs(code.clientId) }],
    refresh: hash(refresh),
    expiresAt: d.now() + GRANT_MS,
  });
  return answer(id, access, refresh, code.clientId);
}

async function renew(d: OAuthDeps, form: URLSearchParams): Promise<TokenAnswer> {
  const given = parseToken(form.get('refresh_token') ?? '');
  if (!given) throw invalid();
  const now = d.now();
  const [access, refresh] = [random(32), random(32)];
  let renewed: string | undefined;
  await d.store.changeGrant(given.id, (grant): Grant | 'delete' | 'keep' => {
    renewed = undefined; // Firestore may run this again.
    if (grant.clientId !== form.get('client_id')) return 'keep';
    if (grant.expiresAt <= now) return 'delete';
    const current = same(grant.refresh, given.hash);
    const replaced = grant.replaced && same(grant.replaced.hash, given.hash);
    // An old token that comes back was copied by someone: the connection ends for everyone. Only the one just before
    // is forgiven, for a short while. An older one counts too: only an assistant ever knew the identifier of the grant.
    if (!current && !(replaced && now - grant.replaced!.at <= REUSE_MS)) return 'delete';
    renewed = grant.clientId;
    return {
      uid: grant.uid,
      clientId: grant.clientId,
      // Requests already on their way keep working with the token before, for an hour at most.
      access: [
        ...grant.access
          .filter((a) => a.expiresAt > now)
          .slice(-2)
          .map((a) => ({ ...a, expiresAt: Math.min(a.expiresAt, now + ACCESS_MS) })),
        { hash: hash(access), expiresAt: now + accessMs(grant.clientId) },
      ],
      refresh: hash(refresh),
      replaced: current ? { hash: grant.refresh, at: now } : grant.replaced!,
      expiresAt: now + GRANT_MS,
    };
  });
  if (!renewed) throw invalid();
  return answer(given.id, access, refresh, renewed);
}

/** The account a request comes from; undefined when the assistant must ask the user to sign in again. */
export async function authenticate(
  d: OAuthDeps,
  authorization: string | null,
): Promise<{ uid: string; clientId: string } | undefined> {
  const given = parseToken(/^Bearer +(\S+)$/i.exec(authorization ?? '')?.[1] ?? '');
  const grant = given && (await d.store.grant(given.id));
  const now = d.now();
  if (!grant || grant.expiresAt <= now) return undefined;
  if (!grant.access.some((a) => a.expiresAt > now && same(a.hash, given.hash))) return undefined;
  // Looked up every time: a deleted account, or one taken off the list, loses its access at once.
  const email = await d.accounts.email(grant.uid);
  if (email === undefined || !d.allowed.has(email)) return undefined;
  return { uid: grant.uid, clientId: grant.clientId };
}
