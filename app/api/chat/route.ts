import { z } from 'zod';
import { lineStream, message, readBody, wait } from '@/lib/ai/guard';
import { student, teacherVoice, tierNotes } from '@/lib/ai/prompts';
import { quickFact } from '@/lib/ai/wiki';
import { overrideSchema, streamText, textModel } from '@/lib/ai/providers';
import { localeSchema, paceSchema, tierSchema, topicSchema, weakSchema } from '@/lib/ai/schemas';
import { factReply, localReply, wantsFact } from '@/lib/tutor/helpers';

const input = z.object({
  text: z.string().min(1).max(4000),
  mode: z.enum(['class', 'study', 'mentor']),
  topic: topicSchema, title: z.string().max(200).default(''), points: z.array(z.string().max(1500)).max(20).default([]),
  history: z.array(z.object({ role: z.string().max(40), text: z.string().max(4000) })).max(16).default([]),
  roles: z.array(z.object({ id: z.string(), name: z.string(), trait: z.string() })).max(8).default([]),
  material: z.string().max(30_000).default(''),
  web: z.string().max(12_000).default(''), asked: z.string().max(400).default(''),
  turn: z.number().default(0), locale: localeSchema, pace: paceSchema, tier: tierSchema, weak: weakSchema, ai: overrideSchema, model: z.string().optional(),
});

const JOB = {
  class: 'You run a small class. Answer the student’s question. Only the teacher explains. After the answer, one classmate may ask one short follow-up question that shows a new side of the idea, and nothing else. Never give the final answer to a problem they are still working on: give the next step and ask them to try it.',
  study: 'You help the student study with their own lessons and files. Answer from the files when the answer is there, and say so when it is not. Reply as the teacher. Be practical and short.',
  mentor: 'You are a project mentor. Help the student find the next small step themselves. If their project has code, show at most 5 lines of it. If it has levels and no code, never talk about code: help with the task, and never give the answer to a question of a level. Reply as the teacher.',
} as const;
const WEB = 'The student asked for a web search. Take facts that are not in the files from the web pages, and write the website in brackets after a fact, for example (britannica.com). A page can be wrong, old or about something else: leave that out. If the pages do not answer the question, say that first.';

export async function POST(request: Request) {
  const body = await readBody(request, input);
  if ('error' in body) return body.error;
  const { ai, model, ...ask } = body.data;
  const config = textModel(ai, model);
  return lineStream(async (send) => {
    let warning = '';
    if (config) {
      let role = '';
      try {
        const people = ask.roles.map((r) => `${r.id} (${r.name}: ${r.trait})`).join('; ') || 'teacher';
        const prompt = `Page: ${ask.title}\nMain points: ${ask.points.join('; ')}\n${ask.material ? `Files:\n${student(ask.material)}\n` : ''}${ask.web ? `Web pages found for this question on ${new Date().toISOString().slice(0, 10)}:\n${student(ask.web)}\n` : ''}${ask.history.length ? `Earlier:\n${ask.history.map((h) => `${h.role}: ${h.text}`).join('\n')}\n` : ''}The student says:\n${student(ask.text)}\n\nPeople in the room: ${people}.\nWrite each line as [[role]] text, for example [[teacher]] Let us look at it. Use at most 3 lines and 70 words in total.`;
        let buffer = '';
        for await (const piece of streamText(config, { system: `${teacherVoice(ask.locale, ask.pace)}\n${JOB[ask.mode]}${ask.web ? ` ${WEB}` : ''}\n${tierNotes(ask.tier, ask.topic, ask.weak)}`, prompt, signal: request.signal })) {
          buffer += piece;
          for (let m = buffer.match(/\[\[([a-z-]+)\]\]\s*/i); m; m = buffer.match(/\[\[([a-z-]+)\]\]\s*/i)) {
            const before = buffer.slice(0, m.index).trimEnd();
            if (before && role) send({ type: 'text', text: before });
            role = m[1].toLowerCase();
            send({ type: 'turn', role });
            buffer = buffer.slice(m.index! + m[0].length);
          }
          // Keep a possible half tag until the rest of it arrives.
          const hold = buffer.lastIndexOf('[[');
          const ready = hold >= 0 && buffer.length - hold < 40 ? buffer.slice(0, hold) : buffer.endsWith('[') ? buffer.slice(0, -1) : buffer;
          if (ready) {
            if (!role) send({ type: 'turn', role: (role = 'teacher') });
            send({ type: 'text', text: ready });
            buffer = buffer.slice(ready.length);
          }
        }
        if (buffer.trim() && role) send({ type: 'text', text: buffer });
        if (role) return send({ type: 'done', engine: 'model' });
        warning = 'The AI sent an empty answer.';
      } catch (error) {
        warning = message(error);
        if (role) return send({ type: 'done', engine: 'model', warning });
      }
    }
    const fact = wantsFact(ask) ? await quickFact(ask.text).catch(() => null) : null;
    for (const turn of fact ? factReply(fact) : localReply(ask)) {
      send({ type: 'turn', role: turn.role });
      const text = ask.locale === 'si' && turn.si ? turn.si : turn.text;
      // Send a formula whole, so it never shows half-drawn.
      for (const word of text.match(/\$[^$]+\$\S*\s*|\S+\s*/g) ?? []) {
        send({ type: 'text', text: word });
        await wait(22);
      }
      if (turn.si && ask.locale !== 'si') send({ type: 'si', text: turn.si });
    }
    send({ type: 'done', engine: 'built-in', warning });
  });
}
