export type Locale = 'mixed' | 'en' | 'si' | 'ta' | 'ar';
export type Pace = 'guided' | 'standard' | 'challenge';

export type TopicId =
  | 'algebraic-fractions'
  | 'linear-equations'
  | 'simultaneous-equations'
  | 'inequalities'
  | 'formulae'
  | 'graphs'
  | 'statistics'
  | 'word-problems'
  | 'other';

export type ErrorType =
  | 'concept'
  | 'formula'
  | 'calculation'
  | 'careless'
  | 'misread'
  | 'method'
  | 'other';

export type VerifyStatus = 'verified' | 'check' | 'unchecked';
export interface Verification {
  status: VerifyStatus;
  /** What the solution claims. */
  claimed?: string;
  /** What the app calculated on its own. */
  computed?: string;
  detail: string;
}

/* ---------- Class roles ---------- */
export interface Role {
  id: string;
  kind: 'teacher' | 'assistant' | 'classmate';
  name: string;
  trait: string;
  avatar: string;
  pitch: number;
  /** The device voice this person uses. */
  voiceURI?: string;
  /** The Kokoro voice this person uses. */
  kokoro?: string;
}

/* ---------- Slides ---------- */
export type Tone = 'ink' | 'muted' | 'primary' | 'amber' | 'emerald' | 'red' | 'sky' | 'violet' | 'coral';
interface ElementBase {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
export type SlideElement =
  | (ElementBase & {
      type: 'text';
      text: string;
      size: number;
      weight?: 400 | 500 | 600 | 700;
      align?: 'left' | 'center' | 'right';
      tone?: Tone;
    })
  | (ElementBase & {
      type: 'formula';
      tex: string;
      size: number;
      tone?: Tone;
      label?: string;
      formulaId?: string;
    })
  | (ElementBase & { type: 'shape'; shape: ShapeName; tone: Tone; filled: boolean })
  /** Goes from `start` to the opposite corner of its box. `bend` makes a curve: 0 is straight, 1 a wide bow. */
  | (ElementBase & { type: 'line'; tone: Tone; arrow: boolean; start?: 'tl' | 'tr' | 'bl' | 'br'; bend?: number; dash?: boolean; both?: boolean })
  | (ElementBase & { type: 'icon'; name: string; tone: Tone; plate?: 'none' | 'soft' | 'solid' })
  /** A box with a heading, a few words, and an icon, a number or a large figure. */
  | (ElementBase & { type: 'card'; title?: string; text?: string; icon?: string; big?: string; badge?: string; tone: Tone; look: CardLook; row?: boolean })
  | (ElementBase & { type: 'image'; src: string; alt: string; source?: { title: string; url: string } })
  | (ElementBase & { type: 'table'; rows: string[][] })
  | (ElementBase & {
      type: 'chart';
      chart: 'bar' | 'line';
      data: { name: string; value: number }[];
      xLabel?: string;
      yLabel?: string;
    })
  | (ElementBase & { type: 'video' | 'audio'; src: string; title: string })
  | (ElementBase & { type: 'code'; lang: 'js' | 'html' | 'css'; code: string })
  | (ElementBase & { type: 'diagram'; source: string });
export type ElementType = SlideElement['type'];
export type ShapeName = 'rect' | 'ellipse' | 'pill' | 'ring' | 'triangle' | 'diamond' | 'hexagon' | 'star' | 'blob';
export type CardLook = 'soft' | 'solid' | 'line' | 'plain';
/** What the slide is painted on. The first four follow the light or dark theme, the others always look the same. */
export type Ground = 'paper' | 'violet' | 'grid' | 'dots' | 'cover' | 'night' | 'ocean' | 'forest' | 'plum' | 'dusk' | 'sand' | 'sky' | 'mint' | 'rose';

export interface SlideContent {
  type: 'slide';
  background: Ground;
  elements: SlideElement[];
}

/* ---------- Quiz ---------- */
export interface QuizQuestion {
  id: string;
  kind: 'single' | 'multiple' | 'short';
  topic: TopicId;
  prompt: string;
  options?: { id: string; text: string; why?: string }[];
  /** Option ids for choice questions. */
  correct?: string[];
  /** Expected short answer, in typed maths. */
  answer?: string;
  answerMode?: AnswerMode;
  statement?: string;
  explanation: string;
  explanationSi?: string;
  hints: [string, string, string, string];
  points: number;
}
export interface QuizContent {
  type: 'quiz';
  questions: QuizQuestion[];
}

/* ---------- Interactive ---------- */
export type InteractiveKind = 'balance' | 'line-graph' | 'mean-dots' | 'number-line' | 'fraction-steps' | 'solid-3d' | 'order-steps' | 'match-game' | 'word-match' | 'word-catch' | 'race' | 'lab' | 'custom';
/** Pages a student does something with. */
export type Make = 'slide' | 'quiz' | 'simulation' | 'game' | 'code' | 'project';
export interface InteractiveContent {
  type: 'interactive';
  kind: InteractiveKind;
  /** A page for `custom`, the name of the simulation for `lab`, and a JSON list for the word games and the race. */
  html?: string;
  challenge: string;
  tip: string;
  style?: 'simulation' | 'game';
}

/* ---------- Code page ---------- */
export interface CodeTask {
  goal: string;
  /** HTML that the code can write to. */
  page: string;
  starter: string;
  solution: string;
  checks: ProjectCheck[];
  hints: [string, string, string];
}
export interface CodeContent extends CodeTask {
  type: 'code';
  /** What the student has written so far. */
  draft?: string;
  done?: boolean;
}

/* ---------- Project page ---------- */
export interface PblContent {
  type: 'pbl';
  templateId: string;
  brief: string;
  /** Set when the project was made for this lesson. */
  project?: ProjectPlan;
}

export type SceneContent = SlideContent | QuizContent | InteractiveContent | CodeContent | PblContent;
export type SceneType = SceneContent['type'];

/* ---------- Actions ---------- */
export type BoardShape =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; tone: Tone; filled?: boolean }
  | { kind: 'circle'; x: number; y: number; r: number; tone: Tone; filled?: boolean }
  /** `bend` pushes the middle of the arrow to its left side, in units of the board. */
  | { kind: 'arrow'; x1: number; y1: number; x2: number; y2: number; tone: Tone; bend?: number; dash?: boolean }
  | { kind: 'path'; d: string; tone: Tone }
  /** A mark the teacher makes by hand: a tick, a cross, a ring around something, a line under it, a star. */
  | { kind: 'mark'; mark: 'tick' | 'cross' | 'ring' | 'under' | 'star'; x: number; y: number; w: number; h: number; tone: Tone }
  /** With `w` the words wrap inside that width. */
  | { kind: 'text'; x: number; y: number; text: string; size: number; tone: Tone; w?: number; align?: 'center' }
  | { kind: 'formula'; x: number; y: number; tex: string; size: number; tone: Tone };

export interface Turn {
  role: string;
  text: string;
  si?: string;
}
export type Action =
  | { id: string; type: 'SPEAK'; role: string; text: string; si?: string }
  /** `how` is the way the teacher shows it. Without it the app picks one that suits the element. */
  | { id: string; type: 'SPOTLIGHT'; elementId: string; how?: SpotStyle }
  | { id: string; type: 'LASER_POINT'; elementId: string }
  | { id: string; type: 'PLAY_VIDEO'; elementId: string }
  | { id: string; type: 'DISCUSSION' | 'ROUNDTABLE_DEBATE'; topic: string; turns: Turn[] }
  | { id: string; type: 'WHITEBOARD_DRAW'; clear: boolean; shapes: BoardShape[] }
  /** Open the existing board, optionally clearing it first. */
  | { id: string; type: 'WHITEBOARD_OPEN'; clear?: boolean }
  /** Close the board without losing its drawing; clear also empties it. */
  | { id: string; type: 'WHITEBOARD_HIDE'; clear?: boolean }
  /** Remove the board and, by default, its drawing. */
  | { id: string; type: 'WHITEBOARD_REMOVE'; clear?: boolean }
  /** Leave the board and continue with the next classroom action. */
  | { id: string; type: 'CONTINUE' }
  /** A short think pause, usually after a classmate asks a selected question. */
  | { id: string; type: 'PAUSE'; ms: number; reason?: 'question' | 'thought' }
  | { id: string; type: 'INTERACTIVE_UPDATE'; state: Record<string, number | string | boolean> };
export type SpotStyle = 'lift' | 'marker' | 'circle' | 'underline' | 'arrow';
export type ActionType = Action['type'];
/** An action sent by the AI before the client adds its local id. */
export type ActionDraft = Action extends infer A ? A extends Action ? Omit<A, 'id'> : never : never;

/* ---------- Courses ---------- */
export interface OutlineItem {
  id: string;
  title: string;
  type: SceneType;
  points: string[];
  want?: 'simulation' | 'game';
  /** For a project: how long it should be and what kind of work. */
  quest?: { length?: QuestLength; style?: QuestStyle };
}
export interface Scene {
  id: string;
  title: string;
  points: string[];
  status: 'pending' | 'ready' | 'failed';
  topic: TopicId;
  content?: SceneContent;
  actions: Action[];
  /** How to make this page, when it was added after the lesson was planned. */
  plan?: OutlineItem;
}
/** Colour of a lesson's cover. */
export type CoverTone = 'iris' | 'coral' | 'sky' | 'sun' | 'mint';
export interface Course {
  id: string;
  title: string;
  prompt: string;
  topic: TopicId;
  locale: Locale;
  pace: Pace;
  roles: Role[];
  scenes: Scene[];
  folderId: string | null;
  /** Given when the lesson is first saved. */
  cover?: CoverTone;
  source: 'generated' | 'imported';
  /** Which engine wrote it, so nobody mistakes a built-in lesson for AI output. */
  engine: 'built-in' | 'model';
  /** Websites the lesson was made from. */
  sources?: { title: string; url: string }[];
  createdAt: number;
  updatedAt: number;
}
export interface Folder {
  id: string;
  name: string;
  createdAt: number;
}
export interface Material {
  id: string;
  name: string;
  mime: string;
  size: number;
  text: string;
  dataUrl?: string;
  createdAt: number;
}
export interface GenerationRun {
  id: string;
  prompt: string;
  locale: Locale;
  pace: Pace;
  interactive: boolean;
  roles: Role[];
  materialIds: string[];
  outline: OutlineItem[];
  step: 'search' | 'roles' | 'outline' | 'pages' | 'done' | 'failed';
  /** What the student asked for in the small chat next to the plan. */
  chat?: { role: 'student' | 'teacher'; text: string; sources?: { title: string; url: string }[] }[];
  sources: { title: string; url: string }[];
  /** What the web pages said, for the lesson writer. */
  notes?: string;
  /** What the web search found. The plan can be made again without a new search. */
  web?: { sources: { title: string; url: string }[]; notes: string; asked?: string };
  /** Search can finish while the first outline is already arriving. */
  searching?: boolean;
  courseId: string | null;
  error?: string;
  createdAt: number;
}

/* ---------- Problems ---------- */
export type AnswerMode = 'value' | 'expression' | 'pair' | 'inequality' | 'text';
export interface Chip {
  text: string;
  role: 'given' | 'asked' | 'context';
  /** Typed maths for this chip, used by the Equation Builder. */
  maths?: string;
}
export interface SolutionStep {
  text: string;
  tex?: string;
}
export interface Problem {
  id: string;
  topic: TopicId;
  text: string;
  mode: AnswerMode;
  /** Typed equation(s) or expression the answer is checked against. */
  statement: string;
  answer: string;
  answerTex: string;
  steps: SolutionStep[];
  hints: [string, string, string, string];
  chips: Chip[];
  variables: { symbol: string; meaning: string }[];
  equations: string[];
  methods: { text: string; correct: boolean; why: string }[];
  explanationSi: string;
  /** Wrong answers that come from common mistakes. */
  traps: { text: string; why: string }[];
}

/* ---------- Fix My Maths ---------- */
export interface DoctorStep {
  n: number;
  studentText: string;
  isCorrect: boolean;
  note: string;
}
export interface DoctorResult {
  question: string;
  steps: DoctorStep[];
  firstErrorStep: number | null;
  errorType: ErrorType;
  explanation: string;
  explanationSi?: string;
  fix: string;
  similarQuestion: { text: string; answer: string; steps: string[] };
  topic: TopicId;
}
export interface StartKitResult {
  restatePrompt: string;
  chips: Chip[];
  topic: string;
  methods: { text: string; correct: boolean; why: string }[];
  firstStepHint: string;
  /** Nudge, idea, first step, full solution. */
  hints: string[];
}
export interface TranslationResult {
  chips: Chip[];
  variables: { symbol: string; meaning: string }[];
  equations: string[];
  /** Pieces the student builds the equation from. */
  tiles: string[];
  steps: string[];
  note?: string;
}
/** Every tutor reply says who produced it, so screens and exports can show it. */
export interface Envelope<T> {
  data: T;
  engine: 'built-in' | 'model';
  verification: Verification;
}

/* ---------- Learning records ---------- */
export interface Mistake {
  id: string;
  at: number;
  studentCode: string | null;
  topic: TopicId;
  errorType: ErrorType;
  question: string;
  source: 'doctor' | 'game' | 'quiz' | 'practice' | 'daily' | 'paper';
}
/** Something this student got wrong. It is asked again until it is right on two different days. */
export interface ReviewItem {
  id: string;
  topic: TopicId;
  question: string;
  /** The quiz question itself, so it can be asked again. Maths topics get a new question instead. */
  item?: QuizQuestion;
  lessonId?: string;
  lesson?: string;
  wrong: number;
  right: number;
  at: number;
  due: number;
  learnedAt?: number;
  studentCode: string | null;
}
export interface PocketFormula {
  id: string;
  name: string;
  tex: string;
  why: string;
  whySi?: string;
  when: string;
  example: { question: string; working: string[] };
  topic: TopicId;
  savedAt: number;
}

/* ---------- Research ---------- */
export type TutorTier = 'T0' | 'T1' | 'T2';
export interface ResearchEvent {
  id: string;
  at: number;
  studentCode: string;
  tool: string;
  action: string;
  tier: TutorTier | '';
  topic: TopicId | '';
  hintLevel: number | '';
  retries: number | '';
  seconds: number | '';
  errorType: ErrorType | '';
  verification: VerifyStatus | '';
  answerCheck: 'done' | 'skipped' | '';
  locale: Locale;
  pace: Pace;
  /** Only filled when the student chose to share what they type. */
  note: string;
}

/* ---------- Projects ---------- */
export type PblStage = 'discover' | 'plan' | 'build' | 'check' | 'reflect';
export interface ProjectCheck {
  id: string;
  label: string;
  /** JavaScript expression run inside the preview; true means passed. */
  test: string;
}
/** One thing to do inside a level. */
export type QuestTask = { id: string; prompt: string; /** Shown after the answer. */ why?: string } & (
  | { kind: 'choose'; options: { text: string; right: boolean; why?: string }[] }
  | { kind: 'match'; pairs: { a: string; b: string }[] }
  | { kind: 'order'; items: string[] }
  | { kind: 'sort'; bins: [string, string]; items: { text: string; bin: 0 | 1 }[] }
  /** The gap in `prompt` is written as ___. */
  | { kind: 'fill'; answer: string; words: string[] }
  /** Something to do away from the screen. Every step is ticked. */
  | { kind: 'do'; steps: string[] }
  | { kind: 'write'; looksFor: string[]; words: number }
  /** A whole quiz question, also with a typed answer. `review` is its id in the list of mistakes. */
  | { kind: 'ask'; q: QuizQuestion; review?: string }
  /** A photo, a file or a text that shows the work. It is checked against `looksFor`. */
  | { kind: 'upload'; looksFor: string[]; accept: 'photo' | 'file' }
);
export type QuestIcon = 'learn' | 'words' | 'play' | 'think' | 'plan' | 'do' | 'write' | 'upload' | 'show' | 'boss';
export interface QuestLevel { id: string; title: string; goal: string; icon: QuestIcon; tasks: QuestTask[] }
export type QuestLength = 'quick' | 'medium' | 'long';
export type QuestStyle = 'challenge' | 'experiment' | 'model' | 'survey' | 'story' | 'design' | 'teach';
/** A project without code: a path of levels, one after the other. */
export interface Quest { length: QuestLength; style: QuestStyle; levels: QuestLevel[] }
export interface QuestProof { text?: string; files?: { name: string; mime: string; data: string }[]; by: 'ai' | 'student'; ok: boolean; good: string[]; fix: string[]; say?: string; at: number }
export interface QuestProgress { levels: Record<string, { stars: 1 | 2 | 3; xp: number; at: number }>; xp: number; ticks: Record<string, boolean[]>; writing: Record<string, string>; proofs: Record<string, QuestProof> }

/** Everything needed to start a project. Older ones have code files and checks, new ones have a quest. */
export interface ProjectPlan {
  quest?: Quest;
  id: string;
  title: string;
  brief: string;
  topic: TopicId;
  minutes: number;
  questions: string[];
  plan: string[];
  checks: ProjectCheck[];
  /** For each check: a nudge, a clearer hint, and almost the line itself. */
  hints: Record<string, [string, string, string]>;
  files: { name: string; content: string }[];
}
export interface Project {
  id: string;
  templateId: string;
  /** The plan itself, when it was made for one lesson or one idea and is not in the app's own list. */
  made?: ProjectPlan;
  /** The lesson it was made from, and the page of it, when it was started in class. */
  lesson?: { id: string; title: string; page?: string };
  title: string;
  brief: string;
  stage: PblStage;
  files: { name: string; content: string }[];
  discover: string[];
  plan: { id: string; text: string; done: boolean }[];
  checks: ProjectCheck[];
  passed: string[];
  reflection: { proud: string; hard: string; next: string };
  /** Set for projects with levels. */
  quest?: QuestProgress;
  chat: ChatMessage[];
  createdAt: number;
  updatedAt: number;
  finishedAt: number | null;
}

/* ---------- Chat ---------- */
export interface ChatMessage {
  id: string;
  role: string;
  text: string;
  at: number;
  /** Websites used for this answer, when web search was requested. */
  sources?: { title: string; url: string }[];
}
export interface StudyThread {
  id: string;
  title: string;
  messages: StudyMessage[];
  /** The lessons and files this chat is about. Chats from older versions have none. */
  about?: { id: string; name: string }[];
  createdAt: number;
  updatedAt: number;
}
export interface StudyMessage extends ChatMessage {
  /** A quiz the tutor made. It is saved as a lesson. */
  quiz?: { id: string; title: string; count: number };
  /** Websites the answer comes from. */
  sources?: { title: string; url: string }[];
}

/* ---------- Daily quests, books and papers ---------- */
/** How hard, and in which form: a test at school, a national exam, or another exam that the student names. */
export type Standard = 'term' | 'ol' | 'al' | 'other';
/** A subject the student wants a level in every day. */
export interface Subject {
  id: string;
  /** Its key in the list of subjects, which gives its picture and the form of its papers. */
  kind: string;
  name: string;
  standard: Standard;
  grade: number;
  /** The name of the exam when `standard` is "other". */
  exam?: string;
  /** What is being learned now: typed by the student, or one of the student's lessons. */
  topics: { title: string; lessonId?: string }[];
  /** The part of the book or list that the daily levels are about, and how many of its three levels are done. */
  at: number;
  step: number;
  createdAt: number;
  updatedAt: number;
}
export type TextbookLanguage = 'en' | 'si' | 'ta';
export interface TextbookChoice { id: string; name: string; grade: number; language: TextbookLanguage; subject: string }
export interface BookSource { title: string; url: string; grade: number; language: TextbookLanguage; subject: string }
export interface BookChapter { title: string; page: number; text: string }
export interface Book {
  id: string;
  subjectId: string;
  name: string;
  size: number;
  pages: number;
  script: 'en' | 'si' | 'ta' | 'ar' | 'none';
  chapters: BookChapter[];
  /** Present only for a book obtained from the official publisher. */
  source?: BookSource;
  createdAt: number;
}
export interface DailyLevel {
  id: string;
  /** "weak" is the level with questions the student got wrong before. */
  subjectId: string;
  about: string;
  step: number;
  level?: QuestLevel;
  engine?: 'built-in' | 'model';
  stars?: 1 | 2 | 3;
  xp?: number;
  doneAt?: number;
}
/** One day of levels. The id is the date, such as 2026-12-24. */
export interface Day { id: string; levels: DailyLevel[]; createdAt: number; updatedAt: number }

export type PaperFormat = 'mcq' | 'essay' | 'both';
export type PaperSize = 'short' | 'half' | 'full';
/** What a question asks the student to do: remember, explain, use, or think further. */
export type PaperSkill = 'know' | 'understand' | 'apply' | 'think';
export interface PaperPoint { text: string; marks: number }
export interface AnswerPart {
  id: string;
  /** "(a)", or empty when the question has one part. */
  label: string;
  ask: string;
  marks: number;
  answer: string;
  /** What gives marks. The marks add up to `marks`. */
  points: PaperPoint[];
  /** The app can check this answer itself. */
  check?: { mode: AnswerMode; statement: string; answer: string };
}
export type PaperQuestion = { id: string; topic: string; skill: PaperSkill; /** The maths topic, when the app has it. */ maths?: TopicId; /** Written because of something the student got wrong. */ weak?: boolean; prompt: string } & (
  | { kind: 'mcq'; options: string[]; right: number; why: string }
  | { kind: 'written'; parts: AnswerPart[] }
);
export interface PaperPart {
  id: string;
  paper: 1 | 2;
  name: string;
  kind: 'mcq' | 'short' | 'structured' | 'essay';
  /** Questions in this part, how many of them must be answered, and the marks for each. */
  count: number;
  answer: number;
  marks: number;
  options: 4 | 5;
  /** One mark here counts this much in the result. In A/L papers the marks of Paper II are divided. */
  weight: number;
  questions: PaperQuestion[];
}
/** A question the student has seen marked. `ticks` are the points of the mark scheme, part after part. */
export interface PaperMark { got: number; by: 'app' | 'ai' | 'student'; ticks?: boolean[]; good?: string[]; fix?: string[] }
export interface PaperSitting {
  startedAt: number;
  endedAt?: number;
  clock: boolean;
  /** Seconds used so far. */
  used: number;
  picks: Record<string, number>;
  texts: Record<string, string>;
  photos: Record<string, { mime: string; data: string }[]>;
  marks: Record<string, PaperMark>;
}
/** Where the questions come from. */
export interface PaperSource { type: 'subject' | 'lesson' | 'weak'; id?: string; /** Chapters or topics by their place in the list. Empty means all of them. */ units?: number[]; /** Weak points by key. */ keys?: string[] }
export interface PaperWish {
  from: PaperSource;
  /** More questions about what the student got wrong before. */
  focus: boolean;
  subject: string;
  kind: string;
  standard: Standard;
  grade: number;
  exam?: string;
  /** Optional school-term metadata; blank means the student did not supply it. */
  term?: string;
  year?: number;
  format: PaperFormat;
  size: PaperSize;
  language: 'en' | 'si' | 'ta';
}
/** An external official or student-supplied paper, kept separate from attempt history. */
export interface ExistingPaper {
  id: string;
  title: string;
  url: string;
  publisher: string;
  source: 'official-catalog' | 'student-supplied';
  grade?: number;
  subject?: string;
  standard?: Standard;
  language?: TextbookLanguage;
  term?: string;
  year?: number;
}
export interface Paper {
  id: string;
  wish: PaperWish;
  /** "Model paper 2" */
  n: number;
  title: string;
  parts: PaperPart[];
  /** Minutes for Paper I and Paper II. */
  minutes: [number, number];
  status: 'making' | 'ready' | 'failed';
  /** Said on the paper when something is different from what was asked. */
  note?: string;
  /** Existing official/past papers related to this generated practice paper. */
  existingPapers?: ExistingPaper[];
  engine: 'built-in' | 'model';
  sitting?: PaperSitting;
  past: { at: number; percent: number }[];
  createdAt: number;
  updatedAt: number;
}
