'use client';
/** The study chat: what each chat is about (lessons and files), and the jobs it can do with them. */
import { toast } from 'sonner';
import { create } from 'zustand';
import type { Course, Material, Scene, StudyMessage, StudyThread, TopicId } from '@/types';
import { chat, makePage, mistakeDoctor, textAbout, webSearch } from '@/lib/api';
import { searchWords } from '@/lib/ai/wiki';
import { TOPIC_NAMES } from '@/lib/config';
import { makeCourse, quizPage, recapPage } from '@/lib/content/build';
import { materialOf } from '@/lib/content/make';
import { guessTopic } from '@/lib/content/topics';
import { readMaterial } from '@/lib/files';
import { say } from '@/lib/i18n';
import type { PracticeTopic } from '@/lib/math/generators';
import { db, newId } from '@/lib/storage/db';
import { makeQuestions } from '@/lib/tutor/general';
import { isWorking } from '@/lib/tutor/helpers';
import { cleanTitle } from '@/lib/tutor/outline';
import { groupReview, useLearning, type ReviewGroup } from './learning';
import { useLibrary } from './library';
import { useSettings } from './settings';

export interface Ref { id: string; name: string }
export type Job = 'quiz' | 'idea' | 'words' | 'plan';
/** What each button says, and what the chat is asked for. */
export const JOBS: Record<Job, string> = { quiz: 'Give me a quiz', idea: 'Explain the main idea', words: 'What are the key words?', plan: 'Plan my week' };

interface Store {
  ready: boolean;
  threads: StudyThread[];
  currentId: string | null;
  files: Material[];
  /** The lessons and files the open chat is about. */
  about: Ref[];
  busy: boolean;
  /** Look for each question on the web first. */
  web: boolean;
  setWeb: (web: boolean) => void;
  /** The search is running, and the answer comes after it. */
  searching: boolean;
  load: (again?: boolean) => Promise<void>;
  newThread: () => void;
  openThread: (id: string) => void;
  removeThread: (id: string) => Promise<void>;
  setAbout: (about: Ref[]) => void;
  addFiles: (list: File[]) => Promise<string[]>;
  removeFile: (id: string) => Promise<void>;
  send: (text: string, job?: Job) => Promise<void>;
  stop: () => void;
}
const groupName = (g: ReviewGroup) => (g.topic === 'other' ? g.lesson || say('Other questions') : say(TOPIC_NAMES[g.topic].en));
let stopper: AbortController | null = null;

export const useStudy = create<Store>()((set, get) => {
  const current = () => get().threads.find((x) => x.id === get().currentId);
  const change = (id: string, fn: (t: StudyThread) => StudyThread) => {
    set((s) => ({ threads: s.threads.map((x) => (x.id === id ? { ...fn(x), updatedAt: Date.now() } : x)) }));
    const row = get().threads.find((x) => x.id === id);
    if (row) void db.threads.put(row);
  };
  const add = (threadId: string, m: Partial<StudyMessage>) => {
    const row: StudyMessage = { id: newId('m'), role: 'teacher', text: '', at: Date.now(), ...m };
    change(threadId, (t) => ({ ...t, messages: [...t.messages, row] }));
    return row.id;
  };
  const edit = (threadId: string, id: string, fn: (m: StudyMessage) => StudyMessage) => change(threadId, (t) => ({ ...t, messages: t.messages.map((m) => (m.id === id ? fn(m) : m)) }));
  /** The chosen lessons and files, as text the tutor can read. */
  const sources = () => {
    const ids = new Set(get().about.map((a) => a.id));
    const courses = useLibrary.getState().courses.filter((c) => ids.has(c.id));
    const files = get().files.filter((f) => ids.has(f.id));
    return { courses, files, text: [...files.map((f) => `# ${f.name}\n${f.text}`), ...courses.map((c) => `# ${c.title}\n${materialOf(c)}`)].join('\n\n').slice(0, 28_000) };
  };

  /** A quiz opens in the classroom, where it is marked and what goes wrong is kept for Practice. */
  const quiz = async (threadId: string, words: string) => {
    const id = add(threadId, {});
    const tell = (text: string) => edit(threadId, id, (m) => ({ ...m, text }));
    const { locale, pace, roles } = useSettings.getState();
    const seed = Math.floor(Math.random() * 1e6);
    const page = (questions: Extract<Scene['content'], { type: 'quiz' }>['questions'], topic: TopicId = 'other'): Scene => ({ id: `q${seed}`, title: 'Practice', points: [], topic, status: 'ready', actions: [], content: { type: 'quiz', questions } });
    const ready = async (name: string, topic: TopicId, scenes: Scene[], text = 'Your quiz is ready. Ask for a hint when you are stuck.') => {
      const course: Course = makeCourse({ id: newId('c'), title: say('Practice: {topics}', { topics: name }), prompt: name, topic, locale, pace, roles, source: 'generated', engine: 'built-in', at: Date.now(), scenes });
      await useLibrary.getState().save(course);
      const count = scenes[0].content?.type === 'quiz' ? scenes[0].content.questions.length : 0;
      edit(threadId, id, (m) => ({ ...m, text: say(text), quiz: { id: course.id, title: name, count } }));
    };
    const maths = (topic: PracticeTopic, name: string) => ready(name, topic, [quizPage([topic], `q${seed}`, seed, 8, pace, 'Practice'), recapPage([topic], `r${seed}`)]);
    const { courses, files, text } = sources();

    if (words) {
      const topic = guessTopic(words);
      if (topic !== 'other') return maths(topic, say(TOPIC_NAMES[topic].en));
      const found = await textAbout(words.slice(0, 300)).catch(() => '');
      const name = cleanTitle(words);
      const questions = found ? makeQuestions(found, name, seed, 8) : [];
      return questions.length < 3 ? tell(say('I could not make a quiz about that. Try a shorter topic, like “volcano”.')) : ready(name, 'other', [page(questions)]);
    }
    if (courses.length || files.length) {
      const name = courses[0]?.title ?? files[0].name.replace(/\.\w{2,5}$/, '');
      const topic = courses[0]?.topic ?? 'other';
      if (topic !== 'other' && !files.length && courses.every((c) => c.topic === topic)) return maths(topic, name);
      const made = await makePage({ item: { id: `q${seed}`, title: 'Practice', type: 'quiz', points: [] }, topic: 'other', courseTitle: name, pace, seed, material: text.slice(0, 20_000), earlier: [] }).catch(() => null);
      const questions = made?.scene.content?.type === 'quiz' ? made.scene.content.questions : [];
      return questions.length ? ready(name, 'other', [page(questions)]) : tell(say('There is too little text in it for a quiz. Choose another lesson or file.'));
    }
    const groups = groupReview(useLearning.getState().review).slice(0, 3);
    if (!groups.length) return tell(say('Choose a lesson or a file first. Then I can make a quiz about it.'));
    const topics = groups.filter((g) => g.topic !== 'other').map((g) => g.topic as PracticeTopic);
    const again = groups.flatMap((g) => g.items).flatMap((r, i) => (r.topic === 'other' && r.item ? [{ ...r.item, id: `s${seed}-${i}` }] : [])).slice(0, topics.length ? 4 : 8);
    const more = topics.length ? quizPage(topics, `q${seed}`, seed, 8 - again.length, pace, 'Practice') : null;
    const questions = [...again, ...(more?.content?.type === 'quiz' ? more.content.questions : [])];
    return ready(groups.map(groupName).join(', '), topics[0] ?? 'other', [page(questions, topics[0]), ...(topics.length ? [recapPage(topics, `r${seed}`)] : [])], 'These come from what you got wrong. Ask for a hint when you are stuck.');
  };
  const mistake = async (threadId: string, text: string) => {
    const [question, ...working] = text.split('\n').map((l) => l.trim()).filter(Boolean);
    const id = add(threadId, {});
    const { data: d } = await mistakeDoctor(question, working);
    const line = d.firstErrorStep ? d.steps.find((s) => s.n === d.firstErrorStep) : null;
    const why = useSettings.getState().locale === 'si' && d.explanationSi ? d.explanationSi : d.explanation;
    edit(threadId, id, (m) => ({ ...m, text: line ? `${say('Line {n} is the first one that is wrong:', { n: line.n })} ${line.studentText}\n${why}\n${say('Try that line again. If you want the full fix, open Fix My Work.')}` : `${say('Every line is right.')} ${why}` }));
  };
  const plan = (threadId: string) => {
    const groups = groupReview(useLearning.getState().review).slice(0, 2);
    if (!groups.length) return void add(threadId, { text: say('You have not got anything wrong yet. Do a lesson first. Then I can plan your week from your mistakes.') });
    const read = 'Day {n}. {a}: read the page again, then answer 3 questions in Practice.';
    const test = 'Day {n}. {a}: 5 questions in Practice, without looking at your notes.';
    // Work from outside a lesson has no page to read again.
    const days: [string, string][] = [...groups.flatMap((g): [string, string][] => [...(g.items.some((r) => r.lessonId) ? [[read, groupName(g)] as [string, string]] : []), [test, groupName(g)]]), ['Day {n}. Everything that is waiting for you in Practice.', '']];
    add(threadId, { text: `${say('This comes from your last mistakes.')} ${say('Each day takes about 20 minutes.')}\n${days.map(([d, name], i) => say(d, { n: i + 1, a: name })).join('\n')}` });
  };
  /** "And when was it built?" says nothing to a search engine without what the chat is about. */
  const lookFor = (text: string, earlier: StudyMessage[], lesson: string) => {
    const before = earlier.filter((m) => m.role === 'student').at(-1)?.text ?? lesson;
    return before && /\b(it|its|they|them|their|he|him|his|she|her|this|that|these|those|there|more)\b/i.test(text) ? `${searchWords(before)} ${text}` : text;
  };
  const answer = async (threadId: string, text: string, earlier: StudyMessage[], web: boolean) => {
    const { courses, text: material } = sources();
    const said = guessTopic(text);
    const id = add(threadId, {});
    stopper = new AbortController();
    const { signal } = stopper;
    const now = () => get().threads.find((x) => x.id === threadId)?.messages.find((m) => m.id === id)?.text;
    const more = (piece: string) => edit(threadId, id, (m) => ({ ...m, text: m.text + piece }));
    try {
      set({ searching: web });
      const asked = lookFor(text, earlier, courses[0]?.title ?? '').slice(0, 300);
      const found = web ? await webSearch(asked, signal).catch(() => null) : null;
      set({ searching: false });
      signal.throwIfAborted();
      if (web && !found?.notes) toast(say('No website was found. This answer is without the web.'));
      if (found?.warning) toast(say(found.warning));
      await chat({
        mode: 'study', web: found?.notes, asked, text, topic: said !== 'other' ? said : courses[0]?.topic ?? 'other', title: courses[0]?.title ?? '', points: courses[0]?.scenes.flatMap((s) => s.points).slice(0, 12) ?? [], turn: earlier.filter((m) => m.role === 'teacher').length,
        history: earlier.map((m) => ({ role: m.role, text: m.text })).filter((m) => m.text), material,
      }, { turn: () => { if (now()) more('\n'); }, text: more, si: useSettings.getState().locale === 'mixed' ? (si) => more(`\n${si}`) : undefined }, signal);
      if (found?.notes) edit(threadId, id, (m) => ({ ...m, sources: found.sources.slice(0, 6) }));
    } catch (e) {
      if (!signal.aborted) more(say(e instanceof Error ? e.message : 'That did not work. Try again.'));
    }
    set({ searching: false });
    if (signal.aborted && !now()) change(threadId, (t) => ({ ...t, messages: t.messages.filter((m) => m.id !== id) }));
  };

  return {
    ready: false, threads: [], currentId: null, files: [], about: [], busy: false, web: false, searching: false,
    setWeb: (web) => set({ web }),
    load: async (again) => {
      if (again ? !get().ready || get().busy : get().ready) return;
      const [threads, files] = await Promise.all([db.threads.orderBy('updatedAt').reverse().toArray(), db.materials.orderBy('createdAt').reverse().toArray()]);
      // Opened and never used: there is nothing in them to go back to.
      set((s) => ({ threads: threads.filter((t) => t.messages.length), files, ready: true, currentId: threads.some((t) => t.id === s.currentId) ? s.currentId : null }));
    },
    newThread: () => { get().stop(); set({ currentId: null, about: [] }); },
    openThread: (id) => { get().stop(); set((s) => ({ currentId: id, about: s.threads.find((x) => x.id === id)?.about ?? [] })); },
    removeThread: async (id) => {
      if (get().currentId === id) get().newThread();
      set((s) => ({ threads: s.threads.filter((x) => x.id !== id) }));
      await db.threads.delete(id);
    },
    setAbout: (about) => {
      set({ about });
      const id = get().currentId;
      if (id) change(id, (t) => ({ ...t, about }));
    },
    addFiles: async (list) => {
      const failed: string[] = [];
      for (const f of list) {
        try {
          const m = await readMaterial(f);
          await db.materials.put(m);
          set((s) => ({ files: [m, ...s.files] }));
          get().setAbout([...get().about, { id: m.id, name: m.name }]);
        } catch (e) { failed.push(e instanceof Error ? e.message : f.name); }
      }
      return failed;
    },
    removeFile: async (id) => {
      set((s) => ({ files: s.files.filter((f) => f.id !== id) }));
      if (get().about.some((a) => a.id === id)) get().setAbout(get().about.filter((a) => a.id !== id));
      await db.materials.delete(id);
    },
    stop: () => { stopper?.abort(); stopper = null; set({ busy: false }); },
    send: async (text, job) => {
      if (get().busy) return;
      const earlier = current()?.messages ?? [];
      let id = get().currentId;
      if (!id) {
        const at = Date.now();
        const row: StudyThread = { id: (id = newId('w')), title: (job && get().about[0]?.name) || cleanTitle(text.split('\n')[0]).slice(0, 60), about: get().about, messages: [], createdAt: at, updatedAt: at };
        set((s) => ({ threads: [row, ...s.threads], currentId: id }));
      }
      const threadId = id;
      add(threadId, { role: 'student', text });
      set({ busy: true });
      const asked = text.match(/^(?:please )?(?:quiz|test) me(?: (?:on|about))?\s*(.*?)[.!?]*$/i);
      try {
        if (job === 'plan') plan(threadId);
        else if (job === 'quiz' || asked) await quiz(threadId, asked && !/^(this|it|that|these|my (lesson|notes|file))$/i.test(asked[1]) ? asked[1] : '');
        else if (isWorking(text)) await mistake(threadId, text);
        else await answer(threadId, job ? `${JOBS[job]}${job === 'idea' ? ' in simple words' : ''}` : text, earlier, get().web && !job);
      } catch (e) {
        add(threadId, { text: say(e instanceof Error ? e.message : 'That did not work. Try again.') });
      }
      set({ busy: false });
    },
  };
});
