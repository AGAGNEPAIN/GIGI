import type { IncomingMessage, ServerResponse } from 'node:http';
import { BASE_URL } from './config';

/** Serves a Node request with a web-standard handler. `body` is the raw body when it was already read. */
export async function serve(
  handler: (request: Request) => Promise<Response>,
  req: IncomingMessage & { rawBody?: Buffer },
  res: ServerResponse,
): Promise<void> {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers))
    for (const one of Array.isArray(value) ? value : [value ?? '']) headers.append(name, one);
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  const chunks: Buffer[] = [];
  if (hasBody && !req.rawBody) for await (const chunk of req) chunks.push(chunk as Buffer);
  // The address is the public one, whatever stands in front of the server.
  const answer = await handler(
    new Request(new URL(req.url ?? '/', BASE_URL), {
      method: req.method ?? 'GET',
      headers,
      ...(hasBody ? { body: new Uint8Array(req.rawBody ?? Buffer.concat(chunks)) } : {}),
    }),
  );
  res.writeHead(answer.status, Object.fromEntries(answer.headers));
  res.end(Buffer.from(await answer.arrayBuffer()));
}
