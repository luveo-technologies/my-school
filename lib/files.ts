'use client';
import type { Material } from '@/types';
import { aiFor } from '@/lib/api';
import { MAX_UPLOAD_MB } from '@/lib/config';
import { newId } from '@/lib/storage/db';

export const ACCEPT = '.pdf,.png,.jpg,.jpeg,.webp,.md,.txt,.csv,.json';
export const asDataUrl = (file: Blob) => new Promise<string>((ok, bad) => {
  const reader = new FileReader();
  reader.onload = () => ok(String(reader.result));
  reader.onerror = () => bad(new Error('That file could not be read.'));
  reader.readAsDataURL(file);
});
/** Shrinks phone photos so they upload on slow connections. */
export async function shrinkImage(file: Blob, max = 1600): Promise<string> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  if (!bitmap) throw new Error('That picture could not be opened.');
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.85);
}
export async function openImage(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}
/** A picture made with code as a PNG, for programs that cannot open SVG. */
export function asPng(image: HTMLImageElement): string {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = Math.round((1200 * image.naturalHeight) / image.naturalWidth);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}
export const splitDataUrl = (url: string) => ({ mime: url.slice(5, url.indexOf(';')), data: url.slice(url.indexOf(',') + 1) });

export async function readMaterial(file: File): Promise<Material> {
  if (file.size > MAX_UPLOAD_MB * 1_048_576) throw new Error(`${file.name} is over ${MAX_UPLOAD_MB} MB.`);
  const base = { id: newId('f'), name: file.name, mime: file.type, size: file.size, createdAt: Date.now() };
  const end = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (/^(png|jpe?g|webp)$/.test(end)) {
    const dataUrl = await shrinkImage(file);
    const { ai } = await aiFor('docs');
    const r = await fetch('/api/parse-document', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ image: splitDataUrl(dataUrl), ai }) }).catch(() => null);
    // Without an AI model the picture itself becomes a page of the lesson.
    const text = r?.ok ? ((await r.json()) as { text: string }).text : '';
    return { ...base, text, dataUrl };
  }
  if (end === 'pdf') {
    const r = await fetch('/api/parse-document', { method: 'POST', headers: { 'content-type': 'application/pdf' }, body: file }).catch(() => null);
    if (!r) throw new Error('Reading a PDF needs the internet.');
    const info = (await r.json()) as { text?: string; error?: string };
    if (!r.ok) throw new Error(info.error ?? 'That PDF could not be read.');
    if (!info.text?.trim()) throw new Error(`${file.name} has no text in it. It may be a scan. Upload photos of the pages instead.`);
    return { ...base, text: info.text };
  }
  if (/^(md|txt|csv|json)$/.test(end)) return { ...base, text: (await file.text()).slice(0, 60_000) };
  throw new Error(`${file.name}: this kind of file is not supported.`);
}
export function download(name: string, data: Blob | string, type = 'text/plain') {
  const url = URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type: `${type};charset=utf-8` }) : data);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9\u0D80-\u0DFF]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'course';
