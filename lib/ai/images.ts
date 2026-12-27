import { limitedText } from '@/lib/http';

/** Image results from the same web-search providers used for lesson notes. */
export type ImageProvider = 'Tavily' | 'Firecrawl';
export interface WebImage {
  /** The raster file to download. */
  imageUrl: string;
  /** The page where the image was found, for attribution. */
  url: string;
  title: string;
  description?: string;
  width?: number;
  height?: number;
  via: ImageProvider;
}
export interface ImageSearch { images: WebImage[]; via: string }

const BLOCKED = /(^|\.)(youtube|tiktok|facebook|instagram|pinterest|x|twitter|reddit|quora|scribd|coursehero|chegg|brainly|studocu|slideshare|alamy|shutterstock|istockphoto|gettyimages|dreamstime|amazon|ebay)\./i;
const clean = (value: unknown) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
const valid = (value: unknown): value is string => {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && !BLOCKED.test(url.hostname);
  } catch { return false; }
};

async function post(url: string, body: unknown, headers: Record<string, string> = {}, signal?: AbortSignal): Promise<unknown> {
  const stop = new AbortController();
  const end = () => stop.abort();
  const limit = setTimeout(end, 9000);
  if (signal?.aborted) end();
  signal?.addEventListener('abort', end, { once: true });
  try {
    const response = await fetch(url, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: stop.signal });
    if (!response.ok) throw Object.assign(new Error(`The image search answered with error ${response.status}.`), { status: response.status });
    const text = await limitedText(response, 2_000_000, 'The image search response');
    return JSON.parse(text);
  } finally {
    clearTimeout(limit);
    signal?.removeEventListener('abort', end);
  }
}

type TavilyImage = string | { url?: string; description?: string };
interface TavilyResult { title?: string; url?: string; images?: TavilyImage[] }
interface TavilyResponse { images?: TavilyImage[]; results?: TavilyResult[] }

function tavilyImage(image: TavilyImage, query: string, source?: TavilyResult): WebImage | null {
  const imageUrl = typeof image === 'string' ? image : image.url;
  if (!valid(imageUrl)) return null;
  const description = typeof image === 'string' ? '' : clean(image.description);
  const title = clean(source?.title) || description || query;
  return { imageUrl, url: valid(source?.url) ? source.url : imageUrl, title, ...(description ? { description } : {}), via: 'Tavily' };
}

/** Parse both kinds of Tavily image response: query images and images attached to a source page. */
export function tavilyImagesFrom(body: unknown, query: string): WebImage[] {
  const data = body as TavilyResponse;
  const rows = [
    ...(data.images ?? []).map((image) => tavilyImage(image, query)),
    ...(data.results ?? []).flatMap((result) => (result.images ?? []).map((image) => tavilyImage(image, query, result))),
  ];
  return rows.filter((image): image is WebImage => !!image);
}

interface FirecrawlImage { title?: string; imageUrl?: string; url?: string; imageWidth?: number; imageHeight?: number }
interface FirecrawlResponse { data?: { images?: FirecrawlImage[] } }

/** Parse Firecrawl's sources=[{type:"images"}] response. */
export function firecrawlImagesFrom(body: unknown, query: string): WebImage[] {
  const data = body as FirecrawlResponse;
  return (data.data?.images ?? []).flatMap((image): WebImage[] => {
    if (!valid(image.imageUrl)) return [];
    const title = clean(image.title) || query;
    return [{ imageUrl: image.imageUrl!, url: valid(image.url) ? image.url! : image.imageUrl!, title, ...(image.imageWidth ? { width: image.imageWidth } : {}), ...(image.imageHeight ? { height: image.imageHeight } : {}), via: 'Firecrawl' }];
  });
}

export async function tavilyImages(query: string, key?: string, signal?: AbortSignal): Promise<WebImage[]> {
  const body = await post('https://api.tavily.com/search', { query, max_results: 8, safe_search: true, include_images: true, include_image_descriptions: true }, key ? { authorization: `Bearer ${key}` } : { 'x-tavily-access-mode': 'keyless' }, signal);
  return tavilyImagesFrom(body, query);
}

export async function firecrawlImages(query: string, signal?: AbortSignal, key?: string): Promise<WebImage[]> {
  const body = await post('https://api.firecrawl.dev/v2/search', { query, limit: 8, sources: [{ type: 'images' }] }, key ? { authorization: `Bearer ${key}` } : {}, signal);
  return firecrawlImagesFrom(body, query);
}

/** Ask both providers together and keep one copy of each image. */
export async function searchImages(query: string, key?: string, signal?: AbortSignal, firecrawlKey?: string): Promise<ImageSearch | null> {
  const [tavily, firecrawl] = await Promise.all([
    tavilyImages(query, key, signal).catch(() => [] as WebImage[]),
    firecrawlImages(query, signal, firecrawlKey).catch(() => [] as WebImage[]),
  ]);
  const seen = new Set<string>();
  const images = [...tavily, ...firecrawl].filter((image) => !seen.has(image.imageUrl) && seen.add(image.imageUrl)).slice(0, 8);
  if (!images.length) return null;
  const via = [...new Set(images.map((image) => image.via))].join(' + ');
  return { images, via };
}

/** Check the file signature as well as the provider's content-type header. */
export function isRasterBytes(mime: string, bytes: Uint8Array): boolean {
  const ascii = (at: number, text: string) => text.split('').every((letter, i) => bytes[at + i] === letter.charCodeAt(0));
  if (mime === 'image/png') return bytes.length >= 8 && bytes[0] === 0x89 && ascii(1, 'PNG');
  if (mime === 'image/jpeg' || mime === 'image/jpg') return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === 'image/gif') return bytes.length >= 6 && (ascii(0, 'GIF87a') || ascii(0, 'GIF89a'));
  if (mime === 'image/webp') return bytes.length >= 12 && ascii(0, 'RIFF') && ascii(8, 'WEBP');
  return false;
}
