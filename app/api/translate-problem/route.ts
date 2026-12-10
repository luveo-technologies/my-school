import { z } from 'zod';
import type { Envelope, TranslationResult } from '@/types';
import { message, readBody } from '@/lib/ai/guard';
import { student, teacherVoice } from '@/lib/ai/prompts';
import { askJson, overrideSchema, textModel } from '@/lib/ai/providers';
import { localeSchema, paceSchema, translationAnswer } from '@/lib/ai/schemas';
import { substituteBack, verifyAnswer } from '@/lib/math-verify';
import { builtInTranslate, tilesFor } from '@/lib/tutor/translate';

const input = z.object({ text: z.string().min(8).max(3000), locale: localeSchema, pace: paceSchema, ai: overrideSchema, model: z.string().optional() });

export async function POST(request: Request) {
  const body = await readBody(request, input);
  if ('error' in body) return body.error;
  const { text, locale, pace, ai, model } = body.data;
  const local = builtInTranslate(text);
  const config = textModel(ai, model);
  // Stories the app can already turn into checked equations do not need the model.
  if (config && local.verification.status !== 'verified') {
    try {
      const { answer, ...data } = await askJson(config, translationAnswer, {
        system: teacherVoice(locale, pace),
        prompt: `Turn this word problem into maths.\n${student(text)}\n\n"chips" splits the text into pieces marked given, asked or context; give "maths" for each given piece. Use one letter per unknown. "equations" are plain typed maths such as "3p + 2b = 340". "steps" goes from choosing letters to the answer. "answer" is plain, such as "p = 40, b = 110". Reply as JSON: {"chips":[{"text","role","maths"}],"variables":[{"symbol","meaning"}],"equations":[""],"steps":[""],"answer"}`,
      });
      const back = substituteBack(data.equations.join(';'), answer);
      const verification = back.length && back.every((b) => b.equal) ? { status: 'verified' as const, computed: answer, detail: 'The answer was put back into the equations and both sides matched. Check that the equations match the story.' } : verifyAnswer(data.equations.join(' and '), answer);
      return Response.json({ engine: 'model', data: { ...data, tiles: tilesFor(data.equations) }, verification } satisfies Envelope<TranslationResult>);
    } catch (error) {
      return Response.json({ ...local, warning: message(error) });
    }
  }
  return Response.json(local);
}
