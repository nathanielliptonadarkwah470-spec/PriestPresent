import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAutoFitFontSize,
  countRevealUnits,
  tokenizeForReveal,
} from './revealEngine';

test('countRevealUnits counts lines, words, and letters accurately', () => {
  const text = 'Grace and peace\nTo you';
  assert.equal(countRevealUnits(text, 'line'), 2);
  assert.equal(countRevealUnits(text, 'word'), 5);
  assert.equal(countRevealUnits(text, 'letter'), 21);
});

test('tokenizeForReveal marks only revealed units visible', () => {
  const tokens = tokenizeForReveal('One Two\nThree', 'word', 2);
  const words = tokens.filter((t) => t.unitIndex >= 0);
  assert.equal(words.length, 3);
  assert.equal(words[0].visible, true);
  assert.equal(words[1].visible, true);
  assert.equal(words[2].visible, false);
});

test('computeAutoFitFontSize shrinks overly dense text without collapsing below minimum', () => {
  const shortSize = computeAutoFitFontSize(64, 'Amazing grace', 84, 68);
  assert.equal(shortSize, 64);

  const longPassage = Array(8).fill('For God so loved the world that he gave his only begotten Son').join('\n');
  const shrunkSize = computeAutoFitFontSize(64, longPassage, 80, 60);
  assert.ok(shrunkSize < 64 && shrunkSize >= 24);
});
