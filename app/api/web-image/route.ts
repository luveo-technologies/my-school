import { z } from 'zod';
import { fail, publicUrl, readBody } from '@/lib/ai/guard';
import { overrideKey, overrideSchema } from '@/lib/ai/providers';
import { isRasterBytes, searchImages, type WebImage } from '@/lib/ai/images';

const input = z.object({ query: z.string().min(2).max(300), ai: overrideSchema });
const MAX_IMAGE_BYTES = 1_500_000;
const RASTER = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);

async function limitedBytes(response: Response): Promise<Uint8Array> {
  if (!response.body) throw new Error('The picture had no data.');
  const declared = Number(response.headers.get('content-length') ?? 0);
  if (declared > MAX_IMAGE_BYTES) throw new Error('The picture is too large.');
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.length;
      if (total > MAX_IMAGE_BYTES) throw new Error('The picture is too large.');
      chunks.push(value);
    }
  }
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.length; }
  return bytes;
}

async function download(image: WebImage): Promise<(WebImage & { src: string }) | null> {
  try {
    // publicUrl blocks private addresses and redirects are disabled, so a search result
    // cannot be used as a proxy into the server's local network.
    const url = await publicUrl(image.imageUrl);
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(12_000), headers: { accept: 'image/*' } });
    if (!response.ok) return null;
    const mime = (response.headers.get('content-type')?.split(';')[0] ?? '').toLowerCase();
    if (!RASTER.has(mime)) return null;
    const bytes = await limitedBytes(response);
    if (!bytes.length || !isRasterBytes(mime, bytes)) return null;
    return { ...image, src: `data:${mime === 'image/jpg' ? 'image/jpeg' : mime};base64,${Buffer.from(bytes).toString('base64')}` };
  } catch { return null; }
}

export async function POST(request: Request) {
  const body = await readBody(request, input);
  if ('error' in body) return body.error;
  const { query, ai } = body.data;
  try {
    const key = ai?.provider === 'openai' ? overrideKey(ai) : ai ? '' : process.env.TAVILY_API_KEY;
    const firecrawlKey = process.env.FIRECRAWL_API_KEY;
    let found = await searchImages(query, key, request.signal, firecrawlKey).catch(() => null);
    if (!found && key) found = await searchImages(query, undefined, request.signal, firecrawlKey).catch(() => null);
    if (request.signal.aborted) throw request.signal.reason;
    const candidates = (found?.images ?? []).slice(0, 4);
    const downloaded = await Promise.all(candidates.map(download));
    const image = downloaded.find((item): item is WebImage & { src: string } => !!item);
    if (!image || !found) return Response.json({ error: 'No usable web picture was found. Try a more specific subject.' }, { status: 422 });
    return Response.json({
      src: image.src,
      alt: (image.description || image.title || query).slice(0, 300),
      source: { title: image.title, url: image.url },
      via: found.via,
    });
  } catch (error) {
    return fail(error);
  }
}
