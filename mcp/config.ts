/** Public address of the server: Firebase Hosting, in front of the function. Another one only for a local trial. */
export const BASE_URL = process.env['MCP_BASE_URL'] ?? 'https://gigi-budget-7k3m.web.app';
/** The address to enter in the assistant. */
export const MCP_URL = `${BASE_URL}/mcp`;
export const SCOPE = 'budget:read';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** A Google sign-in older than this does not count as an approval. */
export const FRESH_SIGN_IN_MS = 5 * MINUTE;
export const CODE_MS = MINUTE;
export const ACCESS_MS = 60 * MINUTE;
/** A connection nobody used for this long ends: the assistant has to ask again. */
export const GRANT_MS = 60 * DAY;
/** The refresh token before the last one still works for a moment: its answer may have been lost on the way. */
export const REUSE_MS = MINUTE;

/** Requests one account can make in a day, so that a loop cannot run up a bill. */
export const DAILY_REQUESTS = 500;

/** The days of the budget are those of its users. */
export const TIME_ZONE = 'Europe/Paris';
