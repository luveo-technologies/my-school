import { z } from 'zod';
import { fail, readBody } from '@/lib/ai/guard';
import { importTextbook, listTextbooks } from '@/lib/school/textbooks';

const fields = { grade: z.coerce.number().int().min(1).max(13), language: z.string().max(10), subject: z.string().max(80), subjectName: z.string().max(120).optional() };
const query = z.object(fields);
const input = z.object({ ...fields, bookId: z.string().regex(/^\d{1,20}$/) });

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const parsed = query.safeParse({ grade: params.get('grade'), language: params.get('language'), subject: params.get('subject') ?? '', subjectName: params.get('subjectName') ?? undefined });
    if (!parsed.success) return Response.json({ error: 'Choose a valid grade and language.' }, { status: 400 });
    const books = await listTextbooks(parsed.data, request.signal);
    return Response.json({ books });
  } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  const body = await readBody(request, input);
  if ('error' in body) return body.error;
  try {
    const book = await importTextbook(body.data, request.signal);
    return Response.json({ book });
  } catch (error) { return fail(error, 422); }
}
