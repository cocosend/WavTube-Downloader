import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildYtDlpCommand,
  normalizeApiUrl,
  parseContentDispositionFilename,
  sanitizeFileName,
} from './download';

test('parses RFC 5987 UTF-8 filename* from Content-Disposition header', () => {
  const header =
    "attachment; filename=\"fallback.wav\"; filename*=UTF-8''%D0%9C%D0%BE%D0%B9%20%D0%A2%D1%80%D0%B5%D0%BA%202026.wav";
  assert.equal(parseContentDispositionFilename(header, 'default'), 'Мой Трек 2026.wav');
});

test('falls back to standard filename and fallback title when filename* is absent', () => {
  assert.equal(
    parseContentDispositionFilename('attachment; filename="Night Drive.wav"', 'default'),
    'Night Drive.wav'
  );
  assert.equal(
    parseContentDispositionFilename('attachment; filename=track_01', 'default'),
    'track_01.wav'
  );
  assert.equal(parseContentDispositionFilename(null, 'Кино - Группа крови'), 'Кино - Группа крови.wav');
});

test('sanitizes unsafe path characters in filenames', () => {
  assert.equal(sanitizeFileName('Artist / Track: "Live"?.wav'), 'Artist _ Track_ _Live_.wav');
});

test('builds exact yt-dlp command for clean URL', () => {
  const cmd = buildYtDlpCommand('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(
    cmd,
    'yt-dlp -x --audio-format wav -o "%(title)s.%(ext)s" "https://www.youtube.com/watch?v=dQw4w9WgXcQ"'
  );
});

test('normalizes backend API URLs safely', () => {
  assert.equal(normalizeApiUrl('https://api.example.com///'), 'https://api.example.com');
  assert.equal(normalizeApiUrl('http://localhost:3001/'), 'http://localhost:3001');
  assert.equal(normalizeApiUrl('api.example.com/wav/'), 'https://api.example.com/wav');
  assert.equal(normalizeApiUrl('javascript:alert(1)'), '');
  assert.equal(normalizeApiUrl('   '), '');
});
