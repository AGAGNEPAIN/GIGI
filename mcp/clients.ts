import { ACCESS_MS } from './config';

/** The assistants that can connect. Any other application is refused, whatever it says about itself. */
export interface Assistant {
  name: string;
  /** Who receives what it reads, as the approval page says it. */
  company: string;
  /** Where it publishes who it is ("Client ID Metadata Document"): the only addresses the server ever fetches. */
  documents: string;
  /** For the versions that register instead of publishing: always given the same identifier, nothing is stored. */
  registered?: { clientId: string; redirectUris: string[] };
  /** How long an access token works. */
  accessMs: number;
}

const CLAUDE: Assistant = {
  name: 'Claude',
  company: 'Anthropic',
  documents: 'https://claude.ai/oauth/',
  accessMs: ACCESS_MS,
};

const MUSE: Assistant = {
  name: 'Muse',
  company: 'Meta',
  documents: 'https://muse.ai/oauth/',
  registered: {
    clientId: 'muse',
    redirectUris: [
      'https://muse.ai/api/hatch/oauth/callback',
      'https://agent.meta.ai/api/hatch/oauth/callback',
    ],
  },
  // Muse is reported to drop a connection when its token expires, instead of renewing it. The token is looked up at
  // each request, so it can still be stopped at any time.
  accessMs: 30 * 24 * 60 * 60_000,
};

const ASSISTANTS = [CLAUDE, MUSE];

/** The assistant a client identifier belongs to. */
export function assistantOf(clientId: string): Assistant | undefined {
  const known = ASSISTANTS.find((a) => a.registered?.clientId === clientId);
  if (known) return known;
  // Compared once normalised, so that no trick of writing ("..", a login, a port) leads elsewhere.
  if (!URL.canParse(clientId) || new URL(clientId).href !== clientId) return undefined;
  return ASSISTANTS.find((a) => clientId.startsWith(a.documents));
}

/** The assistant that registers with these addresses, all of them its own. */
export const registering = (redirectUris: unknown[]): Assistant | undefined =>
  redirectUris.length === 0
    ? undefined
    : ASSISTANTS.find((a) =>
        redirectUris.every((u) => a.registered?.redirectUris.includes(u as string)),
      );
