import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync, statSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { test } from 'node:test';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'server-only') return { url: 'data:text/javascript,', shortCircuit: true };
    if (context.parentURL?.includes('node_modules')) return next(specifier, context);
    const base = specifier.startsWith('@/') ? path.join(root, specifier.slice(2)) : specifier.startsWith('.') && context.parentURL?.startsWith('file:') ? path.join(path.dirname(fileURLToPath(context.parentURL)), specifier) : null;
    if (base && !existsSync(base)) for (const end of ['.ts', '.tsx', '/index.ts']) if (existsSync(base + end)) return next(pathToFileURL(base + end).href, context);
    return next(base ? pathToFileURL(base).href : specifier, context);
  },
});

const folder = await mkdtemp(path.join(tmpdir(), 'my-school-keys-'));
const previous = process.env.MY_SCHOOL_DATA;
process.env.MY_SCHOOL_DATA = folder;
const { savedKey, savedKeyNames, saveKey } = await import('../lib/server/keys.ts');
const { textModel } = await import('../lib/ai/providers.ts');

test.after(async () => {
  if (previous === undefined) delete process.env.MY_SCHOOL_DATA; else process.env.MY_SCHOOL_DATA = previous;
  await rm(folder, { recursive: true, force: true });
});

test('a Settings key is kept in a private file and can be resolved later', async () => {
  await saveKey('text:inferway', 'inferway_test_secret');
  assert.equal(savedKey('text:inferway'), 'inferway_test_secret');
  assert.deepEqual(savedKeyNames(), ['text:inferway']);
  const file = path.join(folder, 'private', 'ai-keys.json');
  assert.equal(statSync(path.dirname(file)).mode & 0o777, 0o700);
  assert.equal(statSync(file).mode & 0o777, 0o600);
  const config = textModel({ provider: 'inferway', service: 'text', key: '', baseUrl: '', model: '' });
  assert.equal(config?.key, 'inferway_test_secret');
  assert.equal(config?.provider, 'inferway');
});

test('removing a saved key also removes its server reference', async () => {
  await saveKey('text:inferway', '');
  assert.equal(savedKey('text:inferway'), '');
  assert.deepEqual(savedKeyNames(), []);
  assert.equal(textModel({ provider: 'inferway', service: 'text', key: '', baseUrl: '', model: '' }), null);
});

test('without a persistent folder the browser fallback is reported', async () => {
  delete process.env.MY_SCHOOL_DATA;
  assert.deepEqual(savedKeyNames(), []);
  await assert.rejects(saveKey('text:inferway', 'not-saved'), /persistent key storage/);
});
