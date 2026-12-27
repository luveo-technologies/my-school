/** Small, shared cleanups for a student's lesson request. */
const CORRECTIONS: Record<string, string> = {
  photosyntheis: 'photosynthesis',
  photosynthsis: 'photosynthesis',
  photosynthisis: 'photosynthesis',
  inclduign: 'including',
  includin: 'including',
  includng: 'including',
  simualtions: 'simulations',
  simualtion: 'simulation',
};

/** Correct only known lesson-word mistakes; never rewrite a student's whole prompt. */
export function correctLessonWords(text: string): string {
  return text.replace(/[\p{L}]+/gu, (word) => {
    const fixed = CORRECTIONS[word.toLowerCase()];
    if (!fixed) return word;
    if (word === word.toUpperCase()) return fixed.toUpperCase();
    if (word[0] === word[0].toUpperCase()) return fixed[0].toUpperCase() + fixed.slice(1);
    return fixed;
  });
}

const EXTRA = String.raw`(?:quiz(?:zes)?|games?|simulations?|projects?|pictures?|examples?|exercises?|activities?|worksheets?|pages?|summaries|summary|recaps?|recap|takeaways?|stuff|things)`;
const EXTRA_ITEM = String.raw`(?:(?:an?|some|lots of|more|one|two|three|four|five)\s+)?${EXTRA}`;
const EXTRA_CLAUSE = new RegExp(String.raw`\b(?:with|and|including|plus)\s+${EXTRA_ITEM}(?:\s*(?:,|and|plus)\s*${EXTRA_ITEM})*(?:\s+and\s+(?:stuff|things))?\b`, 'gi');
const NUMBER = String.raw`(?:\d+(?:[.,]\d+)?|an?|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty|fifty|sixty|half an?)`;
const UNIT = String.raw`(?:min(?:ute)?s?|mins?|m|hrs?|h|hours?)`;
/** A duration is metadata in a lesson request, not part of the subject title. */
export const LESSON_DURATION = new RegExp(String.raw`\b(?:(?:in|within|for|only|just|about|around|approximately)\s+)*(?:about\s+|only\s+|just\s+|around\s+)?${NUMBER}\s*-?\s*${UNIT}\b\.?`, 'gi');

/** Remove a duration without leaving a dangling "in", "for", or punctuation. */
export function stripLessonDuration(text: string): string {
  return text.replace(LESSON_DURATION, ' ').replace(/\s+([?!.,;:])/g, '$1').replace(/\s{2,}/g, ' ').trim();
}

/** Remove durations and requests for extra pages, while keeping the subject itself. */
export function tidyLessonPrompt(text: string): string {
  const question = /^(?:(?:please|pls|can you|could you|help me)\s+)*(?:what|why|how|when|where|who|which|does|do|is|are)\b/i.test(text.trim());
  let q = correctLessonWords(text).replace(/\s+/g, ' ').trim();
  q = stripLessonDuration(q).replace(EXTRA_CLAUSE, ' ');
  q = q.replace(/\b(?:and|plus)\s+(?:stuff|things|etc\.?)\b/gi, ' ');
  q = q.replace(/\b(?:for beginners|step by step|in (?:simple|easy) (?:words|english)|please|pls|quickly)\b/gi, ' ');
  q = q.replace(/\s+([?!.,;:])/g, '$1').replace(/[\s,;:]+$/, '').replace(/\s+/g, ' ').trim();
  // A question mark left beside a removed duration is not a complete question.
  // Keep it for a real question, but do not leave "Photosynthesis?" behind when
  // the duration and optional activities were the only reason for the punctuation.
  if (!question) q = q.replace(/[?]+$/, '').trim();
  return q;
}

const LEADING = /^(?:(?:hi|hello|hey|please|pls|can you|could you|i want to|i need to|i'd like to|help me|teach me|tell me|learn|understand|explain|describe|make(?: me)?|give me|(?:an? )?(?:short |quick )?(?:lesson|class|course|quiz) (?:on|about)|about|what (?:is|are|was|were)|who (?:is|was|were)|why (?:is|are|do|does|did|was|were)|how (?:do|does|did|is|are|was|were|to)|how|the|a|an)\b[\s,:-]+)+/i;
/** The subject words left after the polite request around them has been removed. */
export function lessonSearchText(text: string): string {
  let q = tidyLessonPrompt(text);
  for (let last = ''; last !== q; ) {
    last = q;
    q = q.replace(LEADING, '').replace(/^[\s,:-]+/, '').trim();
  }
  return q.replace(/[?!.,“”"]/g, ' ').replace(/\s+/g, ' ').trim();
}
