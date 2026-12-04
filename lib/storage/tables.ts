/** What a second copy on the server holds. Keys and the research log never leave the browser. */
export const SYNCED = ['courses', 'folders', 'materials', 'mistakes', 'review', 'pocket', 'results', 'projects', 'threads', 'subjects', 'books', 'days', 'papers'] as const;
export type Synced = (typeof SYNCED)[number];
