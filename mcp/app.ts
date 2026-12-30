import { createMcpHandler } from '@modelcontextprotocol/server';
import { BASE_URL, DAILY_REQUESTS, SCOPE, TIME_ZONE } from './config';
import {
  OAuthError,
  RESOURCE_METADATA,
  SERVER_METADATA,
  approve,
  authenticate,
  readRequest,
  register,
  token,
  type OAuthDeps,
} from './oauth';
import { approvalPage, errorPage } from './pages';
import { createServer } from './tools';

/** The day it is for the user, as YYYY-MM-DD. */
export const dayAt = (time: number): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(time);

const MAX_BODY = 64 * 1024;

const PRIVATE = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
/** The approval page: only its own files, and the sign-in of Google. Never inside another site. */
const PAGE_HEADERS = {
  ...PRIVATE,
  'content-type': 'text/html; charset=utf-8',
  'content-security-policy': [
    "default-src 'none'",
    "script-src 'self' https://apis.google.com",
    "style-src 'self'",
    "img-src 'self'",
    "connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com",
    'frame-src https://gigi-budget-7k3m.firebaseapp.com',
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; '),
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
};

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { ...PRIVATE, ...headers } });
const page = (html: string, status = 200) => new Response(html, { status, headers: PAGE_HEADERS });

const oauthFailure = (e: unknown) => {
  if (!(e instanceof OAuthError)) throw e;
  return json({ error: e.code, error_description: e.message }, e.status);
};

async function bodyOf(request: Request): Promise<string> {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new OAuthError('invalid_request', 'Too large', 413);
  return text;
}

/** The whole server, from a request to its answer. */
export function createApp(d: OAuthDeps): (request: Request) => Promise<Response> {
  const mcp = createMcpHandler(
    (context) => {
      const uid = context.authInfo!.extra!['uid'] as string;
      return createServer(
        () => d.store.budget(uid),
        () => dayAt(d.now()),
      );
    },
    // No open streams: the budget is read once per question, and an open stream is paid for by the second.
    // The labels of a budget never go to the logs: only what kind of error it was.
    { maxSubscriptions: 0, onerror: (e) => console.error('mcp', e.name) },
  );

  async function serveMcp(request: Request): Promise<Response> {
    const account = await authenticate(d, request.headers.get('authorization'));
    if (!account) {
      const given = request.headers.has('authorization') ? 'error="invalid_token", ' : '';
      const metadata = `${BASE_URL}/.well-known/oauth-protected-resource/mcp`;
      return json({ error: 'invalid_token', error_description: 'Sign in first' }, 401, {
        'www-authenticate': `Bearer ${given}resource_metadata="${metadata}", scope="${SCOPE}"`,
      });
    }
    if (!(await d.store.countRequest(account.uid, dayAt(d.now()), DAILY_REQUESTS)))
      return json({ error: 'Too many requests today' }, 429, { 'retry-after': '3600' });
    const answer = await mcp.fetch(request, {
      authInfo: {
        token: '',
        clientId: account.clientId,
        scopes: [SCOPE],
        extra: { uid: account.uid },
      },
    });
    answer.headers.set('cache-control', 'no-store');
    return answer;
  }

  async function route(request: Request): Promise<Response> {
    const { pathname, searchParams } = new URL(request.url);
    const is = (method: string, path: string) => request.method === method && pathname === path;

    if (pathname === '/mcp') return serveMcp(request);
    if (
      is('GET', '/.well-known/oauth-protected-resource') ||
      is('GET', '/.well-known/oauth-protected-resource/mcp')
    )
      return json(RESOURCE_METADATA);
    if (is('GET', '/.well-known/oauth-authorization-server')) return json(SERVER_METADATA);

    if (is('GET', '/authorize')) {
      try {
        const asked = await readRequest(d, searchParams);
        return page(approvalPage(asked.assistant, asked.redirectUri));
      } catch (e) {
        if (!(e instanceof OAuthError)) throw e;
        return page(errorPage(e.message), e.status);
      }
    }
    if (is('POST', '/authorize')) {
      try {
        const form = new URLSearchParams(await bodyOf(request));
        const query = new URLSearchParams(form.get('request') ?? '');
        const result = await approve(d, query, form.get('id_token') ?? '');
        return json(result, 'refused' in result ? 403 : 200);
      } catch (e) {
        return oauthFailure(e);
      }
    }
    if (is('POST', '/register')) {
      try {
        return json(register(await bodyOf(request)), 201);
      } catch (e) {
        return oauthFailure(e);
      }
    }
    if (is('POST', '/token')) {
      try {
        return json(await token(d, new URLSearchParams(await bodyOf(request))));
      } catch (e) {
        return oauthFailure(e);
      }
    }
    return json({ error: 'not_found' }, 404);
  }

  return async (request) => {
    try {
      return await route(request);
    } catch (e) {
      console.error('request failed', e instanceof Error ? (e.stack ?? e.name) : 'unknown');
      return json({ error: 'server_error' }, 500);
    }
  };
}
