import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildScriptureSlides,
  lookupVerses,
  parseScriptureReference,
} from './bibleEngine';
import { BUILTIN_TRANSLATIONS } from '../data/offlineBibles';

const kjv = BUILTIN_TRANSLATIONS.find((t) => t.id === 'KJV')!;
const web = BUILTIN_TRANSLATIONS.find((t) => t.id === 'WEB')!;

test('parseScriptureReference handles ranges and abbreviations', () => {
  const books = Object.keys(kjv.books);
  const single = parseScriptureReference('Jn 3:16', books);
  assert.deepEqual(single, {
    book: 'John',
    chapter: 3,
    startVerse: 16,
    endVerse: 16,
  });

  const range = parseScriptureReference('Psalm 23:1-4', books);
  assert.deepEqual(range, {
    book: 'Psalms',
    chapter: 23,
    startVerse: 1,
    endVerse: 4,
  });
});

test('lookupVerses returns exact verse range and keyword matches', () => {
  const verses = lookupVerses(kjv, 'John 3:16-17');
  assert.equal(verses.length, 2);
  assert.equal(verses[0].verse, 16);
  assert.match(verses[0].text, /so loved the world/i);

  const kw = lookupVerses(kjv, 'shepherd');
  assert.ok(kw.length >= 1);
  assert.equal(kw[0].book, 'Psalms');
});

test('buildScriptureSlides pairs dual translations and splits across slides', () => {
  const verses = lookupVerses(kjv, 'Psalms 23:1-4');
  const slides = buildScriptureSlides(verses, 'KJV', {
    secondaryTranslation: web,
    versesPerSlide: 2,
  });
  assert.equal(slides.length, 2);
  assert.equal(slides[0].label, 'Psalms 23:1-2');
  assert.equal(slides[0].reference, 'Psalms 23:1-2 (KJV / WEB)');
  assert.ok(slides[0].secondaryText?.startsWith('WEB:'));
});
