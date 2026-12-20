import type { ReactNode } from 'react';

export function Row({ title, note, id, children }: { title: string; note?: string; id?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5 py-4">
      <div className="min-w-0 flex-1 basis-60"><label htmlFor={id} className="font-medium">{title}</label>{note && <p className="text-sm text-muted-foreground">{note}</p>}</div>
      <div className="max-w-full shrink-0">{children}</div>
    </div>
  );
}
