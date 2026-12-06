import type { Song, SongSection } from '../types/presentation';
import { parseLyricsToSections } from './songParser';

function makeSongId(): string {
  return `song-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Strips inline [G], [Am7], [D/F#] ChordPro chord brackets for clean congregation lyrics.
 */
export function stripChordProBrackets(line: string): string {
  return line.replace(/\[[^\]]+\]/g, '').replace(/\s{2,}/g, ' ').trim();
}

/**
 * Parses ChordPro (.cho / .chordpro) formatted text into a PriestPresent Song,
 * preserving inline chords in section.stageChords for the Stage Display.
 */
export function parseChordProSong(raw: string, fallbackTitle = 'Imported ChordPro Song'): Song {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  let title = fallbackTitle;
  let author = '';
  let ccli = '';
  const tags: string[] = ['ChordPro'];

  const sections: SongSection[] = [];
  let currentLabel = 'Verse 1';
  let lyricLines: string[] = [];
  let chordLines: string[] = [];
  let verseIdx = 1;

  const flush = () => {
    const cleanLyrics = lyricLines.join('\n').trim();
    const rawChords = chordLines.join('\n').trim();
    if (!cleanLyrics) {
      lyricLines = [];
      chordLines = [];
      return;
    }
    sections.push({
      id: `sec-${sections.length + 1}-${Math.random().toString(36).slice(2, 6)}`,
      label: currentLabel || `Verse ${verseIdx++}`,
      lyrics: cleanLyrics,
      stageChords: rawChords !== cleanLyrics ? rawChords : undefined,
    });
    lyricLines = [];
    chordLines = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    const dirMatch = trimmed.match(/^\{([^:}]+)(?::\s*([^}]*))?\}$/i);
    if (dirMatch) {
      const key = dirMatch[1].trim().toLowerCase();
      const val = (dirMatch[2] ?? '').trim();
      if (key === 'title' || key === 't') {
        if (val) title = val;
      } else if (key === 'artist' || key === 'subtitle' || key === 'st') {
        if (val) author = val;
      } else if (key === 'ccli') {
        ccli = val;
      } else if (key === 'comment' || key === 'c') {
        flush();
        currentLabel = val || `Section ${sections.length + 1}`;
      } else if (key === 'start_of_chorus' || key === 'soc') {
        flush();
        currentLabel = val || 'Chorus';
      } else if (key === 'end_of_chorus' || key === 'eoc') {
        flush();
        currentLabel = `Verse ${++verseIdx}`;
      } else if (key === 'start_of_verse' || key === 'sov') {
        flush();
        currentLabel = val || `Verse ${verseIdx++}`;
      } else if (key === 'end_of_verse' || key === 'eov') {
        flush();
      } else if (key === 'start_of_bridge' || key === 'sob') {
        flush();
        currentLabel = val || 'Bridge';
      } else if (key === 'end_of_bridge' || key === 'eob') {
        flush();
      }
      continue;
    }

    if (trimmed === '') {
      if (lyricLines.length > 0) flush();
      continue;
    }

    chordLines.push(trimmed);
    lyricLines.push(stripChordProBrackets(trimmed));
  }
  flush();

  return {
    id: makeSongId(),
    title,
    author,
    tags,
    ccli: ccli || undefined,
    sections,
    arrangement: sections.map((s) => s.id),
    defaultTemplateId: 'tpl-lyrics-center',
    updatedAt: Date.now(),
  };
}

/**
 * Parses CCLI SongSelect plain text (.txt) exports.
 */
export function parseSongSelectText(raw: string, fallbackTitle = 'Imported SongSelect'): Song {
  const normalized = raw.replace(/\r\n/g, '\n').trim();
  const lines = normalized.split('\n');
  let title = fallbackTitle;
  let author = '';
  let ccli = '';
  const bodyLines: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (i === 0 && line && !/^(verse|chorus|bridge|pre-chorus)/i.test(line)) {
      title = line;
      continue;
    }
    if (/^CCLI Song #/i.test(line)) {
      ccli = line.replace(/^CCLI Song #/i, '').trim();
      continue;
    }
    if (/^(By|Author|Words & Music):/i.test(line)) {
      author = line.replace(/^(By|Author|Words & Music):/i, '').trim();
      continue;
    }
    if (/^(©|CCLI License|For use solely)/i.test(line)) {
      continue;
    }
    bodyLines.push(lines[i]);
  }

  const sections = parseLyricsToSections(bodyLines.join('\n'));
  return {
    id: makeSongId(),
    title,
    author,
    tags: ['SongSelect'],
    ccli: ccli || undefined,
    sections,
    arrangement: sections.map((s) => s.id),
    defaultTemplateId: 'tpl-lyrics-center',
    updatedAt: Date.now(),
  };
}

/**
 * Parses OpenLyrics XML (.xml) song exports without DOMParser dependency (works in Node & Browser).
 */
export function parseOpenLyricsXml(xml: string, fallbackTitle = 'Imported OpenLyrics'): Song {
  const titleMatch = xml.match(/<title[^>]*>([^<]+)<\/title>/i);
  const authorMatch = xml.match(/<author[^>]*>([^<]+)<\/author>/i);
  const ccliMatch = xml.match(/<ccliNo[^>]*>([^<]+)<\/ccliNo>/i);

  const title = titleMatch ? titleMatch[1].trim() : fallbackTitle;
  const author = authorMatch ? authorMatch[1].trim() : '';
  const ccli = ccliMatch ? ccliMatch[1].trim() : undefined;

  const sections: SongSection[] = [];
  const verseRegex = /<verse\s+name="([^"]+)"[^>]*>([\s\S]*?)<\/verse>/gi;
  let match: RegExpExecArray | null;
  while ((match = verseRegex.exec(xml)) !== null) {
    const rawName = match[1].trim();
    const inner = match[2];
    const label = rawName
      .replace(/^v(\d+)/i, 'Verse $1')
      .replace(/^c(\d*)/i, (_m, n) => (n ? `Chorus ${n}` : 'Chorus'))
      .replace(/^b(\d*)/i, (_m, n) => (n ? `Bridge ${n}` : 'Bridge'));

    const text = inner
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/lines>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .trim();

    if (text) {
      sections.push({
        id: `sec-${sections.length + 1}-${Math.random().toString(36).slice(2, 6)}`,
        label,
        lyrics: text,
      });
    }
  }

  return {
    id: makeSongId(),
    title,
    author,
    tags: ['OpenLyrics'],
    ccli,
    sections,
    arrangement: sections.map((s) => s.id),
    defaultTemplateId: 'tpl-lyrics-center',
    updatedAt: Date.now(),
  };
}

/**
 * Auto-detects ChordPro, OpenLyrics XML, or SongSelect / plain-text format.
 */
export function importSongFromText(raw: string, filename = 'song.txt'): Song {
  const cleanName = filename.replace(/\.[^/.]+$/, '').trim() || 'Imported Song';
  const lower = filename.toLowerCase();
  const trimmed = raw.trim();

  if (lower.endsWith('.xml') || trimmed.startsWith('<?xml') || /<song[\s>]/i.test(trimmed)) {
    return parseOpenLyricsXml(trimmed, cleanName);
  }
  if (
    lower.endsWith('.cho') ||
    lower.endsWith('.chordpro') ||
    lower.endsWith('.chopro') ||
    /\{title:/i.test(trimmed) ||
    /\[[A-G][#b]?m?(?:aj7|7|sus\d?|add\d+)?(?:\/[A-G][#b]?)?\]/.test(trimmed)
  ) {
    return parseChordProSong(trimmed, cleanName);
  }
  return parseSongSelectText(trimmed, cleanName);
}
