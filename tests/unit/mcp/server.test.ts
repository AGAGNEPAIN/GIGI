import { createHash } from 'node:crypto';
import {
  Client,
  StreamableHTTPClientTransport,
  UnauthorizedError,
  type OAuthClientProvider,
  type OAuthTokens,
} from '@modelcontextprotocol/client';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../mcp/app';
import {
  ACCESS_MS,
  BASE_URL,
  CODE_MS,
  DAILY_REQUESTS,
  GRANT_MS,
  MCP_URL,
  REUSE_MS,
} from '../../../mcp/config';
import { MemoryStore } from '../../../mcp/memory-store';
import type { SignIn } from '../../../mcp/store';
import { FICTIONAL_TODAY, fictionalBudget } from '../../../src/demo/fiction';

const CLIENT = 'https://claude.ai/oauth/mcp-oauth-client-metadata';
const CALLBACK = 'https://claude.ai/api/mcp/auth_callback';
const CODE_CLIENT = 'https://claude.ai/oauth/claude-code-client-metadata';
const MUSE = 'https://muse.ai/oauth/client.json';
const MUSE_CALLBACK = 'https://muse.ai/api/hatch/oauth/callback';
const OLD_MUSE_CALLBACK = 'https://agent.meta.ai/api/hatch/oauth/callback';
const DOCUMENTS: Record<string, object> = {
  [CLIENT]: { client_id: CLIENT, redirect_uris: [CALLBACK] },
  [CODE_CLIENT]: {
    client_id: CODE_CLIENT,
    redirect_uris: ['http://localhost/callback', 'http://127.0.0.1/callback'],
  },
  [MUSE]: { client_id: MUSE, redirect_uris: [MUSE_CALLBACK] },
  'https://claude.ai/oauth/liar': { client_id: CLIENT, redirect_uris: [CALLBACK] },
};
const VERIFIER = 'v'.repeat(50);
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');

let now: number;
let store: MemoryStore;
let users: Map<string, string>;
let fetched: string[];
let app: (request: Request) => Promise<Response>;

const signIns: Record<string, Partial<SignIn>> = {
  owner: {},
  stranger: { uid: 'u3', email: 'stranger@example.com' },
  unverified: { verified: false },
  password: { provider: 'password' },
  old: { at: -6 * 60_000 },
};

beforeEach(() => {
  now = Date.parse(`${FICTIONAL_TODAY}T10:00:00Z`);
  store = new MemoryStore();
  store.budgets.set('u1', {
    text: JSON.stringify({ schemaVersion: 1, data: fictionalBudget() }),
    revision: 4,
    savedAt: '2026-11-28T09:00:00.000Z',
  });
  users = new Map([
    ['u1', 'owner@example.com'],
    ['u2', 'partner@example.com'],
  ]);
  fetched = [];
  app = createApp({
    store,
    accounts: {
      verify: async (proof) => {
        const s = signIns[proof];
        return (
          s && {
            uid: 'u1',
            email: 'owner@example.com',
            verified: true,
            provider: 'google.com',
            ...s,
            at: now + (s.at ?? 0),
          }
        );
      },
      email: async (uid) => users.get(uid),
    },
    allowed: new Set(['owner@example.com', 'partner@example.com']),
    now: () => now,
    fetch: async (url) => {
      fetched.push(String(url));
      const found = DOCUMENTS[String(url)];
      return found ? Response.json(found) : new Response('', { status: 404 });
    },
  });
});

const query = (over: Record<string, string | undefined> = {}) => {
  const all: Record<string, string | undefined> = {
    client_id: CLIENT,
    redirect_uri: CALLBACK,
    response_type: 'code',
    code_challenge: CHALLENGE,
    code_challenge_method: 'S256',
    state: 'a&b',
    resource: MCP_URL,
    ...over,
  };
  return new URLSearchParams(
    Object.entries(all).filter((e): e is [string, string] => e[1] !== undefined),
  );
};
const get = (path: string) => app(new Request(`${BASE_URL}${path}`));
const post = (path: string, form: Record<string, string>) =>
  app(new Request(`${BASE_URL}${path}`, { method: 'POST', body: new URLSearchParams(form) }));
const approve = (proof = 'owner', over = {}) =>
  post('/authorize', { request: query(over).toString(), id_token: proof });

async function code(): Promise<string> {
  const { redirect } = (await (await approve()).json()) as { redirect: string };
  return new URL(redirect).searchParams.get('code')!;
}
const exchange = (value: string, over = {}) =>
  post('/token', {
    grant_type: 'authorization_code',
    code: value,
    client_id: CLIENT,
    redirect_uri: CALLBACK,
    code_verifier: VERIFIER,
    ...over,
  });
const connect = async () => (await (await exchange(await code())).json()) as Required<OAuthTokens>;
const renew = (refresh_token: string, over = {}) =>
  post('/token', { grant_type: 'refresh_token', refresh_token, client_id: CLIENT, ...over });
const call = (token?: string) =>
  app(
    new Request(MCP_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    }),
  );

describe('asking for a connection', () => {
  it('says where to sign in when there is no token', async () => {
    const answer = await call();
    expect(answer.status).toBe(401);
    expect(answer.headers.get('www-authenticate')).toBe(
      `Bearer resource_metadata="${BASE_URL}/.well-known/oauth-protected-resource/mcp", scope="budget:read"`,
    );
    expect(await (await get('/.well-known/oauth-protected-resource/mcp')).json()).toMatchObject({
      resource: MCP_URL,
      authorization_servers: [BASE_URL],
    });
    expect(await (await get('/.well-known/oauth-authorization-server')).json()).toMatchObject({
      issuer: BASE_URL,
      client_id_metadata_document_supported: true,
      token_endpoint_auth_methods_supported: ['none'],
    });
  });

  it('shows the approval page, which no other site can frame', async () => {
    const answer = await get(`/authorize?${query()}`);
    expect(answer.status).toBe(200);
    expect(answer.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(await answer.text()).toContain('<strong>claude.ai</strong>');
  });

  it('accepts Claude Code on any port of this computer', async () => {
    for (const uri of ['http://localhost:3118/callback', 'http://127.0.0.1:50000/callback'])
      expect(
        (await get(`/authorize?${query({ client_id: CODE_CLIENT, redirect_uri: uri })}`)).status,
      ).toBe(200);
  });

  it.each([
    ['another site', { client_id: 'https://evil.example/oauth/x' }],
    ['an address that looks like Claude', { client_id: 'https://claude.ai.evil.example/oauth/x' }],
    ['a login in the address', { client_id: 'https://claude.ai@evil.example/oauth/x' }],
    ['a way out of the folder', { client_id: 'https://claude.ai/oauth/../x' }],
    ['a page of Claude that is not a client', { client_id: 'https://claude.ai/share/x' }],
  ])('never fetches %s', async (_, over) => {
    expect((await get(`/authorize?${query(over)}`)).status).toBe(400);
    expect(fetched).toEqual([]);
  });

  it.each([
    ['a document that names someone else', { client_id: 'https://claude.ai/oauth/liar' }],
    ['another way back', { redirect_uri: 'https://evil.example/callback' }],
    [
      'another path on this computer',
      { client_id: CODE_CLIENT, redirect_uri: 'http://localhost:1/x' },
    ],
    [
      'a computer that is not this one',
      { client_id: CODE_CLIENT, redirect_uri: 'http://10.0.0.1/callback' },
    ],
    ['the way back of another assistant', { redirect_uri: MUSE_CALLBACK }],
    ['no PKCE', { code_challenge: undefined }],
    ['plain PKCE', { code_challenge_method: 'plain' }],
    ['another resource', { resource: 'https://evil.example/mcp' }],
    ['another response type', { response_type: 'token' }],
  ])('refuses %s, on the page and on the approval', async (_, over) => {
    expect((await get(`/authorize?${query(over)}`)).status).toBe(400);
    expect((await approve('owner', over)).status).toBe(400);
    expect(store.codes.size).toBe(0);
  });
});

describe('Muse', () => {
  const register = (redirect_uris: unknown) =>
    app(
      new Request(`${BASE_URL}/register`, {
        method: 'POST',
        body: JSON.stringify({ client_name: 'Muse', redirect_uris }),
      }),
    );

  it('names itself with its document, and the page says who receives the budget', async () => {
    const answer = await get(
      `/authorize?${query({ client_id: MUSE, redirect_uri: MUSE_CALLBACK })}`,
    );
    const html = await answer.text();
    expect(html).toContain('Connecter Muse à GIGI');
    expect(html).toContain('envoyé à Meta');
    expect(html).not.toContain('Claude');
  });

  it('can register instead, and connects for 30 days', async () => {
    const registered = await register([OLD_MUSE_CALLBACK]);
    expect(registered.status).toBe(201);
    const { client_id } = (await registered.json()) as { client_id: string };
    const over = { client_id, redirect_uri: OLD_MUSE_CALLBACK };
    const { redirect } = (await (await approve('owner', over)).json()) as { redirect: string };
    const value = new URL(redirect).searchParams.get('code')!;
    const first = (await (await exchange(value, over)).json()) as Required<OAuthTokens>;
    expect(first.expires_in).toBe(30 * 24 * 3600);
    now += 29 * 24 * 60 * 60_000;
    expect((await call(first.access_token)).status).toBe(200);
    // Once renewed, the token before only has an hour left.
    expect((await renew(first.refresh_token, { client_id })).status).toBe(200);
    now += ACCESS_MS;
    expect((await call(first.access_token)).status).toBe(401);
    expect(fetched).toEqual([]);
  });

  it.each([
    ['an unknown address', ['https://evil.example/api/hatch/oauth/callback']],
    ['one unknown address among its own', [MUSE_CALLBACK, 'https://evil.example/']],
    ['a longer path', [`${MUSE_CALLBACK}/x`]],
    ['no address', []],
    ['something else', 'x'],
  ])('cannot be imitated with %s', async (_, uris) => {
    expect((await register(uris)).status).toBe(400);
  });
});

describe('approving', () => {
  it('sends the code back to Claude with its state', async () => {
    const { redirect } = (await (await approve()).json()) as { redirect: string };
    const url = new URL(redirect);
    expect(url.origin + url.pathname).toBe(CALLBACK);
    expect(url.searchParams.get('state')).toBe('a&b');
    expect(url.searchParams.get('iss')).toBe(BASE_URL);
  });

  it.each([
    ['stranger', 'account'],
    ['unverified', 'account'],
    ['password', 'sign-in'],
    ['old', 'sign-in'],
    ['forged', 'sign-in'],
  ])('refuses a sign-in that is %s', async (proof, refused) => {
    const answer = await approve(proof);
    expect(answer.status).toBe(403);
    expect(await answer.json()).toEqual({ refused });
    expect(store.codes.size).toBe(0);
  });
});

describe('tokens', () => {
  const refused = async (answer: Response) => {
    expect(answer.status).toBe(400);
    expect(await answer.json()).toMatchObject({ error: 'invalid_grant' });
  };

  it('keeps no code and no token in clear', async () => {
    const secret = await code();
    expect(JSON.stringify([...store.codes])).not.toContain(secret);
    const tokens = (await (await exchange(secret)).json()) as Required<OAuthTokens>;
    const kept = JSON.stringify([...store.grants]);
    expect(kept).not.toContain(tokens.access_token.split('.')[1]);
    expect(kept).not.toContain(tokens.refresh_token.split('.')[1]);
  });

  it('gives tokens for a code a single time', async () => {
    const value = await code();
    expect((await exchange(value)).status).toBe(200);
    await refused(await exchange(value));
  });

  it.each([
    ['another secret', { code_verifier: 'x'.repeat(50) }],
    ['another client', { client_id: CODE_CLIENT }],
    ['another way back', { redirect_uri: 'http://localhost/callback' }],
  ])('refuses a code with %s', async (_, over) => {
    await refused(await exchange(await code(), over));
  });

  it('refuses an old code', async () => {
    const value = await code();
    now += CODE_MS;
    await refused(await exchange(value));
  });

  it('renews a connection, and the token before keeps working for its hour', async () => {
    const first = await connect();
    const second = (await (await renew(first.refresh_token)).json()) as Required<OAuthTokens>;
    expect((await call(first.access_token)).status).toBe(200);
    expect((await call(second.access_token)).status).toBe(200);
    now += ACCESS_MS;
    expect((await call(second.access_token)).status).toBe(401);
  });

  it('forgives a renewal whose answer was lost, but ends the connection when an old token comes back', async () => {
    const first = await connect();
    await renew(first.refresh_token);
    const again = (await (await renew(first.refresh_token)).json()) as Required<OAuthTokens>;
    expect(again.refresh_token).toBeDefined();
    now += REUSE_MS + 1;
    await refused(await renew(first.refresh_token));
    await refused(await renew(again.refresh_token));
    expect((await call(again.access_token)).status).toBe(401);
  });

  it('ends the connection when a token from several renewals ago comes back', async () => {
    const first = await connect();
    const second = (await (await renew(first.refresh_token)).json()) as Required<OAuthTokens>;
    const third = (await (await renew(second.refresh_token)).json()) as Required<OAuthTokens>;
    await refused(await renew(first.refresh_token));
    await refused(await renew(third.refresh_token));
    expect((await call(third.access_token)).status).toBe(401);
  });

  it('refuses the refresh token to another client, and after a long absence', async () => {
    const { refresh_token } = await connect();
    await refused(await renew(refresh_token, { client_id: CODE_CLIENT }));
    now += GRANT_MS;
    await refused(await renew(refresh_token));
  });

  it('does not take a refresh token for an access token', async () => {
    expect((await call((await connect()).refresh_token)).status).toBe(401);
  });

  it('stops at once for an account that was deleted or taken off the list', async () => {
    const { access_token } = await connect();
    users.set('u1', 'stranger@example.com');
    expect((await call(access_token)).status).toBe(401);
    users.delete('u1');
    expect((await call(access_token)).status).toBe(401);
  });

  it('stops for the day after too many requests', async () => {
    const { access_token, refresh_token } = await connect();
    for (let i = 0; i < DAILY_REQUESTS; i++)
      await store.countRequest('u1', FICTIONAL_TODAY, DAILY_REQUESTS);
    expect((await call(access_token)).status).toBe(429);
    now += 24 * 60 * 60_000;
    const next = (await (await renew(refresh_token)).json()) as OAuthTokens;
    expect((await call(next.access_token)).status).toBe(200);
  });
});

describe('with the client of the MCP project', () => {
  async function client(): Promise<Client> {
    let tokens: OAuthTokens | undefined;
    let verifier = '';
    let asked: URL | undefined;
    const provider: OAuthClientProvider = {
      redirectUrl: CALLBACK,
      clientMetadataUrl: CLIENT,
      clientMetadata: { redirect_uris: [CALLBACK] },
      clientInformation: () => ({ client_id: CLIENT }),
      tokens: () => tokens,
      saveTokens: (t) => void (tokens = t),
      redirectToAuthorization: (url) => void (asked = url),
      saveCodeVerifier: (v) => void (verifier = v),
      codeVerifier: () => verifier,
    };
    const transport = () =>
      new StreamableHTTPClientTransport(new URL(MCP_URL), {
        authProvider: provider,
        fetch: (url, init) => app(new Request(url, init)),
      });
    const first = transport();
    await expect(new Client({ name: 'test', version: '1' }).connect(first)).rejects.toThrow(
      UnauthorizedError,
    );
    const answer = await post('/authorize', {
      request: asked!.searchParams.toString(),
      id_token: 'owner',
    });
    const { redirect } = (await answer.json()) as { redirect: string };
    await first.finishAuth(new URL(redirect).searchParams);
    const connected = new Client({ name: 'test', version: '1' });
    await connected.connect(transport());
    return connected;
  }
  const read = async (c: Client, name: string, args = {}) => {
    const result = await c.callTool({ name, arguments: args });
    const [first] = result.content as { type: 'text'; text: string }[];
    return { isError: result.isError ?? false, text: first!.text };
  };

  it('signs in, lists tools that only read, and calls each of them', async () => {
    const c = await client();
    const { tools } = await c.listTools();
    expect(tools.map((t) => t.name)).toEqual([
      'get_overview',
      'get_months',
      'list_items',
      'list_operations',
      'list_balances',
      'simulate_purchase',
    ]);
    expect(tools.every((t) => t.annotations?.readOnlyHint)).toBe(true);
    const before = JSON.stringify([...store.budgets]);
    for (const { name } of tools) {
      const result = await read(c, name, name === 'simulate_purchase' ? { amount: 100 } : {});
      expect(result.isError).toBe(false);
      expect(JSON.parse(result.text)).toMatchObject({
        savedAt: '2026-11-28T09:00:00.000Z',
        currency: 'EUR',
      });
    }
    expect(JSON.stringify([...store.budgets])).toBe(before);
  });

  it('keeps no stream open', async () => {
    const c = await client();
    await expect(c.listen({ toolsListChanged: true })).rejects.toThrow();
  });

  it('refuses arguments that make no sense', async () => {
    const c = await client();
    for (const [name, args] of [
      ['get_months', { count: 1000 }],
      ['get_months', { from: '2026-13' }],
      ['list_operations', { from: '2026-02-30' }],
      ['list_operations', { from: '2026-12-01', to: '2026-11-01' }],
      ['list_operations', { from: '2026-01-01', to: '2028-01-01' }],
      ['simulate_purchase', { amount: -5 }],
      ['simulate_purchase', { amount: 5, date: '2040-01-01' }],
    ] as const)
      expect((await read(c, name, args)).isError, `${name} ${JSON.stringify(args)}`).toBe(true);
  });

  it('explains itself without a budget online, or with one it cannot read', async () => {
    const c = await client();
    const document = store.budgets.get('u1')!;
    store.budgets.set('u1', { ...document, text: '{"schemaVersion":99,"data":{}}' });
    expect(await read(c, 'get_overview')).toMatchObject({
      isError: true,
      text: expect.stringContaining('newer version'),
    });
    store.budgets.set('u1', { ...document, text: '{' });
    expect((await read(c, 'get_overview')).text).toContain('cannot be read');
    store.budgets.clear();
    expect((await read(c, 'get_overview')).text).toContain('Synchronisation');
  });
});
