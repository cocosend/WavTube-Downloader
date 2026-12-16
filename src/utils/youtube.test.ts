import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAndCleanYouTubeUrl } from './youtube';

test('cleans tracking params from standard youtube.com links', () => {
  const result = parseAndCleanYouTubeUrl(
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=abcdef12345&drli=1&feature=shared'
  );
  assert.ok(result);
  assert.equal(result.videoId, 'dQw4w9WgXcQ');
  assert.equal(result.cleanUrl, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(result.source, 'youtube');
  assert.equal(result.strippedTracking, true);
  assert.deepEqual(result.removedParams, ['si', 'drli', 'feature']);
});

test('preserves music.youtube.com origin while stripping tracking params', () => {
  const result = parseAndCleanYouTubeUrl(
    'https://music.youtube.com/watch?v=9bZkp7q19f0&si=xyz987&drli=1'
  );
  assert.ok(result);
  assert.equal(result.videoId, '9bZkp7q19f0');
  assert.equal(result.cleanUrl, 'https://music.youtube.com/watch?v=9bZkp7q19f0');
  assert.equal(result.canonicalWatchUrl, 'https://www.youtube.com/watch?v=9bZkp7q19f0');
  assert.equal(result.source, 'youtube-music');
  assert.equal(result.strippedTracking, true);
});

test('normalizes youtu.be short links and shorts links', () => {
  const shortLink = parseAndCleanYouTubeUrl('https://youtu.be/jNQXAC9IVRw?si=test123');
  assert.ok(shortLink);
  assert.equal(shortLink.cleanUrl, 'https://www.youtube.com/watch?v=jNQXAC9IVRw');
  assert.equal(shortLink.strippedTracking, true);

  const shortsLink = parseAndCleanYouTubeUrl('https://www.youtube.com/shorts/jNQXAC9IVRw?si=s1');
  assert.ok(shortsLink);
  assert.equal(shortsLink.cleanUrl, 'https://www.youtube.com/watch?v=jNQXAC9IVRw');
});

test('extracts YouTube URL from pasted share text', () => {
  const result = parseAndCleanYouTubeUrl(
    'Послушай этот трек https://youtu.be/dQw4w9WgXcQ?si=trackme'
  );
  assert.ok(result);
  assert.equal(result.videoId, 'dQw4w9WgXcQ');
  assert.equal(result.cleanUrl, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
});

test('rejects non-YouTube domains and malformed video IDs', () => {
  assert.equal(parseAndCleanYouTubeUrl('https://vimeo.com/123456'), null);
  assert.equal(parseAndCleanYouTubeUrl('https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(parseAndCleanYouTubeUrl('https://www.youtube.com/watch?v=short'), null);
  assert.equal(parseAndCleanYouTubeUrl('javascript:alert(1)'), null);
  assert.equal(parseAndCleanYouTubeUrl(''), null);
});
