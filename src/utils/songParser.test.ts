import test from 'node:test';
import assert from 'node:assert/strict';
import {
  autoSplitSectionText,
  buildSlidesFromSong,
  parseLyricsToSections,
} from './songParser';
import type { Song } from '../types/presentation';

test('parseLyricsToSections handles explicit bracket headers and blank-line stanzas', () => {
  const raw = `[Verse 1]
Line one of verse
Line two of verse

[Chorus]
Singing hallelujah
Praise the Lord forever

Bridge:
Hold fast to hope`;

  const sections = parseLyricsToSections(raw);
  assert.equal(sections.length, 3);
  assert.equal(sections[0].label, 'Verse 1');
  assert.equal(sections[1].label, 'Chorus');
  assert.equal(sections[2].label, 'Bridge');
  assert.match(sections[0].lyrics, /Line two of verse/);
});

test('autoSplitSectionText splits long stanzas by maxLinesPerSlide', () => {
  const lyrics = 'L1\nL2\nL3\nL4\nL5\nL6';
  const chunks = autoSplitSectionText(lyrics, 2);
  assert.equal(chunks.length, 3);
  assert.equal(chunks[0], 'L1\nL2');
  assert.equal(chunks[2], 'L5\nL6');
});

test('buildSlidesFromSong expands arrangement order with part suffixes', () => {
  const song: Song = {
    id: 'test-song',
    title: 'Test Hymn',
    author: 'Author',
    tags: [],
    sections: [
      { id: 'v1', label: 'Verse 1', lyrics: 'A\nB\nC\nD\nE' },
      { id: 'ch', label: 'Chorus', lyrics: 'X\nY' },
    ],
    arrangement: ['v1', 'ch', 'v1'],
    updatedAt: 0,
  };

  const slides = buildSlidesFromSong(song, { maxLinesPerSlide: 3 });
  assert.equal(slides.length, 5); // v1 (2 parts) + ch (1 part) + v1 (2 parts)
  assert.equal(slides[0].label, 'Verse 1 (1/2)');
  assert.equal(slides[1].label, 'Verse 1 (2/2)');
  assert.equal(slides[2].label, 'Chorus');
  assert.equal(slides[2].text, 'X\nY');
});
