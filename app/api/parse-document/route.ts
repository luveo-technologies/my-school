import { extractText, getDocumentProxy } from 'unpdf';
import { z } from 'zod';
import { fail, readBody } from '@/lib/ai/guard';
import { askText, overrideSchema, textModel } from '@/lib/ai/providers';
import { imageSchema } from '@/lib/ai/schemas';
import { MAX_UPLOAD_MB } from '@/lib/config';

/** Reads the words in a photo with the AI model. */
async function readPhoto(request: Request) {
  const body = await readBody(request, z.object({ image: imageSchema, ai: overrideSchema }), 12);
  if ('error' in body) return body.error;
  const config = textModel(body.data.ai);
  if (!config) return Response.json({ error: 'Reading words in a picture needs an AI key.' }, { status: 422 });
  try {
    return Response.json({ text: await askText(config, { system: 'You copy text from pictures of school work.', prompt: 'Write down all the text and maths in this picture, line by line. Put maths between $ signs. Add nothing else.', images: [body.data.image] }) });
  } catch (error) {
    return fail(error);
  }
}

/** Reads the text of a PDF or a photo. Other text files are read in the browser. */
export async function POST(request: Request) {
  if (request.headers.get('content-type')?.includes('json')) return readPhoto(request);
  const size = Number(request.headers.get('content-length') ?? 0);
  if (size > MAX_UPLOAD_MB * 1_048_576) return Response.json({ error: `Files can be up to ${MAX_UPLOAD_MB} MB.` }, { status: 413 });
  try {
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.length > MAX_UPLOAD_MB * 1_048_576) return Response.json({ error: `Files can be up to ${MAX_UPLOAD_MB} MB.` }, { status: 413 });
    if (new TextDecoder().decode(bytes.slice(0, 5)) !== '%PDF-') return Response.json({ error: 'That file is not a PDF.' }, { status: 415 });
    const { text, totalPages } = await extractText(await getDocumentProxy(bytes), { mergePages: true });
    return Response.json({ text: text.slice(0, 60_000), pages: totalPages });
  } catch (error) {
    return fail(error, 422);
  }
}
