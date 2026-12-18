/** The school subjects, their pictures, and a few topics to begin with when the student has no book yet. */
export type SubjectKind = keyof typeof KINDS;
interface Kind { name: string; icon: string; /** [top, edge, sign] of its round button. */ paint: readonly [string, string, string]; group: 'main' | 'choice' | 'al'; starters: readonly string[]; /** Words that find it in the name of a lesson or file. */ words?: RegExp }
const BLUE = ['#5b78ff', '#3650cf', '#ffffff'] as const;
const CORAL = ['#ff8a6b', '#cf5c3e', '#40140a'] as const;
const MINT = ['#2fbf92', '#1c8c69', '#05291d'] as const;
const SKY = ['#4bb8f0', '#2b87b9', '#052538'] as const;
const VIOLET = ['#b18cff', '#8059d6', '#1d0b45'] as const;
const PINK = ['#ff8fc0', '#cc5d90', '#430922'] as const;

export const KINDS = {
  maths: { name: 'Mathematics', icon: 'sigma', paint: BLUE, group: 'main', starters: ['Linear equations', 'Algebraic fractions', 'Graphs', 'Inequalities', 'Statistics', 'Formulae', 'Simultaneous equations', 'Word problems'], words: /math|algebra|equation|geometry|ගණිත/i },
  science: { name: 'Science', icon: 'flask', paint: MINT, group: 'main', starters: ['Photosynthesis', 'Human heart', 'Human eye', 'State of matter', 'Force', 'Bacteria', 'Electric current', 'Density'], words: /science|photosynth|cell|force|plant|විද්‍යාව/i },
  english: { name: 'English', icon: 'book', paint: PINK, group: 'main', starters: ['Noun', 'Verb', 'Adjective', 'Pronoun', 'Poetry', 'Punctuation'], words: /english|grammar/i },
  sinhala: { name: 'Sinhala', icon: 'pen', paint: CORAL, group: 'main', starters: ['Sinhala language', 'Sinhala script', 'Kumaratunga Munidasa', 'Martin Wickramasinghe'], words: /sinhala|සිංහල/i },
  tamil: { name: 'Tamil', icon: 'pen', paint: CORAL, group: 'main', starters: ['Tamil language', 'Thiruvalluvar', 'Tamil literature'], words: /tamil|தமிழ்/i },
  history: { name: 'History', icon: 'landmark', paint: CORAL, group: 'main', starters: ['Anuradhapura Kingdom', 'Polonnaruwa', 'Kingdom of Kandy', 'Sigiriya', 'Industrial Revolution', 'Renaissance'], words: /history|kingdom|war|king|ඉතිහාසය/i },
  religion: { name: 'Religion', icon: 'sun', paint: VIOLET, group: 'main', starters: ['Buddhism', 'Hinduism', 'Christianity', 'Islam'], words: /buddh|religion|hindu|christ|islam|ආගම/i },
  geography: { name: 'Geography', icon: 'globe', paint: SKY, group: 'choice', starters: ['Monsoon', 'River', 'Volcano', 'Earthquake', 'Climate', 'Map'], words: /geograph|map|climate|භූගෝල/i },
  civics: { name: 'Civic Education', icon: 'scale', paint: VIOLET, group: 'choice', starters: ['Democracy', 'Human rights', 'Constitution', 'Local government'], words: /civic|democra|පුරවැසි/i },
  commerce: { name: 'Business and Accounting', icon: 'coins', paint: MINT, group: 'choice', starters: ['Business', 'Accounting', 'Marketing', 'Bank', 'Entrepreneurship'], words: /business|account|commerce|ව්‍යාපාර/i },
  ict: { name: 'ICT', icon: 'laptop', paint: SKY, group: 'choice', starters: ['Computer', 'Operating system', 'Binary number', 'Computer network', 'Algorithm', 'Spreadsheet'], words: /\bict\b|computer|network|තොරතුරු/i },
  health: { name: 'Health and Physical Education', icon: 'heart', paint: PINK, group: 'choice', starters: ['Nutrition', 'First aid', 'Exercise', 'Hygiene'], words: /health|nutrition|සෞඛ්‍ය/i },
  agriculture: { name: 'Agriculture', icon: 'sprout', paint: MINT, group: 'choice', starters: ['Soil', 'Fertilizer', 'Irrigation', 'Rice'], words: /agricult|soil|කෘෂි/i },
  arts: { name: 'Art and Music', icon: 'palette', paint: VIOLET, group: 'choice', starters: ['Colour theory', 'Sculpture', 'Rhythm', 'Painting'], words: /\bart\b|music|dance|චිත්‍ර/i },
  physics: { name: 'Physics', icon: 'atom', paint: BLUE, group: 'al', starters: ['Newton\'s laws of motion', 'Wave', 'Electromagnetism', 'Thermodynamics', 'Kinetic energy'], words: /physics|භෞතික/i },
  chemistry: { name: 'Chemistry', icon: 'flask', paint: CORAL, group: 'al', starters: ['Atom', 'Chemical bond', 'Periodic table', 'Acid', 'Organic chemistry'], words: /chemistry|රසායන/i },
  biology: { name: 'Biology', icon: 'dna', paint: MINT, group: 'al', starters: ['Cell (biology)', 'Enzyme', 'Genetics', 'Evolution', 'Ecosystem'], words: /biology|ජීව/i },
  'combined-maths': { name: 'Combined Maths', icon: 'sigma', paint: BLUE, group: 'al', starters: ['Linear equations', 'Inequalities', 'Graphs', 'Simultaneous equations', 'Algebraic fractions', 'Formulae'], words: /combined math|calculus|සංයුක්ත/i },
  economics: { name: 'Economics', icon: 'coins', paint: SKY, group: 'al', starters: ['Supply and demand', 'Inflation', 'Market economy', 'Gross domestic product'], words: /econom|ආර්ථික/i },
  other: { name: 'Another subject', icon: 'shapes', paint: VIOLET, group: 'choice', starters: [] },
} as const satisfies Record<string, Kind>;
export const kindOf = (id: string): Kind => (KINDS as Record<string, Kind>)[id] ?? KINDS.other;
export const isMaths = (kind: string) => kind === 'maths' || kind === 'combined-maths';
export const isLanguage = (kind: string) => kind === 'sinhala' || kind === 'tamil' || kind === 'english';
/** The subject that a lesson or file most likely belongs to. */
export const guessKind = (text: string): string | undefined => Object.entries(KINDS as Record<string, Kind>).find(([, k]) => k.words?.test(text))?.[0];
