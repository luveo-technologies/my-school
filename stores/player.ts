'use client';
/** The class engine: plays a page's actions one by one, and answers when a student puts a hand up. */
import { create } from 'zustand';
import { toast } from 'sonner';
import type { Action, ActionDraft, BoardShape, ChatMessage, Course, Scene, SpotStyle, Tone } from '@/types';
import { chat } from '@/lib/api';
import { contextOf } from '@/lib/tutor/reply';
import { newId } from '@/lib/storage/db';
import { displayScenes } from '@/lib/content/reveal';
import { playbackPause } from '@/lib/content/pauses';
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
  /** A chat or toolbar board choice stays in force while the lesson resumes. */
  boardPinned?: boolean;
  /** Draw only shapes added by this step; older ones are simply there. */
  freshFrom: number;
}
const EMPTY: Stage = { spotlight: null, how: undefined, laser: null, shapes: [], boardOpen: false, boardPinned: false, freshFrom: 0 };

/** What the page looks like after the first `count` actions. Lets notes jump to any line. */
export function stageAt(scene: Scene | undefined, count: number, base?: Stage): Stage {
  let s = EMPTY;
  let lastBoardAction = false;
  for (const a of (scene?.actions ?? []).slice(0, count)) {
    // Only the action being performed may override an explicit board choice.
    // Older board actions in the replay must not reopen or erase it.
    lastBoardAction = a.type === 'WHITEBOARD_DRAW' || a.type === 'WHITEBOARD_OPEN' || a.type === 'WHITEBOARD_HIDE' || a.type === 'WHITEBOARD_REMOVE' || a.type === 'CONTINUE';
    if (a.type === 'SPOTLIGHT') s = { ...s, spotlight: a.elementId, how: a.how, laser: null, boardOpen: false, boardPinned: false };
    if (a.type === 'LASER_POINT') s = { ...s, laser: a.elementId, spotlight: null, boardOpen: false, boardPinned: false };
    if (a.type === 'WHITEBOARD_DRAW') {
      const kept = a.clear ? [] : s.shapes;
      s = { ...s, spotlight: null, laser: null, boardOpen: true, boardPinned: false, freshFrom: kept.length, shapes: [...kept, ...a.shapes.map((shape, order) => ({ key: `${a.id}-${order}`, shape, order }))] };
    }
    if (a.type === 'WHITEBOARD_OPEN') {
      const kept = a.clear ? [] : s.shapes;
      s = { ...s, spotlight: null, laser: null, boardOpen: true, boardPinned: false, freshFrom: kept.length, shapes: kept };
    }
    if (a.type === 'WHITEBOARD_HIDE' || a.type === 'WHITEBOARD_REMOVE' || a.type === 'CONTINUE') {
      const clear = a.type === 'WHITEBOARD_REMOVE' ? a.clear !== false : a.type === 'WHITEBOARD_HIDE' ? a.clear === true : false;
      s = { ...s, boardOpen: false, boardPinned: false, freshFrom: clear ? 0 : s.shapes.length, shapes: clear ? [] : s.shapes };
    }
  }
  // A board choice made in chat is explicit state, not a stale flag. Keep it
  // while playback advances, unless the action being performed changed it.
  if (base?.boardPinned && !lastBoardAction) return { ...s, boardOpen: base.boardOpen, boardPinned: true, shapes: base.shapes, freshFrom: base.freshFrom };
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
  /** Look for each question on the web when this is on. */
  searching: boolean;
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
  removeBoard: () => void;
  ask: (text: string) => Promise<void>;
  finish: () => void;
}
let run = 0;
let chatAbort: AbortController | null = null;
const course = () => useLibrary.getState().courses.find((c) => c.id === usePlayer.getState().courseId);
const scenesNow = () => displayScenes(course()?.scenes ?? []);
const sceneNow = () => scenesNow()[usePlayer.getState().index];
const spoken = (text: string, si?: string) => (useSettings.getState().locale === 'si' && si ? si : text);

const roleOf = (id: string) => (course()?.roles ?? useSettings.getState().roles).find((r) => r.id === id);
const BOARD_TONES = new Set<Tone>(['ink', 'muted', 'primary', 'amber', 'emerald', 'red', 'sky', 'violet', 'coral']);
const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : null;
/** Validate network/model board data before it reaches SVG or saved lesson state. */
function cleanShape(value: unknown): BoardShape | null {
  if (!value || typeof value !== 'object') return null;
  const s = value as Record<string, unknown>;
  const tone = typeof s.tone === 'string' && BOARD_TONES.has(s.tone as Tone) ? s.tone as Tone : 'ink';
  const x = number(s.x), y = number(s.y), w = number(s.w), h = number(s.h);
  if (s.kind === 'rect' && x !== null && y !== null && w !== null && h !== null && w > 0 && h > 0) return { kind: 'rect', x, y, w, h, tone, filled: s.filled === true };
  if (s.kind === 'circle' && x !== null && y !== null && number(s.r) !== null && number(s.r)! > 0) return { kind: 'circle', x, y, r: number(s.r)!, tone, filled: s.filled === true };
  if (s.kind === 'arrow' && [s.x1, s.y1, s.x2, s.y2].every((v) => number(v) !== null)) return { kind: 'arrow', x1: number(s.x1)!, y1: number(s.y1)!, x2: number(s.x2)!, y2: number(s.y2)!, tone, ...(number(s.bend) === null ? {} : { bend: number(s.bend)! }) };
  if (s.kind === 'path' && typeof s.d === 'string' && s.d.length <= 1200 && /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,\s+-]+$/.test(s.d)) return { kind: 'path', d: s.d, tone };
  if (s.kind === 'mark' && ['tick', 'cross', 'ring', 'under', 'star'].includes(String(s.mark)) && x !== null && y !== null && w !== null && h !== null) return { kind: 'mark', mark: s.mark as 'tick' | 'cross' | 'ring' | 'under' | 'star', x, y, w, h, tone };
  if (s.kind === 'text' && typeof s.text === 'string' && s.text.length <= 200 && x !== null && y !== null && number(s.size) !== null) return { kind: 'text', x, y, text: s.text, size: number(s.size)!, tone, ...(w === null ? {} : { w }), ...(s.align === 'center' ? { align: 'center' as const } : {}) };
  if (s.kind === 'formula' && typeof s.tex === 'string' && s.tex.length <= 300 && x !== null && y !== null && number(s.size) !== null) return { kind: 'formula', x, y, tex: s.tex, size: number(s.size)!, tone };
  return null;
}
const cleanShapes = (value: unknown) => Array.isArray(value) ? value.map(cleanShape).filter((s): s is BoardShape => !!s).slice(0, 24) : [];
const slideDescription = (scene: Scene | undefined) => scene?.content?.type === 'slide' ? scene.content.elements.map((e) => `${e.id} (${e.type}): ${'text' in e ? e.text : 'label' in e ? e.label ?? '' : 'alt' in e ? e.alt : ''}`).join('\n').slice(0, 12_000) : '';
/** The lines that come next, also from the start of the next page. */
function comingUp(step: number) {
  const { index } = usePlayer.getState();
  const said = (list: Action[] = []) => list.flatMap((a) => (a.type === 'SPEAK' ? [a] : 'turns' in a ? a.turns : []));
  return [...said(sceneNow()?.actions.slice(step)).slice(0, 8), ...said(scenesNow()[index + 1]?.actions).slice(0, 2)].map((l) => ({ text: spoken(l.text, l.si), role: roleOf(l.role) }));
}

export const usePlayer = create<Store>()((set, get) => {
  const say = async (line: Caption, mine: number) => {
    set({ caption: line, talking: line.role });
    await speak(spoken(line.text, line.si), roleOf(line.role));
    if (mine === run) set({ talking: null });
  };
  const perform = async (a: Action, mine: number, scene: Scene, step: number) => {
    set(stageAt(scene, step + 1, get()));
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
    else if (a.type === 'PAUSE') await new Promise((r) => setTimeout(r, playbackPause(a.ms, a.reason)));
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
    if (scene?.content?.type !== 'slide' || !useSettings.getState().autoNext) return;
    await new Promise((r) => setTimeout(r, 1100));
    if (mine !== run) return;
    const scenes = scenesNow();
    if (get().index >= scenes.length - 1) get().finish();
    else if (scenes[get().index + 1]?.status === 'ready') get().goTo(get().index + 1, true);
  };
  const halt = () => {
    run++;
    chatAbort?.abort();
    chatAbort = null;
    stopSpeaking();
    set({ talking: null, asking: false, searching: false });
  };
  const applyBoardAction = (draft: ActionDraft, onContinue: () => void) => {
    if (draft.type !== 'WHITEBOARD_DRAW' && draft.type !== 'WHITEBOARD_OPEN' && draft.type !== 'WHITEBOARD_HIDE' && draft.type !== 'WHITEBOARD_REMOVE' && draft.type !== 'CONTINUE') return;
    const scene = sceneNow();
    if ((draft.type === 'WHITEBOARD_DRAW' || draft.type === 'WHITEBOARD_OPEN') && scene?.content?.type !== 'slide') {
      toast('Open a slide before using the whiteboard.');
      return;
    }
    if (draft.type === 'CONTINUE') onContinue();
    set((s) => {
      const existing = s.boardPinned || s.shapes.length ? s.shapes : stageAt(scene, 99).shapes;
      if (draft.type === 'CONTINUE') return { boardOpen: false, boardPinned: false, freshFrom: existing.length, shapes: existing, spotlight: null, laser: null };
      if (draft.type === 'WHITEBOARD_HIDE' || draft.type === 'WHITEBOARD_REMOVE') {
        const clear = draft.type === 'WHITEBOARD_REMOVE' ? draft.clear !== false : draft.clear === true;
        return { boardOpen: false, boardPinned: true, freshFrom: clear ? 0 : existing.length, shapes: clear ? [] : existing, spotlight: null, laser: null };
      }
      const kept = draft.clear ? [] : existing;
      const additions = draft.type === 'WHITEBOARD_DRAW' ? cleanShapes(draft.shapes).map((shape, order) => ({ key: newId('b'), shape, order: kept.length + order })) : [];
      return { boardOpen: true, boardPinned: true, freshFrom: kept.length, shapes: [...kept, ...additions], spotlight: null, laser: null };
    });
  };
  return {
    ...EMPTY,
    courseId: null, index: 0, step: 0, status: 'idle', caption: null, talking: null, debate: null, push: null, video: null,
    messages: [], asking: false, searching: false, finished: false, startedAt: 0,
    open: (c, index = 0) => {
      halt();
      const visible = displayScenes(c.scenes);
      set({ ...EMPTY, courseId: c.id, index: Math.max(0, Math.min(index, visible.length - 1)), step: 0, status: 'idle', caption: null, debate: null, messages: [], searching: false, finished: false, startedAt: Date.now() });
      getReady(comingUp(0));
    },
    leave: () => { halt(); getReady([]); set({ courseId: null, status: 'idle', searching: false }); },
    play: () => {
      const scene = sceneNow();
      if (!scene?.content) return;
      if (get().step >= scene.actions.length) set({ ...EMPTY, step: 0, debate: null });
      void loop();
    },
    pause: () => { halt(); set({ status: 'paused' }); },
    toggle: () => (get().status === 'playing' ? get().pause() : get().play()),
    goTo: (index, autoplay) => {
      const total = scenesNow().length;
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
    toggleBoard: () => {
      if (sceneNow()?.content?.type !== 'slide') return;
      set((s) => ({ boardOpen: !s.boardOpen, boardPinned: true, freshFrom: s.shapes.length, shapes: s.boardPinned || s.shapes.length ? s.shapes : stageAt(sceneNow(), 99).shapes }));
    },
    removeBoard: () => {
      if (sceneNow()?.content?.type !== 'slide') return;
      set({ boardOpen: false, boardPinned: true, freshFrom: 0, shapes: [], spotlight: null, laser: null });
    },
    ask: async (text) => {
      if (get().asking) return;
      const was = get().status;
      halt();
      if (was === 'playing') set({ status: 'paused' });
      const mine = run;
      const controller = new AbortController();
      chatAbort = controller;
      const history = get().messages.map(({ role, text: t }) => ({ role, text: t }));
      const scene = sceneNow();
      const boardOpen = get().boardOpen;
      const boardShapes = get().shapes.length;
      let sourceId: string | null = null;
      let continueAfterChat = false;
      const add = (role: string, t = '') => {
        if (mine !== run) return;
        // Reuse an empty bubble from the same speaker instead of stacking a second one.
        const last = get().messages.at(-1);
        if (role !== 'student' && last && last.role === role && !last.text) {
          if (!sourceId) sourceId = last.id;
          return;
        }
        const id = newId('c');
        set((s) => ({ messages: [...s.messages, { id, role, text: t, at: Date.now() }] }));
        if (role !== 'student' && !sourceId) sourceId = id;
      };
      add('student', text);
      set({ asking: true, searching: false });
      const before = get().messages.length;
      try {
        await chat(
          { text, mode: 'class', history, turn: history.length, ...contextOf(scene), slide: slideDescription(scene), boardOpen, boardShapes, material: course()?.topic === 'other' ? course()!.scenes.map((s) => `# ${s.title}\n${s.points.join('\n')}`).join('\n').slice(0, 20_000) : '' },
          {
            turn: (role) => { add(role); if (mine === run) set({ caption: { role, text: '' }, talking: role }); },
            text: (piece) => {
              if (mine !== run) return;
              // Each text event is one full line, so separate lines stay on separate lines.
              set((s) => ({ messages: s.messages.map((m, i) => (i === s.messages.length - 1 ? { ...m, text: m.text ? `${m.text}\n${piece}` : piece } : m)) }));
              set((s) => ({ caption: s.caption && { ...s.caption, text: s.caption.text ? `${s.caption.text}\n${piece}` : piece } }));
            },
            si: (si) => { if (mine === run) set((s) => ({ caption: s.caption && { ...s.caption, si } })); },
            action: (action) => { if (mine === run) applyBoardAction(action, () => { continueAfterChat = true; }); },
            searching: (searching) => {
              if (mine !== run) return;
              if (searching && !sourceId) add('teacher');
              set({ searching });
            },
            sources: (sources) => { if (mine === run && sourceId) set((s) => ({ messages: s.messages.map((m) => m.id === sourceId ? { ...m, sources } : m) })); },
            warning: (warning) => { if (mine === run) toast(warning); },
          },
          controller.signal,
        );
        // Read the new reply aloud, line by line, in each speaker's voice.
        if (mine === run && !controller.signal.aborted) {
          for (const reply of get().messages.slice(before).filter((m) => m.role !== 'student')) {
            for (const line of reply.text.split('\n').map((l) => l.trim()).filter(Boolean)) {
              if (mine !== run || controller.signal.aborted) break;
              await speak(spoken(line), roleOf(reply.role));
            }
          }
        }
      } catch (error) {
        if (!controller.signal.aborted) add('teacher', error instanceof Error ? error.message : 'I could not answer that. Please ask again.');
      } finally {
        if (chatAbort === controller) chatAbort = null;
        if (mine === run) {
          set({ asking: false, searching: false, talking: null });
          if ((was === 'playing' || continueAfterChat) && sceneNow()?.id === scene?.id) {
            set({ status: 'idle' });
            void get().play();
          }
        }
      }
    },
    finish: () => { halt(); set({ finished: true, status: 'ended' }); },
  };
});
