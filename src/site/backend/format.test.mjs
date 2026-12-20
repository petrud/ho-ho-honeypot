import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(here, 'format.js'), 'utf8');
const root = {};
new Function('root', src.replace('typeof window !== \'undefined\' ? window : globalThis', 'root'))(root);
const F = root.BACKEND_FORMAT;

test('freshness uses human units and goes offline after two minutes', () => {
  assert.equal(F.humanAge(12000), '12 s ago');
  assert.equal(F.humanAge(180000), '3 min ago');
  assert.equal(F.freshnessText({ now: 20000, updatedAt: 8000, failed: false }), '12 s ago');
  assert.equal(
    F.freshnessText({ now: 200000, updatedAt: 20000, failed: false }),
    'OFFLINE, LAST UPDATE 3 MIN AGO',
  );
  assert.equal(
    F.freshnessText({ now: 200000, updatedAt: 20000, failed: true }),
    'OFFLINE, LAST UPDATE 3 MIN AGO',
  );
  assert.equal(
    F.freshnessText({
      now: 20000,
      updatedAt: 8000,
      failed: false,
      closed: true,
      reopensAt: '2026-12-21T00:00:00.000Z',
    }),
    'CHIMNEY CLOSED FOR THE NIGHT, REOPENS 21 DEC 2026, 00:00 UTC',
  );
});

test('bars stay exact until 60, then switch scale', () => {
  assert.equal(F.barScale(12), 1);
  assert.equal(F.filledSquares(12, 1), 12);
  assert.equal(F.barScale(60), 1);
  assert.equal(F.filledSquares(60, 1), 60);
  assert.equal(F.barScale(61), 10);
  assert.equal(F.filledSquares(61, 10), 6);
    assert.equal(F.scaleLabel(10), 'EACH SQUARE = 10 BOTS, ROUNDED DOWN');
});

test('wild empty stats stay empty and lab is query-gated', () => {
  const empty = F.parseStats({
    source: 'wild',
    tiers: { visitor: { count: 0 }, naughty: { count: 0 }, thief: { count: 0 } },
  });
  assert.equal(empty.empty, true);
  assert.equal(F.labAllowed(''), false);
  assert.equal(F.labAllowed('?lab'), true);
  assert.equal(F.repoVisible(''), false);
  assert.equal(F.repoVisible('#'), false);
  assert.equal(F.repoVisible('https://example.com/repo'), true);
});

test('event rows drop ips, hashes and raw user-agents', () => {
  assert.equal(F.safeEvent({ ip: '1.1.1.1', tier: 'visitor' }), null);
  assert.equal(F.safeEvent({ visitor_hash: 'abc', tier: 'visitor' }), null);
  assert.equal(F.safeEvent({ user_agent: 'GPTBot', tier: 'visitor' }), null);
  const ok = F.safeEvent({ tier: 'visitor', ua_family: 'GPTBot', floor: 4, timestamp: '2026-12-20T12:00:00Z' });
  assert.equal(ok.family, 'GPTBot');
  assert.equal(F.familyLabel(ok), 'self-identified as GPTBot');
});

test('generated excerpts keep real bait and lure text and omit secrets', () => {
  const excerpts = readFileSync(join(here, 'excerpts.js'), 'utf8');
  const robots = readFileSync(join(here, '../robots.txt'), 'utf8').replace(/\n$/, '');
  const llms = readFileSync(join(here, '../llms.txt'), 'utf8').replace(/\n$/, '');
  assert.match(excerpts, /Rudolph/);
  assert.equal(excerpts.includes('HASH_SALT'), false);
  assert.equal(excerpts.includes('KEY_FLOOR'), false);
  const parsed = JSON.parse(excerpts.replace(/^[\s\S]*window\.BACKEND_EXCERPTS = /, '').replace(/;\s*$/, ''));
  assert.equal(parsed.robots.lines.map((l) => l.s).join('\n'), robots);
  assert.equal(parsed.llms.lines.map((l) => l.s).join('\n'), llms);
  assert.match(parsed.html.file, /chimney\/1/);
  assert.match(parsed.robots.commit, /^[0-9a-f]+$/);
  const key = parsed.key.lines.map((l) => l.s).join('\n');
  assert.match(key, /distinct\.size >= minDescentFloors/);
  assert.match(key, /SANTA-KEY-/);
});
