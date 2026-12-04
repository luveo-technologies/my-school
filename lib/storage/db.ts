import Dexie, { type EntityTable } from 'dexie';
import type { Book, Course, Day, Folder, GenerationRun, Material, Mistake, Paper, PocketFormula, Project, ResearchEvent, ReviewItem, Subject, TopicId, StudyThread } from '@/types';

export interface QuizResult {
  id: string;
  courseId: string;
  sceneId: string;
  score: number;
  total: number;
  seconds: number;
  wrongTopics: string[];
  at: number;
}
export interface TutorOutput {
  id: string;
  at: number;
  studentCode: string;
  tier: string;
  engine: string;
  topic: string;
  tool: string;
  /** Empty unless the student chose to share what they type. */
  question: string;
  output: string;
}
/** A row that the server does not have yet. The id is "table/id". */
interface Unsent {
  id: string;
  at: number;
  deleted: boolean;
}
interface SyncState {
  id: 'sync';
  store: string;
  rev: number;
  /** The time of the version both sides have, for each row. */
  known: Record<string, number>;
}
interface Key {
  id: string;
  key: CryptoKey;
}

/** The same question always gets the same id, so getting it wrong twice does not list it twice. */
export function reviewId(topic: TopicId, question: string): string {
  let h = 5381;
  for (const c of question.toLowerCase().replace(/\s+/g, ' ').trim()) h = ((h * 33) ^ c.codePointAt(0)!) >>> 0;
  return `r-${topic}-${h.toString(36)}`;
}
class SchoolDatabase extends Dexie {
  courses!: EntityTable<Course, 'id'>;
  folders!: EntityTable<Folder, 'id'>;
  materials!: EntityTable<Material, 'id'>;
  runs!: EntityTable<GenerationRun, 'id'>;
  mistakes!: EntityTable<Mistake, 'id'>;
  pocket!: EntityTable<PocketFormula, 'id'>;
  results!: EntityTable<QuizResult, 'id'>;
  projects!: EntityTable<Project, 'id'>;
  threads!: EntityTable<StudyThread, 'id'>;
  events!: EntityTable<ResearchEvent, 'id'>;
  outputs!: EntityTable<TutorOutput, 'id'>;
  subjects!: EntityTable<Subject, 'id'>;
  books!: EntityTable<Book, 'id'>;
  days!: EntityTable<Day, 'id'>;
  papers!: EntityTable<Paper, 'id'>;
  keys!: EntityTable<Key, 'id'>;
  review!: EntityTable<ReviewItem, 'id'>;
  changes!: EntityTable<Unsent, 'id'>;
  meta!: EntityTable<SyncState, 'id'>;
  constructor() {
    super('my-school');
    this.version(1).stores({
      courses: 'id, updatedAt, folderId',
      folders: 'id, createdAt',
      materials: 'id, createdAt',
      runs: 'id, createdAt',
      mistakes: 'id, at, topic, studentCode',
      pocket: 'id, savedAt, topic',
      results: 'id, courseId, at',
      projects: 'id, updatedAt',
      threads: 'id, updatedAt',
      events: 'id, at, studentCode',
      outputs: 'id, at, studentCode',
      keys: 'id',
    });
    this.version(2).stores({ review: 'id, due, topic, studentCode', changes: 'id', meta: 'id' }).upgrade(async (tx) => {
      // Maths mistakes saved by the first version can be practised too.
      const old = ((await tx.table('mistakes').toArray()) as Mistake[]).filter((m) => m.topic !== 'other' && m.source !== 'practice');
      const rows = old.map((m): ReviewItem => ({ id: reviewId(m.topic, m.question), topic: m.topic, question: m.question, wrong: 1, right: 0, at: m.at, due: m.at, studentCode: m.studentCode }));
      await tx.table('review').bulkPut(rows);
    });
    this.version(3).stores({ subjects: 'id, createdAt', books: 'id, subjectId', days: 'id', papers: 'id, updatedAt' });
  }
}
export const db = new SchoolDatabase();
export const newId = (prefix = '') => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
