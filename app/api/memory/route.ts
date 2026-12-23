import { z } from 'zod';
import { fail, readBody } from '@/lib/ai/guard';
import { memory } from '@/lib/server/memory';
import { SYNCED } from '@/lib/storage/tables';

export const dynamic = 'force-dynamic';
const key = z.string().max(240).regex(new RegExp(`^(${SYNCED.join('|')})/.+$`));
const none = () => Response.json({ error: 'This site keeps work in the browser only.' }, { status: 501 });
/** Another website must not be able to read or change a student's work. */
const foreign = (request: Request) => request.headers.get('sec-fetch-site') === 'cross-site' && Response.json({ error: 'Not allowed from another site.' }, { status: 403 });

export async function GET(request: Request) {
  const store = memory();
  if (!store) return none();
  const no = foreign(request);
  if (no) return no;
  const since = Number(new URL(request.url).searchParams.get('since')) || 0;
  try { return Response.json(await store.changes(since)); } catch (error) { return fail(error, 500); }
}
/** Asks for rows by key, or saves rows. */
export async function POST(request: Request) {
  const store = memory();
  if (!store) return none();
  const no = foreign(request);
  if (no) return no;
  const body = await readBody(request, z.union([
    z.object({ read: z.array(key).min(1).max(60) }),
    z.object({ write: z.array(z.object({ key, at: z.number().nonnegative(), deleted: z.boolean(), row: z.looseObject({}).optional() }).refine((r) => r.deleted || r.row, 'A row is missing.')).min(1).max(200) }),
  ]), 12);
  if ('error' in body) return body.error;
  try {
    if ('read' in body.data) return Response.json({ rows: await store.read(body.data.read) });
    await store.write(body.data.write);
    return Response.json({ ok: true });
  } catch (error) { return fail(error, 500); }
}
