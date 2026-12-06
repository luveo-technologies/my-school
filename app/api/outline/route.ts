import { z } from 'zod';
import { lineStream, message, readBody, wait } from '@/lib/ai/guard';
import { objectStream } from '@/lib/ai/json';
import { planRules, student, teacherVoice } from '@/lib/ai/prompts';
import { findArticle, type Article } from '@/lib/ai/wiki';
import { overrideSchema, streamText, textModel } from '@/lib/ai/providers';
import { localeSchema, outlineLine, paceSchema } from '@/lib/ai/schemas';
import type { OutlineItem } from '@/types';
import { guessTopic } from '@/lib/content/topics';
import { builtInOutline, cleanTitle, NO_ARTICLE } from '@/lib/tutor/outline';
import { arrange, cleanPoints, minutesIn } from '@/lib/tutor/plan';

const input = z.object({ prompt: z.string().min(2).max(6000), pace: paceSchema, locale: localeSchema, interactive: z.boolean(), material: z.string().max(60_000).default(''), sources: z.string().max(24_000).default(''), seed: z.number(), ai: overrideSchema, model: z.string().optional() });

export async function POST(request: Request) {
  const body = await readBody(request, input);
  if ('error' in body) return body.error;
  const { ai, model, ...ask } = body.data;
  const config = textModel(ai, model);
  return lineStream(async (send) => {
    let warning = '';
    if (config) {
      try {
        const title = cleanTitle(ask.prompt);
        send({ type: 'start', title, topic: guessTopic(ask.prompt), engine: 'model' });
        const minutes = minutesIn(ask.prompt);
        // A short wish gives a short lesson. A page takes one to two minutes in class.
        const pages = minutes ? Math.max(5, Math.min(14, Math.round(minutes / 3) + 3)) : ask.interactive ? 10 : 8;
        const prompt = `Plan a class for this request.\n${student(ask.prompt)}\n${ask.material ? `Uploaded material:\n${student(ask.material.slice(0, 14_000))}\n` : ''}${ask.sources ? `Web notes. Use the facts that fit this class and leave out the rest. Do not copy whole sentences:\n${student(ask.sources.slice(0, 9000))}\n` : ''}\nPlan ${pages === 5 ? '5 or 6' : `${pages - 1} to ${pages}`} pages.${minutes ? ` The student has about ${minutes} minutes, so choose what matters most and leave out steps of this order that do not fit. "What is", "how it works", the quiz, the project and the summary always stay.` : ''}\n${planRules(ask.interactive)}\nWrite one JSON object per line and nothing else: {"title":"…","type":"slide|quiz${ask.interactive ? '|simulation|game' : ''}|project","points":["…","…"]}`;
        const items: OutlineItem[] = [];
        for (let attempt = 0; attempt < 2 && items.filter((i) => i.type === 'slide').length < 3; attempt++) {
          const read = objectStream();
          for await (const piece of streamText(config, { system: teacherVoice(ask.locale, ask.pace), prompt: attempt ? `${prompt}\nYour last plan had too few pages. Write the whole plan.` : prompt, signal: request.signal })) {
            for (const value of read(piece)) {
              const parsed = outlineLine.safeParse(value);
              if (!parsed.success || items.some((i) => i.title === parsed.data.title)) continue;
              const item: OutlineItem = { ...parsed.data, points: cleanPoints(parsed.data.points, parsed.data.type), id: `p${ask.seed}-${items.length}` };
              items.push(item);
              send({ type: 'item', item });
            }
          }
        }
        if (items.length) {
          send({ type: 'all', items: arrange(items, { topic: title, id: (k) => `p${ask.seed}-${k}`, fill: true }) });
          return send({ type: 'done' });
        }
        warning = 'The AI did not send a plan, so the app made one.';
      } catch (error) {
        warning = message(error);
      }
    }
    // Without a model, a topic outside the built-in maths is taught from an article.
    let article: Article | null = null;
    if (guessTopic(ask.prompt) === 'other' && !ask.material.trim()) {
      try {
        article = await findArticle(cleanTitle(ask.prompt));
        if (!article && !ask.sources) warning ||= NO_ARTICLE;
      } catch {
        if (!ask.sources) warning ||= 'The encyclopedia could not be reached, so this lesson only helps you study the topic yourself. Add your notes or try again.';
      }
    }
    const plan = builtInOutline({ ...ask, web: ask.sources, article: article ?? undefined });
    send({ type: 'start', title: plan.title, topic: plan.topic, engine: 'built-in', warning, ...(article ? { sources: [{ title: `${article.title} (Wikipedia)`, url: article.url }], notes: article.text } : {}) });
    for (const item of plan.items) {
      await wait(180);
      send({ type: 'item', item });
    }
    send({ type: 'done' });
  });
}
