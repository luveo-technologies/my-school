import { z } from 'zod';
import { fail, readBody } from '@/lib/ai/guard';
import { KEY_PROVIDERS, KEY_SERVICES, savedKeyNames, saveKey } from '@/lib/server/keys';

export const dynamic = 'force-dynamic';

const input = z.object({
  service: z.enum(KEY_SERVICES),
  provider: z.enum(KEY_PROVIDERS),
  key: z.string().max(400),
});
const nameOf = (service: string, provider: string) => `${service}:${provider}`;
const foreign = (request: Request) => request.headers.get('sec-fetch-site') === 'cross-site' && Response.json({ error: 'Not allowed from another site.' }, { status: 403 });

/** Metadata only: a browser can tell that a key is saved, never what it is. */
export async function GET(request: Request) {
  const no = foreign(request);
  if (no) return no;
  return Response.json({ saved: savedKeyNames() }, { headers: { 'cache-control': 'no-store' } });
}

/** Save or remove a user key in the server's private, persistent data folder. */
export async function POST(request: Request) {
  const no = foreign(request);
  if (no) return no;
  const body = await readBody(request, input);
  if ('error' in body) return body.error;
  const { service, provider, key } = body.data;
  try {
    await saveKey(nameOf(service, provider), key.trim());
    return Response.json({ ok: true, saved: !!key.trim() }, { headers: { 'cache-control': 'no-store' } });
  } catch (error) {
    return fail(error instanceof Error && /persistent key storage/.test(error.message) ? new Error('This server cannot save keys after a restart. The key will remain in this browser.') : new Error('The key could not be saved on this server.'), 503);
  }
}
