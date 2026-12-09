'use client';
import { useEffect, useState } from 'react';
import { cn } from 'cn';
import { useDark } from '@/lib/hooks';

type Highlight = (code: string, lang: string, dark: boolean) => string;
let ready: Promise<Highlight> | null = null;
/** Only three languages and two themes are loaded, and only when a page shows code. */
const load = () =>
  (ready ??= (async () => {
    const [{ createHighlighterCore }, { createJavaScriptRegexEngine }, js, html, css, light, dark] = await Promise.all([
      import('shiki/core'), import('shiki/engine/javascript'), import('shiki/langs/javascript.mjs'), import('shiki/langs/html.mjs'), import('shiki/langs/css.mjs'), import('shiki/themes/github-light.mjs'), import('shiki/themes/github-dark.mjs'),
    ]);
    const h = await createHighlighterCore({ engine: createJavaScriptRegexEngine(), langs: [js.default, html.default, css.default], themes: [light.default, dark.default] });
    return (code, lang, isDark) => h.codeToHtml(code, { lang: lang === 'js' ? 'javascript' : lang, theme: isDark ? 'github-dark' : 'github-light', colorReplacements: isDark ? { '#24292e': 'transparent' } : { '#ffffff': 'transparent', '#fff': 'transparent' } });
  })());

export function CodeBlock({ code, lang, className }: { code: string; lang: string; className?: string }) {
  const dark = useDark();
  const [html, setHtml] = useState('');
  useEffect(() => {
    let alive = true;
    // Without internet the colours may be missing. The code still shows, and the next page tries again.
    load().then((h) => alive && setHtml(h(code, lang, dark)), () => { ready = null; });
    return () => { alive = false; };
  }, [code, lang, dark]);
  const box = cn('overflow-auto scroll-thin font-mono [&_pre]:!bg-transparent [&_pre]:font-mono', className);
  return html ? <div dir="ltr" className={box} dangerouslySetInnerHTML={{ __html: html }} /> : <div dir="ltr" className={box}><pre>{code}</pre></div>;
}
