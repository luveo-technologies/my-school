import assert from 'node:assert/strict';
import { test } from 'node:test';
import { limitedText } from '../lib/http.ts';

test('A text response is returned when it is inside the byte limit', async () => {
  const response = new Response('{"ok":true}', { headers: { 'content-type': 'application/json' } });
  assert.equal(await limitedText(response, 100, 'Test response'), '{"ok":true}');
});

test('A stream is stopped as soon as it crosses the byte limit', async () => {
  const encoder = new TextEncoder();
  let cancelled = false;
  let pull = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      pull += 1;
      controller.enqueue(encoder.encode(pull === 1 ? 'x'.repeat(100) : 'y'.repeat(100)));
    },
    cancel() { cancelled = true; },
  });
  await assert.rejects(() => limitedText(new Response(stream), 150, 'Test response'), /too large/);
  assert.equal(cancelled, true);
});

test('A declared oversized response is rejected before reading its body', async () => {
  let bodyRead = false;
  const response = {
    headers: new Headers({ 'content-length': '1000' }),
    get body() { bodyRead = true; return null; },
  } as unknown as Response;
  await assert.rejects(() => limitedText(response, 100, 'Test response'), /too large/);
  assert.equal(bodyRead, false);
});
