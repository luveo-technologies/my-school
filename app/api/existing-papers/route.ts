import { z } from 'zod';
import type { ExistingPaper } from '@/types';
import { fail, publicUrl, readBody } from '@/lib/ai/guard';
import { OFFICIAL_CATALOG_URL, OFFICIAL_PUBLISHER, officialPapersFrom } from '@/lib/papers/existing';
import { limitedText } from '@/lib/http';

const standard = z.enum(['term', 'ol', 'al', 'other']);
const query = z.object({
  subject: z.string().max(80).default(''), subjectName: z.string().max(120).default(''), standard: standard.default('other'),
  grade: z.number().int().min(1).max(13).optional(), term: z.string().max(80).optional(), year: z.number().int().min(1000).max(9999).optional(),
});
const input = z.object({
  title: z.string().trim().min(1).max(200), url: z.string().max(2000), publisher: z.string().trim().min(1).max(160),
  grade: z.number().int().min(1).max(13).optional(), subject: z.string().trim().max(120).optional(), standard: standard.optional(),
  language: z.enum(['en', 'si', 'ta']).optional(), term: z.string().trim().max(80).optional(), year: z.number().int().min(1000).max(9999).optional(),
});

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const parsed = query.safeParse({
    subject: params.get('subject') ?? '', subjectName: params.get('subjectName') ?? '', standard: params.get('standard') ?? 'other',
    grade: params.get('grade') ? Number(params.get('grade')) : undefined, term: params.get('term') || undefined, year: params.get('year') ? Number(params.get('year')) : undefined,
  });
  if (!parsed.success) return Response.json({ error: 'Check the subject, standard, grade, term or year.' }, { status: 400 });
  const controller = new AbortController();
  const end = () => controller.abort();
  const timer = setTimeout(end, 45_000);
  if (request.signal.aborted) end();
  request.signal.addEventListener('abort', end, { once: true });
  try {
    const url = await publicUrl(OFFICIAL_CATALOG_URL, { allowLocal: false });
    const response = await fetch(url, { redirect: 'error', signal: controller.signal, headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error(`The official paper catalog answered with error ${response.status}.`);
    const text = await limitedText(response, 2_000_000, 'The official paper catalog response');
    const papers = officialPapersFrom(JSON.parse(text), parsed.data);
    return Response.json({ papers, publisher: OFFICIAL_PUBLISHER, window: 500 });
  } catch (error) { return fail(error); }
  finally { clearTimeout(timer); request.signal.removeEventListener('abort', end); }
}

export async function POST(request: Request) {
  const body = await readBody(request, input);
  if ('error' in body) return body.error;
  try {
    const url = await publicUrl(body.data.url, { allowLocal: false });
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Use a public HTTPS link without embedded credentials.');
    const { title, publisher, grade, subject, standard: paperStandard, language, term, year } = body.data;
    const paper: ExistingPaper = {
      id: crypto.randomUUID(), title, url: url.href, publisher, source: 'student-supplied',
      ...(grade !== undefined ? { grade } : {}), ...(subject ? { subject } : {}), ...(paperStandard ? { standard: paperStandard } : {}),
      ...(language ? { language } : {}), ...(term ? { term } : {}), ...(year !== undefined ? { year } : {}),
    };
    return Response.json({ paper });
  } catch (error) { return fail(error, 422); }
}
