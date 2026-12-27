import type { Bookmark } from './chapters';

/** Extract page text and bookmarks from PDF bytes in either the browser or a server route. */
export async function readPdfBytes(bytes: Uint8Array, onPage: (n: number, of: number) => void = () => {}): Promise<{ pages: string[]; marks: Bookmark[] }> {
  const { getDocumentProxy } = await import('unpdf');
  const pdf = await getDocumentProxy(bytes).catch((error: unknown) => {
    throw new Error(error instanceof Error && /password/i.test(error.name + error.message) ? 'This PDF has a password. Save a copy without it and try again.' : 'That PDF could not be opened.');
  });
  const pages: string[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const { items } = await page.getTextContent();
    pages.push(items.map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : '')).join(''));
    page.cleanup();
    onPage(n, pdf.numPages);
    if (n % 6 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  const marks: Bookmark[] = [];
  for (const item of (await pdf.getOutline().catch(() => null)) ?? []) {
    try {
      const dest = typeof item.dest === 'string' ? await pdf.getDestination(item.dest) : item.dest;
      if (dest?.[0]) marks.push({ title: item.title.replace(/^\s*\d{1,2}\s*[.):-]?\s*/, '').trim() || item.title, page: await pdf.getPageIndex(dest[0] as Parameters<typeof pdf.getPageIndex>[0]) });
    } catch { /* a bookmark that points nowhere */ }
  }
  await pdf.cleanup().catch(() => {});
  return { pages, marks };
}
