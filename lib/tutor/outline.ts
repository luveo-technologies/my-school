/** Course outlines and pages without an AI model. */
import type { Make, OutlineItem, Pace, Scene, TopicId } from '@/types';
import { TOPIC_NAMES } from '@/lib/config';
import { articleFrom, linesFrom } from '@/lib/ai/web';
import { minutesIn, whatTitle } from './plan';
import { buildPlanned, planLesson, textPage, type PlanItem } from '@/lib/content/build';
import { guessTopic } from '@/lib/content/topics';
import { builtInMake, makeOf, PAGE_OF } from '@/lib/content/make';
import { generalOutline, generalScene } from './general';

export interface OutlineInput {
  prompt: string;
  pace: Pace;
  interactive: boolean;
  material: string;
  /** An article found for this topic, when the student gave no notes. */
  article?: { text: string; credit: string; picture?: { src: string; alt: string } };
  /** What a web search found, as text. */
  web?: string;
  seed: number;
}
export const cleanTitle = (prompt: string) => {
  const t = prompt.replace(/\s+/g, ' ')
    .replace(/^(?:(?:hi|hello|hey|please|pls|can you|could you|i want to|i need to|i'd like to|help me|teach me|tell me|learn|understand|explain|about|make (?:me )?an? (?:course|lesson|class) (?:on|about)|(?:an? )?(?:short |quick )?(?:lesson|class|course) (?:on|about))[\s,:-]+)+/i, '')
    .replace(/[\s,]*\b(?:in|within|for) (?:about |only |just )?(?:\d+|ten|five|fifteen|twenty|thirty|an?|one) ?-?(?:min(?:ute)?s?|mins|hours?)\b/i, '')
    .replace(/[\s,]*\b(?:step by step|in (?:simple|easy) (?:words|english)|please|pls)\b/gi, '')
    .replace(/[.?!,\s]+$/, '').replace(/ (?:to|for) (?:an? |my )?(?:grade|year|class) \d+(?: \w+)?$/i, '').trim();
  const short = t.length > 64 ? `${t.slice(0, 61).replace(/\s\S*$/, '')}…` : t;
  return short ? short[0].toUpperCase() + short.slice(1) : 'New class';
};
/** A short name for an idea: "A page that works out how much the trip costs" is "How much the trip costs". */
export function projectTitle(idea: string): string {
  const short = idea.trim().replace(/^(?:please |i (?:want|would like) to |i'd like to |can you |let's )*(?:(?:make|build|create|write|design|do) (?:me )?)?/i, '').replace(/^(?:an? |my |the )?(?:small |simple |web ?|little )*(?:page|site|website|app|program|project) (?:that |which |to |about |for |on )(?:(?:works? out|calculates?|shows?|tells?|says?|explains?|finds?) (?:me |you |people |us )?)?/i, '');
  return cleanTitle(short.length > 5 ? short : idea);
}
/** Every lesson gets a project. An interactive one also gets a simulation and a game, when it has enough to make them from. */
function withDoing(items: PlanItem[], input: { title: string; /** The start of the article, which helps to find a fitting simulation. */ hint?: string; topic: TopicId; material: string; interactive: boolean; seed: number }): PlanItem[] {
  const page = (want: Make): PlanItem[] => {
    if (items.some((i) => makeOf(i) === want) || (!input.interactive && want !== 'project')) return [];
    const made = builtInMake(want, { ...input, title: want === 'simulation' && input.hint ? `${input.title} ${input.hint}` : input.title, id: 'try' });
    return made ? [{ id: `page-${input.seed}-${want}`, title: made.title, points: made.points, ...PAGE_OF[want], ready: { content: made.content, actions: made.actions } }] : [];
  };
  const quiz = items.findIndex((i) => i.type === 'quiz');
  const at = quiz < 0 ? items.length - 1 : quiz;
  const early = Math.min(3, at);
  return [...items.slice(0, early), ...page('simulation'), ...items.slice(early, at), ...page('game'), ...items.slice(at, at + 1), ...page('project'), ...items.slice(at + 1)];
}
/** Said when nothing was found and the student did not search the web. */
export const NO_ARTICLE = 'I found no article about that. Turn on “Web search”, try a shorter topic, or add your own notes.';
export function builtInOutline(input: OutlineInput): { title: string; topic: TopicId; items: PlanItem[] } {
  const topic = guessTopic(input.prompt);
  const title = cleanTitle(input.prompt);
  if (topic !== 'other') return { title, topic, items: withDoing(planLesson(topic, input.pace, input.interactive), { ...input, title, topic, material: '' }) };
  const page = (id: string, t: string, points: string[]): PlanItem => ({ id: `page-${input.seed}-${id}`, title: t, type: 'slide', points });
  const pages = input.web ? articleFrom(input.web) : null;
  const text = input.material.trim() || input.article?.text || pages?.text || '';
  const web = input.web && text !== pages?.text ? linesFrom(input.web, title, 4).filter((l) => !input.article || !l.host.endsWith('wikipedia.org')).slice(0, 3) : [];
  const items = text ? generalOutline({ title, text, pace: input.pace, interactive: input.interactive, seed: input.seed, minutes: minutesIn(input.prompt), ...(input.material.trim() ? {} : { credit: input.article?.credit ?? pages?.credit, picture: input.article?.picture }), web: web.map((l) => `${l.host}: ${l.text}`) }) : null;
  if (items) return { title, topic, items: withDoing(items, { ...input, title, hint: input.article?.text.slice(0, 160), topic, material: text }) };
  return {
    title,
    topic,
    items: withDoing([
      page('know', whatTitle(title), ['Write down what you think it is, in one sentence.', 'Write three things you already know about it.', 'Write one question you want answered.']),
      page('words', 'Find the key words', ['Look up the words in your textbook index.', 'Write each meaning in your own words.']),
      page('teach', 'Teach it back', ['Explain it to a friend in two minutes.', 'Where you get stuck is what you need to study next.']),
    ], { ...input, title, topic, material: '' }),
  };
}
export function builtInScene(item: OutlineItem, input: { topic: TopicId; pace: Pace; seed: number; material: string; courseTitle?: string; used?: string[]; earlier?: string[]; fresh?: boolean }): Scene {
  const planned = item as PlanItem;
  if (planned.make) return buildPlanned(planned, input.pace, input.seed);
  if (planned.ready) return { id: item.id, title: item.title, points: item.points, topic: input.topic, status: 'ready', ...planned.ready };
  const want = makeOf(item);
  if (want && !planned.extra?.words) {
    // A project carries the name of the lesson. The others look for their subject in everything the page says.
    const ask = { ...input, id: item.id, quest: item.quest, title: want === 'project' ? input.courseTitle || item.title : `${input.courseTitle ?? ''} ${item.title} ${item.points.join(' ')}` };
    const made = builtInMake(want, ask);
    if (made) return { ...made, title: item.title || made.title };
    return textPage({ ...item, type: 'slide', points: [want === 'simulation' ? 'There is no ready-made simulation for this topic yet.' : 'This lesson has too little text to make this page from.', 'With an AI key in Settings, the AI makes one for you.'] }, input.topic);
  }
  if (input.fresh && (item.type === 'slide' || item.type === 'quiz')) {
    const made = builtInMake(item.type, { ...input, id: item.id, title: input.courseTitle ?? '', wish: item.points.join(' ') });
    if (made) return made;
  }
  if (input.topic !== 'other' && item.type === 'quiz') return buildPlanned({ ...item, make: { page: 'quiz', topic: input.topic } }, input.pace, input.seed);
  return input.topic === 'other' ? generalScene(item, input) : textPage(item, input.topic, undefined, { page: input.earlier?.length });
}
export const topicLabel = (t: TopicId) => TOPIC_NAMES[t].en;
