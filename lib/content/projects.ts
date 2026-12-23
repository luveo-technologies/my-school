import type { Project, ProjectPlan, QuestProgress } from '@/types';
import { db, newId } from '@/lib/storage/db';

export const STYLE = `body { font-family: system-ui, sans-serif; margin: 24px; color: #141a3c; }
label { display: block; margin: 12px 0 4px; }
input { font-size: 18px; padding: 8px 12px; border: 1px solid #c3cce8; border-radius: 8px; }
button { font-size: 16px; padding: 10px 18px; border: 0; border-radius: 8px; background: #15803d; color: white; margin-top: 12px; }
#answer { font-size: 24px; margin-top: 18px; font-weight: 600; }
`;
/** Tests run inside the sealed preview. Each one is a JavaScript expression that must be true. */
const press = (values: Record<string, string | number>) => `${Object.entries(values).map(([k, v]) => `document.getElementById('${k}').value = '${v}';`).join(' ')} document.getElementById('go').click();`;
const answered = (values: Record<string, string | number>, want: string) => `(() => { ${press(values)} return (document.getElementById('answer').textContent.match(/-?\\d+(\\.\\d+)?/g) || []).map(Number).includes(${want}); })()`;

/** The projects a lesson can start from. They are filled with the words, dates and questions of the lesson. */
const TEMPLATES: ProjectPlan[] = [
  {
    id: 'flash-cards', topic: 'other', minutes: 40, title: 'Flash cards',
    brief: 'Build a page that shows a word, and shows its meaning when you press a button. Use words from any subject you study.',
    questions: ['Which subject has words you keep forgetting?', 'Why is it better to say the meaning first, before you look?', 'What should happen after the last card?'],
    plan: ['Show the meaning that belongs to the word on the page', 'Go back to the first card after the last one', 'Add your own words until you have five cards or more', 'Test yourself, then test a friend'],
    checks: [
      { id: 'meaning', label: 'Each word shows its own meaning', test: 'cards.every((card, n) => meaningOf(n) === card.meaning)' },
      { id: 'round', label: 'The first card comes after the last one', test: 'nextAfter(cards.length - 1) === 0 && nextAfter(0) === 1' },
      { id: 'own', label: 'There are five cards or more', test: 'cards.length >= 5 && cards.every((card) => card.word && card.meaning)' },
    ],
    hints: {
      meaning: ['Press “Next card”, then “Show the meaning”. Whose meaning do you see?', 'The function gets the number n, but it does not use it.', 'Cards are counted from 0, so card n is `cards[n]`. Return its meaning.'],
      round: ['What number comes after the last card now? Is there a card with that number?', 'Use an if: when n is the last card, give back 0.', 'The last card has the number `cards.length - 1`. Compare n with that before you add 1.'],
      own: ['How many cards are in the list now?', 'Copy one whole line of the list, with its brackets and its comma, and change the words.', 'A new line looks like this: `{ word: "...", meaning: "..." },`'],
    },
    files: [
      { name: 'index.html', content: `<h1>Flash cards</h1>\n<p id="word"></p>\n<button id="go">Show the meaning</button>\n<button id="next">Next card</button>\n<p id="answer"></p>\n` },
      { name: 'style.css', content: `${STYLE}#word { font-size: 32px; font-weight: 700; margin: 24px 0 8px; }\n` },
      { name: 'script.js', content: `// Change these to words from your own subject\nconst cards = [\n  { word: 'Photosynthesis', meaning: 'How green plants make food from light' },\n  { word: 'Democracy', meaning: 'Rule by the people' },\n  { word: 'Magma', meaning: 'Melted rock under the ground' },\n];\nlet now = 0;\n\n// Give back the meaning of card number n. The first card is number 0.\nfunction meaningOf(n) {\n  return cards[0].meaning; // Change this line\n}\n\n// Which card comes after card number n?\nfunction nextAfter(n) {\n  return n + 1; // What happens after the last card?\n}\n\nfunction show() {\n  document.getElementById('word').textContent = cards[now].word;\n  document.getElementById('answer').textContent = '';\n}\ndocument.getElementById('go').onclick = () => {\n  document.getElementById('answer').textContent = meaningOf(now);\n};\ndocument.getElementById('next').onclick = () => {\n  now = nextAfter(now);\n  show();\n};\nshow();\n` },
    ],
  },
  {
    id: 'timeline', topic: 'other', minutes: 40, title: 'Timeline',
    brief: 'Build a page that puts events in order and shows how many years passed between them. It starts with four events from Sri Lanka.',
    questions: ['Which of the four events do you think came first?', 'What do you learn from a timeline that a list of dates does not show?', 'Which other subject could use a timeline?'],
    plan: ['Put the events in order, from the oldest to the newest', 'Work out the years between two events', 'Add two events of your own', 'Check your dates in a book'],
    checks: [
      { id: 'order', label: 'The oldest event comes first', test: `(() => { const list = inOrder([{ year: 1948, name: 'b' }, { year: 1505, name: 'a' }, { year: 1815, name: 'c' }]); return list.map((e) => e.year).join() === '1505,1815,1948'; })()` },
      { id: 'between', label: 'From 1505 to 1948 is 443 years', test: 'yearsBetween(1505, 1948) === 443' },
      { id: 'own', label: 'There are six events or more', test: 'events.length >= 6 && events.every((e) => Number.isInteger(e.year) && e.name)' },
    ],
    hints: {
      order: ['Look at the page. In which order are the events now?', 'Lists in JavaScript have a method called sort. It needs a rule for comparing two events, a and b.', 'The rule is a.year minus b.year. Put it in `[...list].sort((a, b) => ...)`.'],
      between: ['How do you find it on paper?', 'Take the earlier year away from the later year.', 'Return `later - earlier`.'],
      own: ['How many events are in the list now?', 'Copy one whole line of the list and change the year and the name.', 'The year is a number, so it has no quotes: `{ year: 1972, name: "..." },`'],
    },
    files: [
      { name: 'index.html', content: `<h1>Timeline</h1>\n<ol id="list"></ol>\n<button id="go">Draw the timeline</button>\n<p id="answer"></p>\n` },
      { name: 'style.css', content: `${STYLE}#list { list-style: none; margin: 16px 0; padding: 0 0 0 16px; border-left: 4px solid #15803d; }\n#list li { margin: 12px 0; }\n` },
      { name: 'script.js', content: `const events = [\n  { year: 1948, name: 'Ceylon becomes independent' },\n  { year: 1505, name: 'Portuguese ships arrive' },\n  { year: 1972, name: 'Sri Lanka becomes a republic' },\n  { year: 1815, name: 'The Kingdom of Kandy comes under British rule' },\n];\n\n// Give back the events with the oldest one first\nfunction inOrder(list) {\n  return [...list]; // Sort the list here\n}\n\nfunction yearsBetween(earlier, later) {\n  return 0; // Change this line\n}\n\nfunction draw() {\n  const sorted = inOrder(events);\n  document.getElementById('list').innerHTML = sorted.map((e) => '<li><b>' + e.year + '</b> ' + e.name + '</li>').join('');\n  const first = sorted[0].year;\n  const last = sorted[sorted.length - 1].year;\n  document.getElementById('answer').textContent = 'This timeline covers ' + yearsBetween(first, last) + ' years.';\n}\ndocument.getElementById('go').onclick = draw;\ndraw();\n` },
    ],
  },
  {
    id: 'quiz-page', topic: 'other', minutes: 40, title: 'Quiz',
    brief: 'Build a quiz page for a friend. It checks each answer and says how many were right at the end.',
    questions: ['Who will take your quiz, and what do they already know?', 'What makes a wrong choice a good one?', 'What should the page say at the end?'],
    plan: ['Make a right choice count, and a wrong one not', 'Say the score and the number of questions at the end', 'Add two questions of your own', 'Let a friend try it, and change one thing they tell you'],
    checks: [
      { id: 'right', label: 'Only the right choice counts', test: 'questions.every((q, n) => q.choices.every((text, c) => isRight(n, c) === (c === q.right)))' },
      { id: 'result', label: 'The end shows the score and how many questions there were', test: `(() => { const text = String(result(3, 5)); return text.includes('3') && text.includes('5'); })()` },
      { id: 'own', label: 'There are five questions or more', test: 'questions.length >= 5 && questions.every((q) => q.ask && q.choices.length > 1 && q.choices[q.right])' },
    ],
    hints: {
      right: ['Press a wrong choice. What does the page say?', 'Each question knows the number of its right choice: `questions[q].right`.', 'Compare the two numbers and give back the answer: `return c === ...`'],
      result: ['Finish the quiz once. What do you see, and what is missing?', 'The function gets two numbers: score and total. It uses only one of them.', "Add the total to the sentence: `'You got ' + score + ' of ' + ...`"],
      own: ['How many questions are in the list now?', 'Copy one whole line of the list, with its brackets and its comma, and change the words.', 'Choices are counted from 0. When the first choice is right, write `right: 0`.'],
    },
    files: [
      { name: 'index.html', content: `<h1>Quiz</h1>\n<p id="count"></p>\n<p id="question"></p>\n<div id="choices"></div>\n<p id="answer"></p>\n<button id="next">Next question</button>\n` },
      { name: 'style.css', content: `${STYLE}#question { font-size: 22px; font-weight: 600; }\n#choices button { display: block; width: 100%; max-width: 420px; text-align: left; background: #eef2ff; color: #141a3c; border: 1px solid #c3cce8; margin-top: 8px; }\n` },
      { name: 'script.js', content: `const questions = [\n  { ask: 'Which planet is closest to the Sun?', choices: ['Venus', 'Mercury', 'Mars'], right: 1 },\n  { ask: 'What do plants take in from the air to make food?', choices: ['Carbon dioxide', 'Oxygen', 'Nitrogen'], right: 0 },\n  { ask: 'Which is the longest river in Sri Lanka?', choices: ['Kelani', 'Walawe', 'Mahaweli'], right: 2 },\n];\nlet now = 0;\nlet score = 0;\n\n// Is choice c the right one for question q? Both are counted from 0.\nfunction isRight(q, c) {\n  return true; // Change this line\n}\n\n// What the page says at the end\nfunction result(score, total) {\n  return 'You got ' + score; // Say how many questions there were too\n}\n\nfunction show() {\n  document.getElementById('count').textContent = 'Question ' + (now + 1) + ' of ' + questions.length;\n  document.getElementById('question').textContent = questions[now].ask;\n  document.getElementById('answer').textContent = '';\n  const box = document.getElementById('choices');\n  box.innerHTML = '';\n  questions[now].choices.forEach((text, c) => {\n    const button = document.createElement('button');\n    button.textContent = text;\n    button.onclick = () => choose(c);\n    box.append(button);\n  });\n}\nfunction choose(c) {\n  const ok = isRight(now, c);\n  if (ok) score = score + 1;\n  document.querySelectorAll('#choices button').forEach((button) => { button.disabled = true; });\n  document.getElementById('answer').textContent = ok ? 'Right!' : 'Not this time.';\n}\ndocument.getElementById('next').onclick = () => {\n  now = now + 1;\n  if (now < questions.length) return show();\n  document.getElementById('question').textContent = result(score, questions.length);\n  document.getElementById('choices').innerHTML = '';\n  document.getElementById('answer').textContent = '';\n  now = -1; // The next press starts again\n  score = 0;\n};\nshow();\n` },
    ],
  },
  {
    id: 'cricket-averages', topic: 'statistics', minutes: 40, title: 'Cricket averages',
    brief: 'A batsman wants to know his average. Build a page where you type his scores and it shows the mean.',
    questions: ['What does an average tell a selector that the highest score does not?', 'One very high score: does it change the mean a lot, or a little?', 'What should your page show if someone types nothing?'],
    plan: ['Read the scores from the box and split them at the commas', 'Add the scores together', 'Divide the total by how many scores there are', 'Show the mean in the answer line', 'Try it with scores you can work out by hand'],
    checks: [
      { id: 'mean', label: '10, 20, 30 gives a mean of 20', test: answered({ scores: '10, 20, 30' }, '20') },
      { id: 'other', label: '45, 0, 63 gives a mean of 36', test: answered({ scores: '45, 0, 63' }, '36') },
      { id: 'empty', label: 'An empty box does not show NaN', test: `(() => { ${press({ scores: '' })} return !document.getElementById('answer').textContent.includes('NaN'); })()` },
    ],
    hints: {
      mean: ['Your total never changes from 0. What has to happen to every score?', 'Go through the list one score at a time and add each one to total.', 'After `let total = 0;` write a loop: `for (const s of scores) { total = total + s; }`. Then look at the line for the mean. What is missing there?'],
      other: ['Does your mean divide by the number of scores, or by a fixed number?', 'The list knows how long it is.', 'Use `scores.length` in the line for the mean.'],
      empty: ['What does an empty box become when you turn it into a number?', 'Check for an empty box before you do any sums.', 'At the start of the function, use `if (box.value.trim() === "") { ... return; }` and show a short message there.'],
    },
    files: [
      { name: 'index.html', content: `<h1>Batting average</h1>\n<label for="scores">Scores, with commas between them</label>\n<input id="scores" value="45, 0, 63">\n<br>\n<button id="go">Work it out</button>\n<p id="answer"></p>\n` },
      { name: 'style.css', content: STYLE },
      { name: 'script.js', content: `const box = document.getElementById('scores');\nconst answer = document.getElementById('answer');\n\ndocument.getElementById('go').onclick = () => {\n  // "45, 0, 63" becomes the list [45, 0, 63]\n  const scores = box.value.split(',').map(Number);\n\n  // Step 2: add the scores together\n  let total = 0;\n\n  // Step 3: divide by how many scores there are\n  const mean = total;\n\n  answer.textContent = 'Mean: ' + mean;\n};\n` },
    ],
  },
  {
    id: 'line-drawer', topic: 'graphs', minutes: 45, title: 'Draw any line',
    brief: 'Build a page that draws the line y = mx + c for any m and c you type.',
    questions: ['What happens to the line when m gets bigger?', 'Where on the graph can you see c?', 'What does a negative m look like?'],
    plan: ['Read m and c from the boxes', 'Work out y when x is −10', 'Work out y when x is 10', 'Join the two points with a line', 'Try m = 0. What should you see?'],
    checks: [
      { id: 'y', label: 'yAt(3) is 7 when m = 2 and c = 1', test: `(() => { ${press({ m: 2, c: 1 })} return yAt(3) === 7; })()` },
      { id: 'neg', label: 'yAt(4) is −2 when m = −1 and c = 2', test: `(() => { ${press({ m: -1, c: 2 })} return yAt(4) === -2; })()` },
      { id: 'drawn', label: 'A line is drawn on the graph', test: `(() => { ${press({ m: 1, c: 0 })} const l = document.getElementById('line'); return Number(l.getAttribute('y1')) !== Number(l.getAttribute('y2')); })()` },
    ],
    hints: {
      y: ['Look at the function yAt. What does it give back now?', 'Put x into the rule y = mx + c. In code, m times x needs a sign between them.', 'JavaScript writes “m times x” as `m * x`. Then add c, and return that.'],
      neg: ['Try m = −1 and x = 4 on paper first.', 'If the first check passes and this one fails, look at how the plus and the minus are written.', 'Use the same one line for every m. You do not need an if.'],
      drawn: ['A flat line means y is the same at both ends.', 'The line uses yAt for both ends. Is yAt right yet?', 'Fix yAt first, then press Draw again.'],
    },
    files: [
      { name: 'index.html', content: `<h1>y = mx + c</h1>\n<label for="m">m, the gradient</label>\n<input id="m" type="number" value="1">\n<label for="c">c, where it crosses the y axis</label>\n<input id="c" type="number" value="0">\n<br>\n<button id="go">Draw</button>\n<p id="answer"></p>\n<svg viewBox="-10 -10 20 20" width="320" height="320">\n  <line x1="-10" y1="0" x2="10" y2="0" stroke="#aeb8d8" stroke-width="0.08" />\n  <line x1="0" y1="-10" x2="0" y2="10" stroke="#aeb8d8" stroke-width="0.08" />\n  <line id="line" x1="-10" y1="0" x2="10" y2="0" stroke="#15803d" stroke-width="0.25" />\n</svg>\n` },
      { name: 'style.css', content: `${STYLE}svg { border: 1px solid #d9e0f4; border-radius: 8px; margin-top: 12px; }\n` },
      { name: 'script.js', content: `const read = (id) => Number(document.getElementById(id).value);\n\n// Give back y for any x on the line\nfunction yAt(x) {\n  const m = read('m');\n  const c = read('c');\n  return 0; // Change this line: y = mx + c\n}\n\ndocument.getElementById('go').onclick = () => {\n  const line = document.getElementById('line');\n  // SVG counts y downwards, so the sign is turned around\n  line.setAttribute('y1', -yAt(-10));\n  line.setAttribute('y2', -yAt(10));\n  document.getElementById('answer').textContent = 'When x is 2, y is ' + yAt(2);\n};\n` },
    ],
  },
  {
    id: 'fare-calculator', topic: 'linear-equations', minutes: 45, title: 'Three-wheeler fares',
    brief: 'A three-wheeler charges Rs. 100 to start and Rs. 90 for each kilometre. Build a page that works out the fare, and the distance if you know the fare.',
    questions: ['Which part of the fare changes, and which part stays the same?', 'If you paid Rs. 550, how would you find the distance on paper?', 'Can the distance ever be negative? What should your page do?'],
    plan: ['Write the fare as an equation: F = 90d + 100', 'Read the distance and show the fare', 'Solve the equation for d on paper', 'Use it to turn a fare back into a distance', 'Check both ways with the same trip'],
    checks: [
      { id: 'fare', label: '5 km costs Rs. 550', test: 'fareFor(5) === 550' },
      { id: 'zero', label: '0 km costs Rs. 100', test: 'fareFor(0) === 100' },
      { id: 'back', label: 'Rs. 550 means 5 km', test: 'distanceFor(550) === 5' },
      { id: 'page', label: 'The page shows the fare for 3 km', test: answered({ km: 3 }, '370') },
    ],
    hints: {
      fare: ['Which part of the fare grows with every kilometre?', 'F = 90d + 100. The code already has names for 90 and 100.', 'Return `PER_KM * km + START`.'],
      zero: ['If you go nowhere, what do you still pay?', 'With km = 0, the first part must be 0.', 'Check that you multiply PER_KM by km, and only then add START.'],
      back: ['Undo the two steps, last one first.', 'From F = 90d + 100: first take away 100, then divide by 90.', 'In code that is `(fare - START) / PER_KM`. Why do you need the brackets?'],
      page: ['Does the page use fareFor, or a number typed by hand?', 'If fareFor(3) is right, the page will be right too.', 'Work out 90 × 3 + 100 on paper and compare it with the page.'],
    },
    files: [
      { name: 'index.html', content: `<h1>Three-wheeler fare</h1>\n<label for="km">Distance in km</label>\n<input id="km" type="number" value="5">\n<br>\n<button id="go">Work out the fare</button>\n<p id="answer"></p>\n` },
      { name: 'style.css', content: STYLE },
      { name: 'script.js', content: `const START = 100;\nconst PER_KM = 90;\n\nfunction fareFor(km) {\n  return START; // Change this line: F = 90d + 100\n}\n\nfunction distanceFor(fare) {\n  return 0; // Now go backwards. Solve F = 90d + 100 for d\n}\n\ndocument.getElementById('go').onclick = () => {\n  const km = Number(document.getElementById('km').value);\n  document.getElementById('answer').textContent = 'Rs. ' + fareFor(km);\n};\n` },
    ],
  },
];
export const templateOf = (id: string) => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];
export const planOf = (p: Pick<Project, 'made' | 'templateId'>) => p.made ?? templateOf(p.templateId);

/** Saves a new project. `from` says which lesson it belongs to. */
export async function startProject(plan: ProjectPlan, from: { brief?: string; lesson?: Project['lesson']; title?: string } = {}): Promise<string> {
  const now = Date.now();
  const project: Project = {
    id: newId('p'), templateId: plan.id, ...(TEMPLATES.includes(plan) ? {} : { made: plan }), ...(from.lesson ? { lesson: from.lesson } : {}), title: from.title || plan.title, brief: from.brief || plan.brief, stage: 'discover', files: structuredClone(plan.files), discover: plan.questions.map(() => ''), plan: plan.plan.map((text) => ({ id: newId('k'), text, done: false })),
    checks: plan.checks, passed: [], reflection: { proud: '', hard: '', next: '' }, ...(plan.quest ? { quest: NO_PROGRESS() } : {}), chat: [], createdAt: now, updatedAt: now, finishedAt: null,
  };
  await db.projects.put(project);
  return project.id;
}
export const NO_PROGRESS = (): QuestProgress => ({ levels: {}, xp: 0, ticks: {}, writing: {}, proofs: {} });
