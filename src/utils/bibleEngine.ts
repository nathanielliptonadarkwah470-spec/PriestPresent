import type { BibleTranslation, BibleVerse, Slide } from '../types/presentation';

const BOOK_ALIASES: Record<string, string> = {
  gen: 'Genesis',
  genesis: 'Genesis',
  ps: 'Psalms',
  psa: 'Psalms',
  psalm: 'Psalms',
  psalms: 'Psalms',
  prov: 'Proverbs',
  proverbs: 'Proverbs',
  isa: 'Isaiah',
  isaiah: 'Isaiah',
  matt: 'Matthew',
  matthew: 'Matthew',
  mt: 'Matthew',
  jn: 'John',
  joh: 'John',
  john: 'John',
  rom: 'Romans',
  romans: 'Romans',
  '1cor': '1 Corinthians',
  '1 cor': '1 Corinthians',
  '1 corinthians': '1 Corinthians',
  eph: 'Ephesians',
  ephesians: 'Ephesians',
  phil: 'Philippians',
  philippians: 'Philippians',
  heb: 'Hebrews',
  hebrews: 'Hebrews',
  rev: 'Revelation',
  revelation: 'Revelation',
};

export interface ParsedScriptureRef {
  book: string;
  chapter: number;
  startVerse?: number;
  endVerse?: number;
}

export function resolveBookName(rawBook: string, availableBooks: string[]): string | null {
  const cleaned = rawBook.trim().toLowerCase().replace(/\./g, '');
  if (BOOK_ALIASES[cleaned]) {
    const mapped = BOOK_ALIASES[cleaned];
    if (availableBooks.includes(mapped)) return mapped;
  }
  const exact = availableBooks.find((b) => b.toLowerCase() === cleaned);
  if (exact) return exact;
  const prefix = availableBooks.find((b) => b.toLowerCase().startsWith(cleaned));
  return prefix ?? null;
}

/**
 * Parses references such as:
 * - "John 3:16"
 * - "John 3:16-18"
 * - "1 Cor 13:4-7"
 * - "Psalm 23"
 */
export function parseScriptureReference(
  query: string,
  availableBooks: string[]
): ParsedScriptureRef | null {
  const trimmed = query.trim();
  if (!trimmed) return null;

  const match = trimmed.match(/^(.+?)\s+(\d+)(?::(\d+)(?:\s*-\s*(\d+))?)?$/);
  if (!match) return null;

  const [, rawBook, rawChapter, rawStart, rawEnd] = match;
  const book = resolveBookName(rawBook, availableBooks);
  if (!book) return null;

  const chapter = parseInt(rawChapter, 10);
  const startVerse = rawStart ? parseInt(rawStart, 10) : undefined;
  const endVerse = rawEnd ? parseInt(rawEnd, 10) : startVerse;

  if (Number.isNaN(chapter)) return null;
  return { book, chapter, startVerse, endVerse };
}

export function lookupVerses(
  translation: BibleTranslation,
  query: string
): BibleVerse[] {
  const availableBooks = Object.keys(translation.books);
  const parsed = parseScriptureReference(query, availableBooks);

  if (parsed) {
    const chapterData = translation.books[parsed.book]?.[String(parsed.chapter)];
    if (!chapterData) return [];

    const verseNums = Object.keys(chapterData)
      .map((n) => parseInt(n, 10))
      .sort((a, b) => a - b);

    const filtered = verseNums.filter((v) => {
      if (parsed.startVerse === undefined) return true;
      const end = parsed.endVerse ?? parsed.startVerse;
      return v >= parsed.startVerse && v <= end;
    });

    return filtered.map((v) => ({
      book: parsed.book,
      chapter: parsed.chapter,
      verse: v,
      text: chapterData[String(v)],
    }));
  }

  // Fallback keyword search across offline verses
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const results: BibleVerse[] = [];

  for (const book of availableBooks) {
    const chapters = translation.books[book];
    for (const chStr of Object.keys(chapters)) {
      const verses = chapters[chStr];
      for (const vStr of Object.keys(verses)) {
        const text = verses[vStr];
        if (text.toLowerCase().includes(q)) {
          results.push({
            book,
            chapter: parseInt(chStr, 10),
            verse: parseInt(vStr, 10),
            text,
          });
          if (results.length >= 25) return results;
        }
      }
    }
  }
  return results;
}

/**
 * Splits a list of Bible verses into presentation slides, optionally pairing a secondary translation.
 */
export function buildScriptureSlides(
  primaryVerses: BibleVerse[],
  primaryCode: string,
  options: {
    secondaryTranslation?: BibleTranslation | null;
    versesPerSlide?: number;
    templateId?: string;
  } = {}
): Slide[] {
  if (primaryVerses.length === 0) return [];
  const perSlide = Math.max(1, Math.min(4, options.versesPerSlide ?? 1));
  const templateId = options.templateId ?? 'tpl-scripture-editorial';
  const secondary = options.secondaryTranslation ?? null;

  const slides: Slide[] = [];
  for (let i = 0; i < primaryVerses.length; i += perSlide) {
    const chunk = primaryVerses.slice(i, i + perSlide);
    const first = chunk[0];
    const last = chunk[chunk.length - 1];
    const verseRange =
      first.verse === last.verse ? `${first.verse}` : `${first.verse}-${last.verse}`;
    const refLabel = `${first.book} ${first.chapter}:${verseRange}`;

    const primaryBody = chunk
      .map((v) => (chunk.length > 1 ? `${v.verse} ${v.text}` : v.text))
      .join('\n');

    let secondaryBody: string | undefined;
    if (secondary) {
      const secLines = chunk
        .map((v) => {
          const secText = secondary.books[v.book]?.[String(v.chapter)]?.[String(v.verse)];
          if (!secText) return null;
          return chunk.length > 1 ? `${v.verse} ${secText}` : secText;
        })
        .filter((x): x is string => Boolean(x));

      if (secLines.length > 0) {
        secondaryBody = `${secondary.id}: ${secLines.join(' ')}`;
      }
    }

    const fullRef = secondary
      ? `${refLabel} (${primaryCode} / ${secondary.id})`
      : `${refLabel} (${primaryCode})`;

    slides.push({
      id: `scr-${first.book}-${first.chapter}-${verseRange}-${i}`,
      label: refLabel,
      kind: 'scripture',
      text: primaryBody,
      secondaryText: secondaryBody,
      reference: fullRef,
      templateId,
    });
  }

  return slides;
}
