'use client';
/** The class engine: plays a page's actions one by one, and answers when a student puts a hand up. */
import { create } from 'zustand';
import type { Action, BoardShape, ChatMessage, Course, Scene, SpotStyle } from '@/types';
import { chat } from '@/lib/api';
import { contextOf } from '@/lib/tutor/reply';
import { newId } from '@/lib/storage/db';
import { getReady, speak, stopSpeaking } from '@/lib/speech';
import { useLibrary } from './library';
import { useSettings } from './settings';

export interface Caption { role: string; text: string; si?: string }
export interface ShownShape { key: string; shape: BoardShape; order: number }
interface Stage {
  spotlight: string | null;
  /** How the teacher shows it: lifted, marked, a ring, a line or an arrow. */
  how?: SpotStyle;
  laser: string | null;
  shapes: ShownShape[];
  boardOpen: boolean;
  /** Draw only shapes added by this step; older ones are simply there. */
  freshFrom: number;
}
const EMPTY: Stage = { spotlight: null, how: undefined, laser: null, shapes: [], boardOpen: false, freshFrom: 0 };

/** What the page looks like after the first `count` actions. Lets notes jump to any line. */
export function stageAt(scene: Scene | undefined, count: number): Stage {
  let s = EMPTY;
  for (const a of (scene?.actions ?? []).slice(0, count)) {
    if (a.type === 'SPOTLIGHT') s = { ...s, spotlight: a.elementId, how: a.how, laser: null, boardOpen: false };
    if (a.type === 'LASER_POINT') s = { ...s, laser: a.elementId, spotlight: null, boardOpen: false };
    if (a.type === 'WHITEBOARD_DRAW') {
      const kept = a.clear ? [] : s.shapes;
      s = { ...s, spotlight: null, laser: null, boardOpen: true, freshFrom: kept.length, shapes: [...kept, ...a.shapes.map((shape, order) => ({ key: `${a.id}-${order}`, shape, order }))] };
    }
  }
  return s;
}

interface Store extends Stage {
  courseId: string | null;
  index: number;
  step: number;
  status: 'idle' | 'playing' | 'paused' | 'ended';
  caption: Caption | null;
  talking: string | null;
  debate: { topic: string; turns: Caption[] } | null;
  push: { state: Record<string, number | string | boolean>; at: number } | null;
  video: { elementId: string; at: number } | null;
  messages: ChatMessage[];
  asking: boolean;
  finished: boolean;
  startedAt: number;
  open: (course: Course, index?: number) => void;
  leave: () => void;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  goTo: (index: number, autoplay?: boolean) => void;
  jump: (step: number) => void;
  toggleBoard: () => void;
  ask: (text: string) => Promise<void>;
  finish: () => void;
}
let run = 0;
const course = () => useLibrary.getState().courses.find((c) => c.id === usePlayer.getState().courseId);
const sceneNow = () => course()?.scenes[usePlayer.getState().index];
const spoken = (text: string, si?: string) => (useSettings.getState().locale === 'si' && si ? si : text);

const roleOf = (id: string) => (course()?.roles ?? useSettings.getState().roles).find((r) => r.id === id);
/** The lines that come next, also from the start of the next page. */
function comingUp(step: number) {
  const { index } = usePlayer.getState();
  const said = (list: Action[] = []) => list.flatMap((a) => (a.type === 'SPEAK' ? [a] : 'turns' in a ? a.turns : []));
  return [...said(sceneNow()?.actions.slice(step)).slice(0, 8), ...said(course()?.scenes[index + 1]?.actions).slice(0, 2)].map((l) => ({ text: spoken(l.text, l.si), role: roleOf(l.role) }));
}

export const usePlayer = create<Store>()((set, get) => {
  const say = async (line: Caption, mine: number) => {
    set({ caption: line, talking: line.role });
    await speak(spoken(line.text, line.si), roleOf(line.role));
    if (mine === run) set({ talking: null });
  };
  const perform = async (a: Action, mine: number, scene: Scene, step: number) => {
    set(stageAt(scene, step + 1));
    if (a.type === 'SPEAK') await say(a, mine);
    else if (a.type === 'DISCUSSION' || a.type === 'ROUNDTABLE_DEBATE') {
      set({ debate: { topic: a.topic, turns: [] } });
      for (const turn of a.turns) {
        if (mine !== run) return;
        set((s) => ({ debate: { topic: a.topic, turns: [...(s.debate?.turns ?? []), turn] } }));
        await say(turn, mine);
      }
    } else if (a.type === 'INTERACTIVE_UPDATE') set({ push: { state: a.state, at: Date.now() } });
    else if (a.type === 'PLAY_VIDEO') set({ video: { elementId: a.elementId, at: Date.now() } });
    else if (a.type === 'WHITEBOARD_DRAW') await new Promise((r) => setTimeout(r, 450)); // The teacher talks while the pen moves.
  };
  const loop = async () => {
    const mine = ++run;
    set({ status: 'playing' });
    for (;;) {
      const scene = sceneNow();
      const { step } = get();
      const action = scene?.actions[step];
      if (!scene || !action) break;
      if (action.type !== 'DISCUSSION' && action.type !== 'ROUNDTABLE_DEBATE' && action.type !== 'SPEAK') set({ debate: null });
      getReady(comingUp(step));
      await perform(action, mine, scene, step);
      if (mine !== run) return;
      set({ step: step + 1 });
    }
    set({ status: 'ended', talking: null, spotlight: null, laser: null });
    const scene = sceneNow();
    const last = get().index >= (course()?.scenes.length ?? 1) - 1;
    if (scene?.content?.type !== 'slide' || !useSettings.getState().autoNext) return;
    await new Promise((r) => setTimeout(r, 1100));
    if (mine !== run) return;
    if (last) get().finish();
    else if (course()?.scenes[get().index + 1]?.status === 'ready') get().goTo(get().index + 1, true);
  };
  const halt = () => {
    run++;
    stopSpeaking();
    set({ talking: null });
  };
  return {
    ...EMPTY,
    courseId: null, index: 0, step: 0, status: 'idle', caption: null, talking: null, debate: null, push: null, video: null,
    messages: [], asking: false, finished: false, startedAt: 0,
    open: (c, index = 0) => {
      halt();
      set({ ...EMPTY, courseId: c.id, index: Math.min(index, c.scenes.length - 1), step: 0, status: 'idle', caption: null, debate: null, messages: [], finished: false, startedAt: Date.now() });
      getReady(comingUp(0));
    },
    leave: () => { halt(); getReady([]); set({ courseId: null, status: 'idle' }); },
    play: () => {
      const scene = sceneNow();
      if (!scene?.content) return;
      if (get().step >= scene.actions.length) set({ ...EMPTY, step: 0, debate: null });
      void loop();
    },
    pause: () => { halt(); set({ status: 'paused' }); },
    toggle: () => (get().status === 'playing' ? get().pause() : get().play()),
    goTo: (index, autoplay) => {
      const total = course()?.scenes.length ?? 0;
      if (index < 0 || index >= total) return;
      const was = get().status === 'playing';
      halt();
      set({ ...EMPTY, index, step: 0, status: 'idle', caption: null, debate: null, finished: false });
      if (autoplay ?? was) get().play();
      else getReady(comingUp(0));
    },
    jump: (step) => {
      halt();
      set({ ...stageAt(sceneNow(), step + 1), step, debate: null });
      void loop();
    },
    toggleBoard: () => set((s) => ({ boardOpen: !s.boardOpen, freshFrom: s.shapes.length, shapes: s.shapes.length ? s.shapes : stageAt(sceneNow(), 99).shapes })),
    ask: async (text) => {
      const was = get().status;
      halt();
      if (was === 'playing') set({ status: 'paused' });
      const history = get().messages.map(({ role, text: t }) => ({ role, text: t }));
      const add = (role: string, t = '') => set((s) => ({ messages: [...s.messages, { id: newId('c'), role, text: t, at: Date.now() }] }));
      add('student', text);
      set({ asking: true });
      const mine = run;
      try {
        await chat(
          { text, mode: 'class', history, turn: history.length, ...contextOf(sceneNow()), material: course()?.topic === 'other' ? course()!.scenes.map((s) => `# ${s.title}\n${s.points.join('\n')}`).join('\n').slice(0, 20_000) : '' },
          {
            turn: (role) => { add(role); if (mine === run) set({ caption: { role, text: '' }, talking: role }); },
            text: (piece) => {
              set((s) => ({ messages: s.messages.map((m, i) => (i === s.messages.length - 1 ? { ...m, text: m.text + piece } : m)) }));
              if (mine === run) set((s) => ({ caption: s.caption && { ...s.caption, text: s.caption.text + piece } }));
            },
            si: (si) => { if (mine === run) set((s) => ({ caption: s.caption && { ...s.caption, si } })); },
          },
        );
      } catch (error) {
        add('teacher', error instanceof Error ? error.message : 'I could not answer that. Please ask again.');
      }
      set({ asking: false });
      if (mine === run) set({ talking: null });
    },
    finish: () => { halt(); set({ finished: true, status: 'ended' }); },
  };
});
