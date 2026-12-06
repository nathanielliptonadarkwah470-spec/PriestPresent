import type { Song, SongSection, Slide } from '../types/presentation';

const SECTION_HEADER_REGEX = /^\[([^\]]+)\]\s*$/i;
const BARE_HEADER_REGEX = /^(verse\s*\d*|chorus\s*\d*|pre-?chorus\s*\d*|bridge\s*\d*|outro|intro|tag|ending|refrain)\s*:?\s*$/i;

function makeId(prefix: string, idx: number): string {
  return `${prefix}-${idx}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Parses raw pasted lyrics into labeled sections.
 * Supports explicit [Verse 1] / [Chorus] headers, bare "Chorus:" headers, or blank-line stanzas.
 */
export function parseLyricsToSections(rawText: string): SongSection[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const lines = normalized.split('\n');
  const sections: SongSection[] = [];
  let currentLabel = '';
  let currentLines: string[] = [];
  let autoVerseCount = 1;

  const flush = () => {
    const body = currentLines.join('\n').trim();
    if (!body) {
      currentLines = [];
      return;
    }
    const label = currentLabel || `Verse ${autoVerseCount++}`;
    sections.push({
      id: makeId('sec', sections.length + 1),
      label,
      lyrics: body,
    });
    currentLabel = '';
    currentLines = [];
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    const bracketMatch = trimmed.match(SECTION_HEADER_REGEX);
    if (bracketMatch) {
      flush();
      currentLabel = bracketMatch[1].trim();
      continue;
    }
    const bareMatch = trimmed.match(BARE_HEADER_REGEX);
    if (bareMatch && currentLines.length === 0) {
      currentLabel = bareMatch[1].trim().replace(/\b\w/g, (c) => c.toUpperCase());
      continue;
    }
    if (bareMatch && currentLines.length > 0) {
      flush();
      currentLabel = bareMatch[1].trim().replace(/\b\w/g, (c) => c.toUpperCase());
      continue;
    }
    if (trimmed === '') {
      // Blank line separates stanzas if we already have content
      if (currentLines.length > 0) {
        flush();
      }
      continue;
    }
    currentLines.push(trimmed);
  }
  flush();

  return sections;
}

/**
 * Splits a single section's lyrics into slide chunks based on maxLinesPerSlide.
 */
export function autoSplitSectionText(lyrics: string, maxLinesPerSlide = 4): string[] {
  const safeMax = Math.max(1, Math.min(12, Math.floor(maxLinesPerSlide)));
  const lines = lyrics
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) return [];
  const chunks: string[] = [];
  for (let i = 0; i < lines.length; i += safeMax) {
    chunks.push(lines.slice(i, i + safeMax).join('\n'));
  }
  return chunks;
}

/**
 * Expands a Song (using its arrangement order and auto-split line limit) into Slide[].
 */
export function buildSlidesFromSong(
  song: Song,
  options: { maxLinesPerSlide?: number; templateId?: string } = {}
): Slide[] {
  const maxLines = options.maxLinesPerSlide ?? 4;
  const templateId = options.templateId ?? song.defaultTemplateId ?? 'tpl-lyrics-center';
  const sectionMap = new Map(song.sections.map((s) => [s.id, s]));
  const orderIds =
    song.arrangement.length > 0 ? song.arrangement : song.sections.map((s) => s.id);

  const slides: Slide[] = [];
  orderIds.forEach((secId, arrIdx) => {
    const section = sectionMap.get(secId);
    if (!section) return;
    const chunks = autoSplitSectionText(section.lyrics, maxLines);
    const chordChunks = section.stageChords
      ? autoSplitSectionText(section.stageChords, maxLines)
      : [];
    chunks.forEach((chunk, chunkIdx) => {
      const partSuffix = chunks.length > 1 ? ` (${chunkIdx + 1}/${chunks.length})` : '';
      slides.push({
        id: `${song.id}-arr${arrIdx}-c${chunkIdx}-${section.id}`,
        label: `${section.label}${partSuffix}`,
        kind: 'lyrics',
        text: chunk,
        stageText: chordChunks[chunkIdx],
        reference: song.author ? `${song.title} · ${song.author}` : song.title,
        templateId,
      });
    });
  });

  return slides;
}
