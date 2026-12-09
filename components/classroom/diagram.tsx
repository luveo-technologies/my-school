'use client';
import { useEffect, useId, useState } from 'react';
import { useDark } from '@/lib/hooks';

export function Diagram({ source }: { source: string }) {
  const id = useId().replace(/[^a-z0-9]/gi, '');
  const dark = useDark();
  const [svg, setSvg] = useState('');
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const { default: mermaid } = await import('mermaid');
        mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: dark ? 'dark' : 'neutral', fontFamily: 'inherit' });
        const out = await mermaid.render(`diagram-${id}`, source);
        if (alive) { setSvg(out.svg); setError(false); }
      } catch {
        document.getElementById(`ddiagram-${id}`)?.remove();
        if (alive) setError(true);
      }
    })();
    return () => { alive = false; };
  }, [source, dark, id]);
  if (error) return <pre dir="ltr" className="size-full overflow-auto scroll-thin rounded-lg bg-muted p-3 font-mono text-xs">{source}</pre>;
  return <div dir="ltr" className="grid size-full place-items-center [&_svg]:max-h-full [&_svg]:max-w-full" dangerouslySetInnerHTML={{ __html: svg }} />;
}
