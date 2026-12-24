import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { cached } from '../../scripts/build-playlist/cache';

const tempDir = () => mkdtempSync(join(tmpdir(), 'fuzzy-cache-'));

test('second call with the same key is served from disk', async () => {
  const dir = tempDir();
  let calls = 0;
  const fn = async () => ({ n: ++calls });
  expect(await cached('k', fn, dir)).toEqual({ n: 1 });
  expect(await cached('k', fn, dir)).toEqual({ n: 1 });
  expect(calls).toBe(1);
  expect(readdirSync(dir)).toHaveLength(1);
});

test('different keys do not collide', async () => {
  const dir = tempDir();
  expect(await cached('a', async () => 'A', dir)).toBe('A');
  expect(await cached('b', async () => 'B', dir)).toBe('B');
});

test('null and undefined results are cached too', async () => {
  const dir = tempDir();
  let calls = 0;
  await cached('none', async () => { calls++; return undefined; }, dir);
  expect(await cached('none', async () => { calls++; return undefined; }, dir)).toBeUndefined();
  await cached('null', async () => { calls++; return null; }, dir);
  expect(await cached('null', async () => { calls++; return null; }, dir)).toBeNull();
  expect(calls).toBe(2);
});

test('a failing fn caches nothing', async () => {
  const dir = tempDir();
  await expect(cached('bad', async () => { throw new Error('quota'); }, dir)).rejects.toThrow('quota');
  expect(await cached('bad', async () => 'ok', dir)).toBe('ok');
});

test('with maxAgeMs, entries are reused until they expire', async () => {
  const dir = tempDir();
  let calls = 0;
  const fn = async () => ++calls;
  const at = (now: number) => cached('k', fn, dir, { maxAgeMs: 1000, now });
  expect(await at(5000)).toBe(1);
  expect(await at(5999)).toBe(1);
  expect(await at(6000)).toBe(2);
});

test('with maxAgeMs, an entry saved without a timestamp counts as expired', async () => {
  const dir = tempDir();
  await cached('k', async () => 'old', dir);
  const file = join(dir, readdirSync(dir)[0]);
  const { savedAt: _s, ...legacy } = JSON.parse(readFileSync(file, 'utf8'));
  writeFileSync(file, JSON.stringify(legacy));
  expect(await cached('k', async () => 'new', dir)).toBe('old');
  expect(await cached('k', async () => 'new', dir, { maxAgeMs: 1000 })).toBe('new');
});
