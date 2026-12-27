import { z } from 'zod';
import { fail, readBody } from '@/lib/ai/guard';
import { overrideSchema } from '@/lib/ai/providers';
import { searchWithAI } from '@/lib/ai/search';

const input = z.object({ query: z.string().min(2).max(300), ai: overrideSchema });

export async function POST(request: Request) {
  const body = await readBody(request, input);
  if ('error' in body) return body.error;
  const { query, ai } = body.data;
  try {
    return Response.json(await searchWithAI(query, ai, request.signal));
  } catch (error) {
    return fail(error);
  }
}
