# My School

An AI classroom for any school subject, with a tutor that finds the first wrong step in maths working. Made for Grade 9 students. It speaks English with Sinhala help, works on a small phone, and needs no AI key. The maths part also works without internet.

## Run it

You need Node 20.9 or newer (22.18 or newer to run the tests) and pnpm 10.

```bash
pnpm install
pnpm dev          # http://localhost:3000
```

For real use, build it first. The offline copy and "Install app" only work in the built version, on `https` or `localhost`.

```bash
pnpm build
pnpm start
```

`pnpm check` runs the type check and the maths tests.

## With and without an AI key

**Without a key** every screen works, on any subject:

- Maths lessons are built in (algebraic fractions, linear and simultaneous equations, inequalities, formulae, graphs, statistics, word problems), and the app finds the first wrong step in typed working. This also works offline.
- For other subjects the app makes the slides, key words, matching game and quiz from the student's own notes, or from a Wikipedia article. The topic is sent to Wikipedia, and the last slide names the article, the licence and the picture's maker.
- Web search needs no key. Turn on "Web search" under the question on the home page or in the Study chat. The browser asks [Tavily](https://docs.tavily.com/documentation/keyless) first and [Firecrawl](https://www.firecrawl.dev/blog/firecrawl-keyless-launch) when Tavily has had enough. Both are free and limit how often one internet address may ask (Tavily stopped after about 10 searches in 10 minutes in a test, and Firecrawl has a limit for each day), so a class on one connection shares the limit. A free Tavily key in Settings or in `TAVILY_API_KEY` gives more. The words of the search are sent to these services, so it is off until a student turns it on. The websites stand under the answer and in the notes of the lesson.
- It has 21 ready drawings and makes a map of each lesson, but it cannot draw other things, read photos, or check working in subjects other than maths.

**With a key** the lessons are written for the student instead of cut from an article, and you also get checking in every subject, open questions in chat, photo reading, pictures, cloud voices and voice typing. There are two ways:

- For everyone who uses the site: copy `.env.example` to `.env.local`, fill in a key and restart. Set `MY_SCHOOL_CONTACT` there too if many students share the site, so Wikipedia knows who is asking.
- For one browser: Settings, AI models. The key is encrypted in that browser and is sent to your own server only when it is used. Each provider keeps its own key, so changing the provider never sends a key to another company.

| Provider | Used for | Key |
| --- | --- | --- |
| Google Gemini | Everything | `GEMINI_API_KEY` |
| OpenAI, or any service with the same format | Everything | `OPENAI_API_KEY`, `OPENAI_BASE_URL` |
| [Inferway](https://inferway.ai) | Text only | `INFERWAY_API_KEY`, used for text before the other two |

When a key is saved, Settings asks the provider which models it can use and shows them in a list (`app/api/models/route.ts`, `lib/ai/model-list.ts`). This costs nothing and also checks the key. A name can still be typed by hand. The site's own key uses the model in `MY_SCHOOL_MODEL`.

Every AI answer to a maths question is worked out again by the app. The badge says *Verified*, *Check this* (both values shown) or *Not checked*.

## Things to do in a lesson

With **Interactive** on, a lesson also has pages where the student does something:

| Page | Without an AI key | With an AI key |
|---|---|---|
| Simulation | One for each maths topic and 13 for other subjects (photosynthesis, circuits, volcanoes, markets, elections and more) | The AI writes one for the lesson |
| Game | Catch the word, race to the finish and match the words, filled from the lesson | The AI writes one, or makes the one the student asks for |
| Code | A small JavaScript task with checks, three hints and one good answer | The same, about any subject |
| Project | In every lesson: flash cards, a timeline or a quiz with the words, dates and facts of the lesson, or a page that uses the maths | The AI plans one: questions, steps, starter code, checks and hints |

The Projects page starts empty. **Create new project** builds one from a lesson, or from an idea the student types. Without a key, an own idea starts from one of five pages with gaps (`KITS` in `lib/content/projects.ts`).

**Add** in the classroom puts another page into an open lesson. With an AI key, **Change it** makes a new version of a page.

Every page the AI writes runs first in a hidden, sealed frame (`lib/project/try.ts`). If it stops with an error, does not fit a phone, or its checks do not agree with its own answer, the AI gets the fault and one chance to repair it. If that fails too, a ready-made page is used or the student can try again.

## Daily quests and papers

**Today.** The student picks subjects, an exam (school test, O/L, A/L or another) and a grade. Each subject gives one short level a day: six tasks, about five minutes. A chapter has three levels (words and facts, look closer, boss level), then the next one begins. A PDF of the school book gives the chapters; the text is read in the browser and kept with the student's work. PDFs that hold only pictures of pages can't be read. Sinhala books in the old fonts are turned into Unicode (`lib/books/sinhala.ts`). When two or more old mistakes are waiting, a "For you" level comes first.

**Papers.** From a subject, a lesson (also the button on the last page of a lesson) or the student's weak points: MCQ, essay or both, short, half or full, up to five at once. `lib/papers/format.ts` holds the form of the O/L and A/L papers, taken from the marking schemes and booklets of the Department of Examinations. Forms change, so check them against the newest ones. The grades use the common limits (75, 65, 50, 35) and are only a guide; real A/L grades also depend on Z-scores.

| | Without an AI key | With an AI key |
| --- | --- | --- |
| Levels and questions | Maths questions with new numbers (`lib/math/generators.ts`, and `lib/math/sums.ts` for 18 kinds of chapters in English and Sinhala). For other subjects, gaps and facts from the text, so they are easier than the real exam | Written for the chapter, the exam and the weak points |
| Marking | MCQ and right maths answers by the app; the student ticks a mark scheme for the rest | The AI marks written answers and photos, and the student can change a tick |

A question with less than half of its marks goes to the practice list, and the weak points come from there and from old papers.

## Pictures made with code

The AI draws lesson pictures as SVG code: shapes and labels, sharp at any size. Every second slide gets one. The app removes scripts and outside links, measures the picture in a hidden frame, and sends it back once when a label is cut off, too small or on top of another label (`lib/content/svg.ts`, `lib/project/try.ts`). In the editor, **Picture** has "Draw with code" and "Change the picture". Without a key the ready drawings in `lib/content/drawings.ts` are used.

## The free voice

Settings, "Voice from", **Free voice** uses the open model [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M). It needs no key and has no limit. It has 28 American and British voices and reads English only; Sinhala, Tamil and Arabic lines use the voice of the device.

There are two places where it can run:

| | On the server | In the browser |
| --- | --- | --- |
| Needs | `pnpm voice` once (107 MB in `server-voice/files`), then a restart. About 500 MB of memory while it speaks | One download of about 100 MB on each device, from Hugging Face and jsDelivr |
| Student waits | No download. A sentence starts after one or two seconds | For the download, then a few seconds for each second of speech on a slow device |
| Without internet | No | Yes |
| Used | When the files are there | When the server does not have it or cannot be reached |

`pnpm voice` is not run by itself, and the files are not in Git, so a new copy of the project starts with the browser voice. Hosts that run each request alone, such as Vercel, cannot run the server voice. The model is a separate process (`server-voice/speak.mjs`) that ends after five quiet minutes, and it gets none of your keys.

The app makes the next lines while one plays and keeps the newest 300 on the device. A private window cannot keep the download. `next.config.ts` sends `Document-Isolation-Policy`, which lets Chrome and Edge use more than one processor core for the browser voice.

## Where things are

| Folder | What it holds |
| --- | --- |
| `app/` | Pages, API routes, the offline file list |
| `components/ui/` | shadcn/ui parts |
| `components/` | One folder for each screen; `classroom/editor/` is the slide editor |
| `lib/voice/`, `public/voice-worker.js` | The free voice in the browser |
| `server-voice/`, `lib/server/voice.ts` | The free voice on the server |
| `lib/math/`, `lib/math-verify.ts` | Question makers, mistake finder, answer checking |
| `lib/content/` | Glossary, formulas, maths topics, simulations, projects |
| `lib/tutor/` | The built-in tutor used when there is no key; `general.ts` makes lessons on any subject from a text |
| `lib/books/`, `lib/quests/`, `lib/papers/` | Reading school books, daily levels, model papers and their marks |
| `lib/ai/` | Model providers, prompts, answer checks, access code |
| `lib/export/` | Offline HTML, PowerPoint, ZIP, Markdown, `.myschool.json`, import |
| `lib/i18n/` | Sinhala, Tamil and Arabic menus |
| `stores/` | App state (Zustand), saved in the browser with Dexie |
| `tests/` | Maths and tutor tests |

Models are named in one place, `lib/config.ts`.

## Student data

This copy is set up for one student. Everything they make is in the browser, and a second copy goes to the place named by `MY_SCHOOL_DATA`:

| `MY_SCHOOL_DATA` | Where the second copy is |
| --- | --- |
| `./data` (set in `.env`) | A folder of JSON files on the computer that runs My School |
| `database` | The PostgreSQL database in `DATABASE_URL`. Use this on hosts without a disk, such as Vercel |
| empty | Nowhere. The work is only in the browser |

The second copy has lessons, folders, files, mistakes, the practice list, saved formulas, results, projects, chats, subjects, books and papers. AI keys, settings and the research log stay in the browser. The app works offline and sends the changes later. When two browsers changed the same thing, the newest one is kept.

Everyone who can open the site shares this one copy, so set `ACCESS_CODE` or empty `MY_SCHOOL_DATA` before you give the address to other people. Settings, "Your work", also saves everything as one file.

Practice shows only what the student got wrong: quiz questions, games and work checked in Fix My Work. Maths comes back with new numbers. A question leaves the list after a right answer on two different days.

Research Mode is off until someone turns it on and agrees; it uses codes `S01` to `S99`, never names, and keeps what students type only if they say yes. "Delete my data" in Settings removes everything for one code.

## Credit

My School is built from scratch with original mistake-diagnosis, bilingual scaffolding, math verification, and evaluation features.

Free voice: Kokoro-82M by hexgrad and kokoro-js (Apache 2.0), with phonemizer (eSpeak NG) and ONNX Runtime. MP3 files are made with LAME through wasm-media-encoders.
