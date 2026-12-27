/** Course outlines and pages without an AI model. */
import type { Make, OutlineItem, Pace, Scene, TopicId } from '@/types';
import { TOPIC_NAMES } from '@/lib/config';
import { articleFrom, linesFrom } from '@/lib/ai/web';
import { minutesIn } from './plan';
import { buildPlanned, planLesson, textPage, type PlanItem } from '@/lib/content/build';
import { guessTopic } from '@/lib/content/topics';
import { builtInMake, makeOf, PAGE_OF } from '@/lib/content/make';
import { generalOutline, generalScene } from './general';
import { stripLessonDuration, tidyLessonPrompt } from './cleanup';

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
  const t = stripLessonDuration(tidyLessonPrompt(prompt)).replace(/\s+/g, ' ')
    .replace(/^(?:(?:hi|hello|hey|please|pls|can you|could you|i want to|i need to|i'd like to|help me|teach me|tell me|learn|understand|explain|about|make (?:me )?an? (?:course|lesson|class) (?:on|about)|(?:an? )?(?:short |quick )?(?:lesson|class|course) (?:on|about))[\s,:-]+)+/i, '')
    .replace(/[\s,]*\b(?:step by step|in (?:simple|easy) (?:words|english)|please|pls)\b/gi, '')
    .replace(/\s+([?!.,;:])/g, '$1').replace(/[.?!,\s]+$/, '').replace(/ (?:to|for) (?:an? |my )?(?:grade|year|class) \d+(?: \w+)?$/i, '').trim();
  const short = t.length > 64 ? `${t.slice(0, 61).replace(/\s\S*$/, '')}…` : t;
  return short ? short[0].toUpperCase() + short.slice(1) : 'New class';
};
/** A short name for an idea: "A page that works out how much the trip costs" is "How much the trip costs". */
export function projectTitle(idea: string): string {
  const short = idea.trim().replace(/^(?:please |i (?:want|would like) to |i'd like to |can you |let's )*(?:(?:make|build|create|write|design|do) (?:me )?)?/i, '').replace(/^(?:an? |my |the )?(?:small |simple |web ?|little )*(?:page|site|website|app|program|project) (?:that |which |to |about |for |on )(?:(?:works? out|calculates?|shows?|tells?|says?|explains?|finds?) (?:me |you |people |us )?)?/i, '');
  return cleanTitle(short.length > 5 ? short : idea);
}
/** Add only the activities the student asked for. A fallback is not a fixed template. */
function withDoing(items: PlanItem[], input: { prompt: string; title: string; /** The start of the article, which helps to find a fitting simulation. */ hint?: string; topic: TopicId; material: string; interactive: boolean; seed: number }): PlanItem[] {
  const wants = (pattern: RegExp) => pattern.test(input.prompt);
  const quiz = wants(/\b(?:quiz|quizzes|test|check|questions?)\b/i);
  const game = wants(/\b(?:game|games|race|catch)\b/i);
  const simulation = wants(/\b(?:simulation|simulations|simulator|model|interactive)\b/i);
  const project = wants(/\b(?:project|projects|build something|hands[- ]on)\b/i);
  const summary = wants(/\b(?:summary|recap|remember|takeaways?)\b/i);
  const kept = items.filter((item) => {
    if (item.make?.page === 'play') return (input.interactive || simulation) && !game;
    if (item.type === 'quiz') return quiz;
    if (item.type === 'pbl') return project;
    if (item.make?.page === 'recap' || /^(?:what to remember|summary|recap)\b/i.test(item.title)) return summary;
    // The text fallback used to insert this game automatically. It is now only
    // present when the student actually asked for a game.
    if (/^match the words\b/i.test(item.title) || (item.type === 'interactive' && item.want === 'game' && !!(item as PlanItem).extra?.words)) return game;
    return true;
  });
  const has = (want: Make) => kept.some((item) => want === 'quiz' ? item.type === 'quiz' : want === 'project' ? item.type === 'pbl' : makeOf(item) === want);
  const page = (want: Make, requested: boolean): PlanItem[] => {
    if (has(want) || !requested) return [];
    const made = builtInMake(want, { ...input, title: want === 'simulation' && input.hint ? `${input.title} ${input.hint}` : input.title, id: 'try' });
    return made ? [{ id: `page-${input.seed}-${want}`, title: made.title, points: made.points, ...PAGE_OF[want], ready: { content: made.content, actions: made.actions } }] : [];
  };
  const extras = [...page('simulation', simulation), ...page('game', game), ...page('quiz', quiz), ...page('project', project)];
  if (!extras.length) return kept;
  const at = kept.findIndex((item) => item.make?.page === 'recap' || /^(?:what to remember|summary|recap)\b/i.test(item.title));
  return at < 0 ? [...kept, ...extras] : [...kept.slice(0, at), ...extras, ...kept.slice(at)];
}
/** Said when there are no notes and the student has not requested a search. */
export const NO_ARTICLE = 'Add your own notes, or ask the AI to use its web-search tool for the missing information.';
export function builtInOutline(input: OutlineInput): { title: string; topic: TopicId; items: PlanItem[] } {
  const topic = guessTopic(input.prompt);
  const title = cleanTitle(input.prompt);
  if (topic !== 'other') return { title, topic, items: withDoing(planLesson(topic, input.pace, input.interactive), { ...input, title, topic, material: '' }) };
  const pages = input.web ? articleFrom(input.web, input.prompt) : null;
  const text = input.material.trim() || input.article?.text || pages?.text || '';
  const web = input.web && text !== pages?.text ? linesFrom(input.web, title, 4).filter((l) => !input.article || !l.host.endsWith('wikipedia.org')).slice(0, 3) : [];
  const items = text ? generalOutline({ title, text, pace: input.pace, interactive: input.interactive, seed: input.seed, minutes: minutesIn(input.prompt), ...(input.material.trim() ? {} : { credit: input.article?.credit ?? pages?.credit, picture: input.article?.picture }), web: web.map((l) => `${l.host}: ${l.text}`) }) : null;
  if (items) return { title, topic, items: withDoing(items, { ...input, title, hint: input.article?.text.slice(0, 160), topic, material: text }) };
  // Do not invent a first lesson from a topic alone. In particular, do not fill
  // the opening with "what I know" prompts or other placeholder exercises.
  return { title, topic, items: [] };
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
