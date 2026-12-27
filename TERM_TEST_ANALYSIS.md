# Term-test framework analysis

## Status

The framework analysis was completed first. The implementation now supports both confirmed source approaches and optional term/year metadata. No term name, year, grade, language, or official paper link is inferred when it is missing.

## Current flow

- `Standard` already includes `term`; `PaperWish` already carries `standard`, `grade`, and output `language`.
- `components/daily/create-papers.tsx` collects the exam standard and grade, then `stores/papers.ts` creates generated practice papers.
- `lib/quests/source.ts` resolves subject units from the student's books and lessons. Imported official textbooks use this same `Book`/`BookChapter` path, so their text can already feed Daily Quests and paper generation.
- `Paper.past` is the student's attempt history. It is not a catalog of previous official papers and should not be reused for that purpose.
- `app/api/paper/route.ts` generates questions from bounded unit text. It does not discover or verify an official examination catalog.

## Recommended data contract

Keep generated practice and existing official/past papers as separate, related records:

- Optional term metadata on a paper request: `term`, `year`, `grade`, `subject`, and `language`. Every value must come from the student or a verified source; there must be no defaults or inferred term names.
- A separate existing-paper collection with `title`, `url`, `publisher`, and the same verified metadata where available. Use a name such as `existingPapers`, not `Paper.past`.
- Keep the existing generated `Paper` and its sitting/attempt history unchanged.

## Source and safety rules

1. Use an official Ministry/Department catalog when one is verified, or links explicitly supplied by the student.
2. Record the publisher and source URL. Do not label third-party archives as official without verification.
3. Validate link destinations and do not proxy arbitrary PDFs through the app. A link can remain a normal external citation.
4. If metadata or provenance is missing, show that fact or omit the link; never fill it with a guess.
5. Generated practice papers remain available independently of whether an official/past-paper link is found.

## Implementation sequence after the source decision

1. Add optional term metadata and the separate existing-paper type.
2. Add explicit term/year fields to the term-test request UI only when the chosen workflow requires them.
3. Add a verified catalog adapter or a student-supplied-link adapter behind the existing bounded API guard.
4. Show generated practice and existing-paper links together in the paper view, with provenance.
5. Add mocked catalog/link tests and credential-free validation before any live source test.

## Decisions needed

- Which official/past-paper source should be used, or should links be student-supplied?
- Should term and year be typed by the student or selected from a verified catalog?
