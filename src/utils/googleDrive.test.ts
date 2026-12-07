import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDriveListQuery,
  buildMultipartBody,
  categorizeDriveFile,
  escapeDriveQuery,
} from './googleDrive.ts';

test('escapeDriveQuery escapes backslashes and single quotes safely', () => {
  assert.equal(escapeDriveQuery("Pastor's Notes\\Sunday"), "Pastor\\'s Notes\\\\Sunday");
});

test('categorizeDriveFile classifies services, songs, media, and folders', () => {
  assert.equal(
    categorizeDriveFile({
      name: 'PriestPresent Services',
      mimeType: 'application/vnd.google-apps.folder',
    }),
    'folder'
  );
  assert.equal(
    categorizeDriveFile({
      name: 'Sunday Morning.priestpresent.json',
      mimeType: 'application/json',
    }),
    'service'
  );
  assert.equal(
    categorizeDriveFile({
      name: 'Way Maker.cho',
      mimeType: 'text/plain',
    }),
    'song'
  );
  assert.equal(
    categorizeDriveFile({
      name: 'sanctuary-loop.mp4',
      mimeType: 'video/mp4',
    }),
    'media'
  );
});

test('buildDriveListQuery composes folder, search, and category clauses safely', () => {
  const q = buildDriveListQuery('songs', "O'Lord", 'folder123');
  assert.match(q, /trashed = false/);
  assert.match(q, /'folder123' in parents/);
  assert.match(q, /name contains 'O\\'Lord'/);
  assert.match(q, /\.cho/);
});

test('buildMultipartBody formats JSON metadata and content with boundary', () => {
  const body = buildMultipartBody(
    { name: 'Sunday.json', mimeType: 'application/json' },
    '{"hello":true}',
    'application/json',
    'b_123'
  );
  assert.ok(body.includes('--b_123\r\n'));
  assert.ok(body.includes('"name":"Sunday.json"'));
  assert.ok(body.includes('{"hello":true}'));
  assert.ok(body.endsWith('--b_123--'));
});
