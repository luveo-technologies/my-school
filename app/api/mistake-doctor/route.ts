import { z } from 'zod';
import type { DoctorResult, Envelope } from '@/types';
import { message, readBody } from '@/lib/ai/guard';
import { student, teacherVoice, tierNotes } from '@/lib/ai/prompts';
import { askJson, overrideSchema, textModel } from '@/lib/ai/providers';
import { doctorAnswer, imageSchema, localeSchema, paceSchema, tierSchema, weakSchema } from '@/lib/ai/schemas';
import { topicOfQuestion } from '@/lib/content/topics';
import { diagnose } from '@/lib/math/diagnose';
import { findStatements, verifyAnswer } from '@/lib/math-verify';
import { builtInDoctor } from '@/lib/tutor/doctor';

const input = z.object({
  question: z.string().max(3000).default(''),
  working: z.array(z.string().max(500)).max(40).default([]),
  image: imageSchema.optional(),
  locale: localeSchema, pace: paceSchema, tier: tierSchema, weak: weakSchema, seed: z.number(),
  ai: overrideSchema, model: z.string().optional(),
});

export async function POST(request: Request) {
  const body = await readBody(request, input, 9);
  if ('error' in body) return body.error;
  const { question, working, image, locale, pace, tier, weak, seed, ai, model } = body.data;
  const config = textModel(ai, model);
  const local = image ? null : builtInDoctor({ question, working, tier, weak, seed });
  let warning = '';
  if (config) {
    try {
      const shape = '{"question","steps":[{"n","studentText","isCorrect","note"}],"firstErrorStep":number|null,"errorType":"concept|formula|calculation|careless|misread|method|other","explanation","explanationSi","fix","topic":"algebraic-fractions|linear-equations|simultaneous-equations|inequalities|formulae|graphs|statistics|word-problems|other","similarQuestion":{"text","answer","steps":[""]}}';
      const data = await askJson(config, doctorAnswer, {
        system: `${teacherVoice(locale, pace)}\n${tierNotes(tier, topicOfQuestion(question), weak)}`,
        images: image ? [image] : undefined,
        prompt: `${image ? 'Read the question and the working from the photo, line by line. Copy each line exactly as written, even when it is wrong.' : 'Here is a question and a student’s working.'}\n${student(`Question: ${question || '(in the photo)'}\nWorking:\n${working.join('\n') || '(in the photo)'}`)}\n\nIt can be from any school subject. Check each line. Find the FIRST wrong line only. "explanation" says why it is wrong in 4 sentences or fewer and must not give the final answer. "fix" gives the right working from that line on, one step per line. "similarQuestion" tests the same idea with a different case; its "answer" is short, and plain typed maths when it is maths. Reply as JSON: ${shape}`,
      });
      data.explanation = data.explanation.split(/(?<=[.?!])\s+/).slice(0, 4).join(' ');
      // When the question is plain algebra, the app's own check has the last word on which line is wrong first.
      const own = findStatements(data.question).length ? diagnose(data.question, data.steps.map((s) => s.studentText)) : null;
      if (own && own.firstErrorStep !== data.firstErrorStep) {
        data.firstErrorStep = own.firstErrorStep;
        data.steps = own.steps;
        Object.assign(data, { errorType: own.errorType, explanation: own.explanation, explanationSi: own.explanationSi, fix: own.fix });
      }
      const final = (data.fix || data.steps.at(-1)!.studentText).trim().split('\n').at(-1)!.replace(/\$/g, '').replace(/^=\s*/, '');
      return Response.json({ engine: 'model', data, verification: verifyAnswer(data.question, final) } satisfies Envelope<DoctorResult>);
    } catch (error) {
      warning = message(error);
    }
  }
  if (local) return Response.json({ ...local, warning });
  return Response.json({ error: warning || (image ? 'Reading a photo needs an AI key. Type the question and your lines instead, and the app can check them now.' : 'Without an AI key I can only check maths, like “Solve 2x + 3 = 11” with one step on each line. Add a key in Settings to check other subjects.') }, { status: 422 });
}
