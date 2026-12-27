import 'server-only';
import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { z } from 'zod';

const blocked = new BlockList();
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4]] as const) blocked.addSubnet(net, bits, 'ipv4');
for (const [net, bits] of [['::', 128], ['::1', 128], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) blocked.addSubnet(net, bits, 'ipv6');

function isPrivate(address: string): boolean {
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i)?.[1];
  const ip = mapped ?? address;
  return blocked.check(ip, isIP(ip) === 6 ? 'ipv6' : 'ipv4');
}

/**
 * Checks an address typed by a user before the server calls it, so nobody can
 * use the app to reach private machines. Set ALLOW_LOCAL_MODELS=1 to use Ollama or LM Studio.
 */
export async function publicUrl(input: string, options: { allowHttp?: boolean; allowLocal?: boolean } = {}): Promise<URL> {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new Error('That web address is not valid.');
  }
  if (process.env.ALLOW_LOCAL_MODELS === '1' && options.allowLocal !== false) return url;
  if (url.protocol !== 'https:' && !(options.allowHttp && url.protocol === 'http:')) throw new Error('The address must start with https://');
  const found = await lookup(url.hostname.replace(/^\[|\]$/g, ''), { all: true }).catch(() => []);
  if (!found.length) throw new Error('That address could not be found.');
  if (found.some((f) => isPrivate(f.address))) throw new Error('That address points to a private network.');
  return url;
}

/** Reads and checks a JSON body. Returns a ready error response when it is wrong. */
export async function readBody<T>(request: Request, schema: z.ZodType<T>, limitMb = 1): Promise<{ data: T } | { error: Response }> {
  const text = await request.text();
  if (text.length > limitMb * 1_400_000) return { error: Response.json({ error: 'That is too large.' }, { status: 413 }) };
  try {
    const parsed = schema.safeParse(JSON.parse(text));
    if (parsed.success) return { data: parsed.data };
    return { error: Response.json({ error: `Check the request: ${parsed.error.issues[0].path.join('.')} ${parsed.error.issues[0].message}` }, { status: 400 }) };
  } catch {
    return { error: Response.json({ error: 'The request was not valid JSON.' }, { status: 400 }) };
  }
}
export const message = (error: unknown) => (error instanceof Error ? error.message : 'Something went wrong.');
export const fail = (error: unknown, status = 502) => Response.json({ error: message(error) }, { status });

/** One JSON object per line, sent as soon as each one is ready. */
export function lineStream(run: (send: (value: unknown) => void) => Promise<void>): Response {
  const encoder = new TextEncoder();
  let open = true;
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (value: unknown) => {
        if (open) controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`));
      };
      try {
        await run(send);
      } catch (error) {
        send({ type: 'error', message: message(error) });
      }
      if (open) controller.close();
      open = false;
    },
    cancel() {
      open = false;
    },
  });
  return new Response(body, { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' } });
}
export const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
