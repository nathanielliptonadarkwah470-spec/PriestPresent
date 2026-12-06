import test from 'node:test';
import assert from 'node:assert/strict';
import {
  importSongFromText,
  parseChordProSong,
  parseOpenLyricsXml,
  parseSongSelectText,
} from './songImporters';

test('parseChordProSong strips congregation chords and preserves stageChords', () => {
  const chordPro = `{title: Blessed Assurance}
{artist: Fanny Crosby}
{ccli: 22324}
{comment: Verse 1}
[D]Blessed assurance, [G]Jesus is [D]mine
Oh what a [Bm]foretaste of [A]glory divine

{start_of_chorus}
[D]This is my story, [G]this is my [D]song
{end_of_chorus}`;

  const song = parseChordProSong(chordPro);
  assert.equal(song.title, 'Blessed Assurance');
  assert.equal(song.author, 'Fanny Crosby');
  assert.equal(song.ccli, '22324');
  assert.equal(song.sections.length, 2);
  assert.equal(song.sections[0].label, 'Verse 1');
  assert.equal(
    song.sections[0].lyrics,
    'Blessed assurance, Jesus is mine\nOh what a foretaste of glory divine'
  );
  assert.match(song.sections[0].stageChords ?? '', /\[D\]Blessed/);
  assert.equal(song.sections[1].label, 'Chorus');
});

test('parseSongSelectText extracts metadata and stanzas', () => {
  const txt = `Come Thou Fount
By: Robert Robinson
CCLI Song # 108389

Verse 1
Come Thou fount of every blessing
Tune my heart to sing Thy grace

Chorus
Here I raise my Ebenezer`;

  const song = parseSongSelectText(txt);
  assert.equal(song.title, 'Come Thou Fount');
  assert.equal(song.author, 'Robert Robinson');
  assert.equal(song.ccli, '108389');
  assert.equal(song.sections.length, 2);
});

test('parseOpenLyricsXml extracts verses and title', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<song><properties><titles><title>Doxology</title></titles><authors><author>Thomas Ken</author></authors></properties>
<lyrics><verse name="v1"><lines>Praise God from whom<br/>all blessings flow</lines></verse></lyrics></song>`;

  const song = parseOpenLyricsXml(xml);
  assert.equal(song.title, 'Doxology');
  assert.equal(song.author, 'Thomas Ken');
  assert.equal(song.sections.length, 1);
  assert.equal(song.sections[0].label, 'Verse 1');
  assert.match(song.sections[0].lyrics, /Praise God from whom\nall blessings flow/);
});

test('importSongFromText auto-detects ChordPro and XML', () => {
  const autoXml = importSongFromText('<song><properties><titles><title>Test</title></titles></properties><lyrics><verse name="c1"><lines>Amen</lines></verse></lyrics></song>', 'dox.xml');
  assert.equal(autoXml.title, 'Test');
  assert.equal(autoXml.sections[0].label, 'Chorus 1');
});
