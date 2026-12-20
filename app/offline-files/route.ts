import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Runs once, during the build. Lists the scripts, styles and fonts the service worker keeps for use without internet.
 * It follows every script from the pages outwards and stops at the three big tools a phone rarely needs:
 * diagrams, code colours and PowerPoint. Those, and the teacher charts, are kept the first time they are used.
 */
export const dynamic = 'force-static';
const HEAVY = /mermaid|PptxGen|createHighlighterCore|createJavaScriptRegexEngine|recharts/;
const NAMES = /static\/chunks\/[\w~.-]+\.(?:js|css)/g;
const GROUP = /\[(?:"static\/chunks\/[\w~.-]+\.(?:js|css)",?)+\]/g;

export async function GET() {
  const root = join(process.cwd(), '.next');
  const files = new Set<string>();
  const read = (path: string) => readFile(join(root, path), 'utf8').catch(() => '');
  const all = await readdir(join(root, 'server', 'app'), { recursive: true }).catch(() => []);
  const queue: string[] = [];
  const chunks = new Set(await readdir(join(root, 'static', 'chunks')).catch(() => []));
  for (const m of all) {
    if (!m.endsWith('client-reference-manifest.js') || m.includes('teacher')) continue;
    // Only the last part of each name is written out in these files.
    for (const [, name] of (await read(join('server', 'app', m))).matchAll(/"([\w~.-]+\.(?:js|css))"/g)) if (chunks.has(name)) queue.push(`static/chunks/${name}`);
  }
  queue.push(...((await read('build-manifest.json')).match(NAMES) ?? []));
  for (let f = queue.pop(); f; f = queue.pop()) {
    if (files.has(f)) continue;
    files.add(f);
    for (const group of (await read(f)).match(GROUP) ?? []) {
      const names = group.match(NAMES)!;
      const texts = await Promise.all(names.map(read));
      if (!texts.some((t) => HEAVY.test(t))) queue.push(...names);
    }
  }
  const media = await readdir(join(root, 'static', 'media')).catch(() => []);
  for (const m of media) if (m.endsWith('.woff2') && !/cyrillic|greek|vietnamese|Fraktur|SansSerif|Typewriter|Script|Caligraphic/.test(m)) files.add(`static/media/${m}`);
  return Response.json({ files: [...files].map((f) => `/_next/${f}`) });
}
