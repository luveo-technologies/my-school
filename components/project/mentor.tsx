'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { SendIcon } from 'lucide-react';
import { toast } from 'sonner';
import type { ChatMessage, Project } from '@/types';
import { MicButton } from '@/components/app/mic-button';
import { Websites } from '@/components/app/websites';
import { Rich } from '@/components/maths/math-text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { chat } from '@/lib/api';
import { planOf } from '@/lib/content/projects';
import { useT } from '@/lib/i18n';
import { newId } from '@/lib/storage/db';
import { ERROR_MARK } from '@/lib/tutor/helpers';
import type { Entry } from './preview';

/** Where the student is in a project with levels. The answers stay out of it. */
function levelsText(project: Project): string {
  const quest = planOf(project).quest!;
  const at = quest.levels.find((l) => !project.quest?.levels[l.id]);
  const note = at?.tasks.map((k) => { const proof = project.quest?.proofs[k.id]; return `- ${k.prompt}${proof?.fix.length ? ` (last time this was missing: ${proof.fix.join(' ')})` : ''}`; }).join('\n');
  return `Levels of the project:\n${quest.levels.map((l, i) => `${i + 1}. ${l.title}: ${l.goal}${project.quest?.levels[l.id] ? ' (finished)' : ''}`).join('\n')}\n\n${at ? `The student is on the level “${at.title}”:\n${note}` : 'Every level is finished.'}`;
}
export function Mentor({ project, logs, onChat }: { project: Project; logs: Entry[]; onChat: (fn: (c: ChatMessage[]) => ChatMessage[]) => void }) {
  const t = useT();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [searching, setSearching] = useState(false);
  const stop = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [project.chat]);
  useEffect(() => () => stop.current?.abort(), []);
  const ask = async (question: string) => {
    if (!question.trim() || busy) return;
    const template = planOf(project);
    const waiting = project.checks.find((c) => !project.passed.includes(c.id));
    // Each new question about the same check gets the next, clearer hint.
    const turn = project.chat.filter((m) => m.role === `mentor:${waiting?.id}`).length;
    const id = newId('m');
    onChat((c) => [...c, { id: newId('m'), role: 'student', text: question.trim(), at: Date.now() }, { id, role: `mentor:${waiting?.id ?? ''}`, text: '', at: Date.now() }]);
    setText('');
    setBusy(true);
    const add = (more: string) => onChat((c) => c.map((m) => (m.id === id ? { ...m, text: m.text + more } : m)));
    const error = logs.findLast((l) => l.kind === 'error');
    stop.current = new AbortController();
    try {
      await chat({
        mode: 'mentor', text: question.trim(), topic: template.topic, title: `${project.title}. ${project.brief}`, turn, points: waiting ? template.hints[waiting.id] ?? [] : [],
        history: project.chat.map((m) => ({ role: m.role === 'student' ? 'student' : 'teacher', text: m.text })),
        material: template.quest ? levelsText(project) : `${project.files.map((f) => `# ${f.name}\n${f.content}`).join('\n\n').slice(0, 24_000)}\n\nCheck that fails: ${waiting?.label ?? 'none'}${error ? `\n${ERROR_MARK} ${error.text}${error.line ? ` (script.js, line ${error.line})` : ''}` : ''}`,
      }, {
        turn: () => {}, text: add, si: (si) => add(`\n${si}`),
        searching: setSearching,
        warning: (warning) => toast(warning),
        sources: (sources) => onChat((c) => c.map((m) => m.id === id ? { ...m, sources } : m)),
      }, stop.current.signal);
    } catch (e) {
      if (!stop.current.signal.aborted) { toast.error(e instanceof Error ? t(e.message) : t('There was no answer.')); onChat((c) => c.filter((m) => m.id !== id)); }
    }
    setBusy(false);
    setSearching(false);
  };
  const send = (e: FormEvent) => { e.preventDefault(); void ask(text); };
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto scroll-thin p-4" aria-live="polite">
        {!project.chat.length && <p className="text-sm text-muted-foreground">{planOf(project).quest ? t('Your teacher sees which level you are on. Ask anything about it.') : t('The mentor sees your code, the last error and the check you are on. You get a hint first, not the answer.')}</p>}
        {project.chat.map((m) => m.role === 'student' ? <p key={m.id} className="ms-auto w-fit max-w-[88%] rounded-2xl rounded-ee-sm bg-project-soft px-3.5 py-2 text-[15px]">{m.text}</p> : <div key={m.id} className="border-s-2 border-project ps-3 text-[15px] leading-relaxed whitespace-pre-line">{m.text ? <><Rich text={m.text} plain /><Websites list={m.sources} name="From these websites" /></> : <Spinner />}</div>)}
        {searching && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner className="size-4" /> {t('Searching the web')}</p>}
        <div ref={end} />
      </div>
      <div className="space-y-2 border-t p-3">
        <div className="flex flex-wrap gap-2">{[t('I am stuck'), t('What should I do next?'), planOf(project).quest ? t('Explain it in an easier way') : t('Explain the error')].map((q) => <Button key={q} variant="outline" size="xs" disabled={busy} onClick={() => void ask(q)}>{q}</Button>)}</div>
        <form onSubmit={send} className="flex gap-1.5"><Input value={text} onChange={(e) => setText(e.target.value)} aria-label={t('Ask the mentor')} maxLength={1500} /><MicButton onText={(v) => setText((s) => (s ? `${s} ${v}` : v))} /><Button type="submit" size="icon" disabled={!text.trim() || busy} aria-label={t('Send')}><SendIcon className="rtl:rotate-180" /></Button></form>
      </div>
    </div>
  );
}
