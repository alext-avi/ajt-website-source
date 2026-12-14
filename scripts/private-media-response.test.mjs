import { test } from 'node:test';
import assert from 'node:assert/strict';
import { privateMediaResponse } from '../mcp/media-bytes.mjs';

const bytes = Buffer.from('0123456789');
const respond = (range, method = 'GET') =>
  privateMediaResponse(
    bytes,
    'video/mp4',
    new Request('http://127.0.0.1/media/test.mp4', {
      method,
      headers: range ? { Range: range } : {},
    }),
  );

test('private preview supports full, HEAD and Safari byte-range reads without caching', async () => {
  for (const [range, status, expected, contentRange] of [
    [undefined, 200, '0123456789', null],
    ['bytes=0-1', 206, '01', 'bytes 0-1/10'],
    ['bytes=7-', 206, '789', 'bytes 7-9/10'],
    ['bytes=-3', 206, '789', 'bytes 7-9/10'],
    ['bytes=8-99', 206, '89', 'bytes 8-9/10'],
  ]) {
    const result = respond(range);
    assert.equal(result.status, status);
    assert.equal(result.headers.get('content-range'), contentRange);
    assert.equal(result.headers.get('content-length'), String(expected.length));
    assert.equal(result.headers.get('accept-ranges'), 'bytes');
    assert.equal(result.headers.get('cache-control'), 'no-store');
    assert.equal(
      result.headers.get('content-security-policy'),
      "default-src 'none'; sandbox",
    );
    assert.equal(await result.text(), expected);
  }
  const head = respond(undefined, 'HEAD');
  assert.equal(head.headers.get('content-length'), '10');
  assert.equal(await head.text(), '');
});

test('invalid private media ranges return an empty 416 without exposing extra bytes', async () => {
  for (const range of [
    'bytes=10-',
    'bytes=7-2',
    'bytes=-0',
    'bytes=-',
    'bytes=0-1,4-5',
    'bytes=99999999999999999999-',
    'items=0-1',
  ]) {
    const result = respond(range);
    assert.equal(result.status, 416, range);
    assert.equal(result.headers.get('content-range'), 'bytes */10');
    assert.equal(result.headers.get('content-length'), '0');
    assert.equal(result.headers.get('cache-control'), 'no-store');
    assert.equal(await result.text(), '');
  }
});
