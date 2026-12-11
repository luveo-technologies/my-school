'use client';
import { BookmarkCheckIcon, BookmarkIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { formulaById } from '@/lib/content/formulas';
import { useT } from '@/lib/i18n';
import { log } from '@/lib/research';
import { useLearning } from '@/stores/learning';

export function SaveFormula({ id, size = 'sm', className }: { id: string; size?: 'sm' | 'icon'; className?: string }) {
  const t = useT();
  const saved = useLearning((s) => s.pocket.some((p) => p.id === id));
  const card = formulaById(id);
  if (!card) return null;
  const toggle = () => {
    const { save, remove } = useLearning.getState();
    if (saved) return void remove(id);
    void save(card);
    log({ tool: 'formula-pocket', action: 'save', topic: card.topic });
    toast.success(t('Saved to your Formula Pocket'), { description: card.name });
  };
  if (size === 'icon')
    return (
      <Button type="button" size="icon-sm" variant="ghost" onClick={toggle} aria-pressed={saved} aria-label={saved ? t('Saved') : t('Save to Pocket')} title={saved ? t('Saved') : t('Save to Pocket')} className={className}>
        {saved ? <BookmarkCheckIcon className="text-good-text" /> : <BookmarkIcon />}
      </Button>
    );
  return (
    <Button type="button" size={size} variant={saved ? 'secondary' : 'outline'} onClick={toggle} aria-pressed={saved} className={className}>
      {saved ? <BookmarkCheckIcon className="text-good-text" /> : <BookmarkIcon />} {saved ? t('Saved') : t('Save to Pocket')}
    </Button>
  );
}
