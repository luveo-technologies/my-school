import type { ExistingPaper, Standard, TextbookLanguage } from '@/types';
import { KINDS, kindOf } from '@/lib/quests/subjects';

export const OFFICIAL_PUBLISHER = 'Department of Examinations, Sri Lanka';
export const MAX_EXISTING_PAPERS = 12;
/** A bounded window of the official catalog; the site does not offer a reliable filtered query. */
export const OFFICIAL_CATALOG_URL = 'https://www.doenets.lk/cms/api/resources?isEnabled=1&rowCount=500&type=PAPA';
const BASE = 'https://www.doenets.lk';
const HOSTS = new Set(['www.doenets.lk', 'doenets.lk']);
const LANGUAGES = ['en', 'si', 'ta'] as const;

export interface ExistingPaperFilter {
  subject: string;
  subjectName?: string;
  standard: Standard;
  grade?: number;
  term?: string;
  year?: number;
}
type Obj = Record<string, unknown>;
const object = (value: unknown): Obj => value && typeof value === 'object' && !Array.isArray(value) ? value as Obj : {};
const array = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const clean = (value: unknown) => typeof value === 'string' || typeof value === 'number' ? String(value).replace(/\s+/g, ' ').trim() : '';
function strings(value: unknown): string[] {
  if (typeof value === 'string' || typeof value === 'number') return [String(value)];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === 'object') return Object.values(value).flatMap(strings);
  return [];
}
function localized(value: unknown) {
  if (typeof value === 'string') return { en: value, si: '', ta: '' };
  const row = object(value);
  return Object.fromEntries(LANGUAGES.map((language) => [language, clean(row[language])])) as Record<TextbookLanguage, string>;
}
function firstText(value: unknown) {
  const row = localized(value);
  return row.en || row.si || row.ta || '';
}
function yearOf(resource: Obj) {
  const years = new Set(array(resource.tags).flatMap((tag) => {
    const row = object(tag);
    return row.categoryCode === 'YEAR' ? LANGUAGES.map((language) => clean(row[language])).filter((year) => /^\d{4}$/.test(year)) : [];
  }));
  return years.size === 1 ? Number([...years][0]) : undefined;
}
function gradeOf(haystack: string) {
  const grades = new Set([...haystack.matchAll(/\bgrade\s*[-:]?\s*(\d{1,2})\b/gi)].map((match) => Number(match[1])));
  return grades.size === 1 ? [...grades][0] : undefined;
}
function standardOf(haystack: string): Standard | undefined {
  if (/advanced level|\ba\.?\s*l\.?\b/i.test(haystack)) return 'al';
  if (/ordinary level|\bo\.?\s*l\.?\b/i.test(haystack)) return 'ol';
  if (/\bterm\s+(?:test|examination|exam)\b/i.test(haystack)) return 'term';
  return undefined;
}
function termOf(resource: Obj, haystack: string) {
  const tags = array(resource.tags).flatMap((tag) => {
    const row = object(tag);
    return row.categoryCode === 'TERM' ? LANGUAGES.map((language) => clean(row[language])).filter(Boolean) : [];
  });
  if (tags.length === 1) return tags[0];
  // Only copy a term explicitly printed in the catalog; never generate one.
  return haystack.match(/\b(?:first|second|third)\s+term\b/i)?.[0];
}
function officialUrl(value: unknown): string | null {
  const raw = clean(value);
  if (!raw) return null;
  try {
    const url = new URL(raw, BASE);
    if (!HOSTS.has(url.hostname) || url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443') || !/\.pdf$/i.test(url.pathname) || url.href.length > 2000) return null;
    return url.href;
  } catch { return null; }
}
const LANGUAGE_NAME: Record<TextbookLanguage, string> = { en: 'English', si: 'Sinhala', ta: 'Tamil' };
export function existingPaperDetails(paper: ExistingPaper) {
  return [paper.publisher, paper.year ? String(paper.year) : '', paper.term, paper.grade ? `Grade ${paper.grade}` : '', paper.subject, paper.language ? LANGUAGE_NAME[paper.language] : ''].filter(Boolean).join(' · ');
}

function subjectMatches(filter: ExistingPaperFilter, haystack: string) {
  const subject = filter.subject.trim();
  const name = filter.subjectName?.trim().toLowerCase() ?? '';
  if (!subject) return false;
  if (subject === 'other') return !!name && haystack.includes(name);
  const kind = kindOf(subject);
  if (kind.name === 'Another subject') return false;
  // A custom display name is allowed only when the actual subject metadata also
  // matches; a known name for another subject is an explicit mismatch.
  const namedSubject = Object.entries(KINDS).find(([, row]) => row.name.toLowerCase() === name)?.[0];
  if (namedSubject && namedSubject !== subject) return false;
  return !!kind.words?.test(haystack) || haystack.includes(kind.name.toLowerCase());
}
function standardMatches(filter: ExistingPaperFilter, haystack: string) {
  if (filter.standard === 'other') return true;
  const actual = standardOf(haystack);
  if (filter.standard === 'term') return actual === 'term' && /\bterm\b/i.test(haystack);
  return actual === filter.standard;
}

/** Parse only metadata and links actually present in the Department response. */
export function officialPapersFrom(body: unknown, filter: ExistingPaperFilter): ExistingPaper[] {
  const resources = array(object(body).resources);
  const found: ExistingPaper[] = [];
  const seen = new Set<string>();
  for (const [index, value] of resources.entries()) {
    const resource = object(value);
    const title = firstText(resource.title).slice(0, 200);
    if (!title) continue;
    const haystack = strings({ title: resource.title, description: resource.description, tags: resource.tags }).join(' ').toLowerCase();
    const subjectHaystack = (strings(resource.description).join(' ') || title).toLowerCase();
    const year = yearOf(resource);
    const grade = gradeOf(haystack);
    if (!subjectMatches(filter, subjectHaystack) || !standardMatches(filter, haystack)) continue;
    if (filter.term && !haystack.includes(filter.term.trim().toLowerCase())) continue;
    if (filter.year !== undefined && year !== filter.year) continue;
    if (filter.grade !== undefined) {
      const grades = new Set([...haystack.matchAll(/\bgrade\s*[-:]?\s*(\d{1,2})\b/gi)].map((match) => Number(match[1])));
      // A school-term result must state the requested grade. National exams may not state a numeric grade.
      if (filter.standard === 'term' ? !grades.has(filter.grade) : grades.size > 0 && !grades.has(filter.grade)) continue;
    }
    const subject = (clean(object(resource.description).en) || firstText(resource.description) || '').slice(0, 120) || undefined;
    const standard = standardOf(haystack);
    const term = termOf(resource, haystack)?.slice(0, 80);
    const metadata = { ...(grade !== undefined ? { grade } : {}), ...(subject ? { subject } : {}), ...(standard ? { standard } : {}), ...(term ? { term } : {}), ...(year !== undefined ? { year } : {}) };
    const resourceId = clean(resource.id) || String(index);
    for (const [linkIndex, value] of array(resource.links).entries()) {
      const link = object(value);
      const raw: Obj = typeof link.link === 'string' ? { en: link.link } : object(link.link);
      const labels = localized(link.lable ?? link.label);
      for (const language of LANGUAGES) {
        const url = officialUrl(raw[language]);
        if (!url || seen.has(url)) continue;
        seen.add(url);
        const linkTitle = (labels[language] || title).slice(0, 200);
        found.push({ id: `doe-${resourceId}-${language}-${clean(link.id) || linkIndex}`, title: linkTitle, url, publisher: OFFICIAL_PUBLISHER, source: 'official-catalog', language, ...metadata });
      }
    }
    if (found.length >= 30) break;
  }
  return found.slice(0, 30);
}
