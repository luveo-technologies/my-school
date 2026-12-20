import { cookies } from 'next/headers';
import { z } from 'zod';
import { ACCESS_COOKIE, accessToken } from '@/lib/ai/access';
import { readBody, wait } from '@/lib/ai/guard';

export async function POST(request: Request) {
  const body = await readBody(request, z.object({ code: z.string().max(200) }));
  if ('error' in body) return body.error;
  const code = process.env.ACCESS_CODE;
  if (code && (await accessToken(body.data.code.trim())) !== (await accessToken(code))) {
    await wait(700);
    return Response.json({ error: 'That code is not right.' }, { status: 403 });
  }
  if (code) (await cookies()).set(ACCESS_COOKIE, await accessToken(code), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' && request.headers.get('x-forwarded-proto') === 'https', maxAge: 60 * 60 * 24 * 60, path: '/' });
  return Response.json({ ok: true });
}
