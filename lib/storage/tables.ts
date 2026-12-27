/** What a second copy on the server holds. AI keys are kept in a separate private file and never returned to the browser. */
export const SYNCED = ['courses', 'folders', 'materials', 'mistakes', 'review', 'pocket', 'results', 'projects', 'threads', 'subjects', 'books', 'days', 'papers'] as const;
export type Synced = (typeof SYNCED)[number];
