import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('../src', import.meta.url).pathname;
const HEX = /#[0-9a-fA-F]{3,8}\b/;
const RGB = /rgba?\(/;

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : /\.(tsx?|ts)$/.test(name) ? [p] : [];
  });
}

test('ningún color crudo en .tsx/.ts de src', () => {
  const offenders = [];
  for (const file of walk(ROOT)) {
    const src = readFileSync(file, 'utf8');
    for (const line of src.split('\n')) {
      if (HEX.test(line) || RGB.test(line)) offenders.push(`${file.replace(ROOT, 'src')}: ${line.trim()}`);
    }
  }
  assert.deepEqual(offenders, []);
});
