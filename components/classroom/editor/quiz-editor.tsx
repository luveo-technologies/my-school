'use client';
import { PlusIcon, Trash2Icon } from 'lucide-react';
import type { QuizContent, QuizQuestion, TopicId } from '@/types';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { modeOf } from '@/lib/math/as-problem';
import { useT } from '@/lib/i18n';
import { newId } from '@/lib/storage/db';

export function QuizEditor({ content, topic, onChange }: { content: QuizContent; topic: TopicId; onChange: (c: QuizContent) => void }) {
  const t = useT();
  const patch = (id: string, p: Partial<QuizQuestion>) => onChange({ ...content, questions: content.questions.map((q) => (q.id === id ? { ...q, ...p } : q)) });
  const add = (kind: 'single' | 'short') => {
    const [a, b] = [newId('o'), newId('o')];
    onChange({ ...content, questions: [...content.questions, { id: newId('q'), kind, topic, prompt: '', explanation: '', points: 1, hints: ['Read the question once more.', 'What is it asking you to find?', 'Write down what you know first.', 'Look at the explanation.'], ...(kind === 'short' ? { answer: '', answerMode: 'value' as const } : { options: [{ id: a, text: '' }, { id: b, text: '' }], correct: [a] }) }] });
  };
  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 p-6">
      {content.questions.map((q, i) => (
        <section key={q.id} className="space-y-3 rounded-lg border bg-card p-4">
          <div className="flex items-center justify-between"><h3 className="font-medium">{t('Question {n}', { n: i + 1 })}</h3><Button variant="ghost" size="icon-sm" className="text-destructive" aria-label={t('Delete')} onClick={() => onChange({ ...content, questions: content.questions.filter((x) => x.id !== q.id) })}><Trash2Icon /></Button></div>
          <Textarea rows={2} value={q.prompt} onChange={(e) => patch(q.id, { prompt: e.target.value, statement: undefined })} aria-label={t('Question')} />
          {q.kind === 'short' ? (
            <Label className="grid gap-1.5">{t('Right answer')}<Input dir="ltr" value={q.answer} onChange={(e) => patch(q.id, { answer: e.target.value, answerMode: modeOf(e.target.value) })} className="font-mono" /></Label>
          ) : (
            <ul className="space-y-2">
              {q.options!.map((o, k) => (
                <li key={o.id} className="flex items-center gap-2">
                  <Checkbox checked={q.correct!.includes(o.id)} aria-label={t('Right answer')} onCheckedChange={(on) => { const correct = on ? [...q.correct!, o.id] : q.correct!.filter((x) => x !== o.id); patch(q.id, { correct, kind: correct.length > 1 ? 'multiple' : 'single' }); }} />
                  <Input value={o.text} onChange={(e) => patch(q.id, { options: q.options!.map((x) => (x.id === o.id ? { ...x, text: e.target.value } : x)) })} aria-label={t('Choice {n}', { n: k + 1 })} />
                  <Button variant="ghost" size="icon-sm" disabled={q.options!.length <= 2} aria-label={t('Delete')} onClick={() => patch(q.id, { options: q.options!.filter((x) => x.id !== o.id), correct: q.correct!.filter((x) => x !== o.id) })}><Trash2Icon /></Button>
                </li>
              ))}
              {q.options!.length < 6 && <Button variant="ghost" size="sm" onClick={() => patch(q.id, { options: [...q.options!, { id: newId('o'), text: '' }] })}><PlusIcon /> {t('Add a choice')}</Button>}
            </ul>
          )}
          <Textarea rows={2} value={q.explanation} onChange={(e) => patch(q.id, { explanation: e.target.value, explanationSi: undefined })} aria-label={t('Explanation')} />
        </section>
      ))}
      <div className="flex gap-2"><Button variant="outline" onClick={() => add('single')}><PlusIcon /> {t('Choice question')}</Button><Button variant="outline" onClick={() => add('short')}><PlusIcon /> {t('Typed answer')}</Button></div>
    </div>
  );
}
