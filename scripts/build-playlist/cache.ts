import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * JSON cache for expensive API calls. Entries are permanent unless maxAgeMs is
 * given; then older ones (or ones with no timestamp) are fetched again.
 * Failures are not cached.
 */
export async function cached<T>(
  key: string,
  fn: () => Promise<T>,
  dir = 'curation/cache',
  { maxAgeMs = Infinity, now = Date.now() }: { maxAgeMs?: number; now?: number } = {},
): Promise<T> {
  const file = join(dir, `${createHash('sha1').update(key).digest('hex')}.json`);
  try {
    // Wrapped so that null/undefined results are distinguishable from a miss.
    const entry = JSON.parse(readFileSync(file, 'utf8')) as { key: string; value: T; savedAt?: number };
    if (maxAgeMs === Infinity || now - (entry.savedAt ?? -Infinity) < maxAgeMs) return entry.value;
  } catch {
    // miss
  }
  const value = await fn();
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, JSON.stringify({ key, savedAt: now, value }));
  return value;
}
