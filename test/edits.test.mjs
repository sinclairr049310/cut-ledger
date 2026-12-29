import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { audit, frame, DAY } from '../src/relink.mjs';

const file = name => new URL('../cases/' + name + '.json', import.meta.url);
const read = name => JSON.parse(readFileSync(file(name), 'utf8'));

test('one frame before midnight rules out one reel for Q and forces the other for P', () => {
  const m = read('midnight');
  const d = audit(m);
  assert.equal(d.status, 'unique');
  assert.deepEqual(d.candidates.P, ['card-A', 'card-B']);
  assert.deepEqual(d.matching, { P: 'card-B', Q: 'card-A' });
  assert.deepEqual(d.offsets.map(r => [r.start, r.endExclusive]), [[0, 3], [10, 12], [5, 6]]);
  m.edits.reverse();
  m.assets.reverse();
  assert.deepEqual(audit(m).matching, d.matching);
  m.edits.unshift(m.edits[0]); // repetition of a cut is not another proxy
  assert.deepEqual(audit(m).matching, d.matching);
});

test('omitting the anchor leaves two consistent worlds; adding a rival anchor leaves none', () => {
  const m = read('midnight');
  m.edits.pop();
  assert.deepEqual(m, read('ambiguous'));
  const d = audit(m);
  assert.equal(d.status, 'ambiguous');
  assert.notDeepEqual(d.matching, d.alternate);
  assert.ok(!('offsets' in d));
  const b = audit(read('blocked'));
  assert.deepEqual(b.conflict, { proxies: ['P', 'Q'], assets: ['card-A'] });
  assert.ok(!('matching' in b) && !('offsets' in b));
});

test('a single-frame overrun and a wrong reel independently eliminate a match', () => {
  const m = read('midnight');
  m.edits[1].frames++;
  assert.deepEqual(audit(m).candidates.Q, []); // each edit fits somewhere; none fits both
  const n = read('midnight');
  n.assets[0].reel = 'r7';
  assert.deepEqual(audit(n).candidates.Q, []);
});

test('whole ten-minute cycle by independent label stepping, plus day wrap', () => {
  let expected = 0;
  const pad = n => String(n).padStart(2, '0');
  for (let m = 0; m < 10; m++) for (let s = 0; s < 60; s++) {
    for (let f = 0; f < 30; f++) {
      const label = '00:' + pad(m) + ':' + pad(s) + ';' + pad(f);
      if (m && !s && f < 2) assert.throws(() => frame(label), /skipped/);
      else assert.equal(frame(label), expected++);
    }
  }
  assert.equal(expected, 17982);
  assert.equal(frame('00:10:00;00'), expected);
  assert.equal(frame('01:00:00;00'), 107892);
  assert.equal(frame('23:59:59;29') + 1, DAY);
});

test('reject ill-defined handoffs instead of normalizing them', () => {
  for (const change of [
    m => { m.contract = 'many-to-one'; }, m => { m.mode = 'NDF'; },
    m => { m.rate = 29.97; }, m => { m.assets[0].id = 'card-B'; },
    m => { m.edits[0].frames = DAY; }, m => { m.edits[0].frames = 0; },
    m => { m.edits[1].reel = 'R8'; }, m => { m.edits[0].speed = 2; },
    m => { m.edits[0].start = '00:00:00:00'; }, m => { m.edits[0].start = '00:00:00;30'; },
    m => { m.edits[0].start = '00:01:00;01'; }, m => { m.assets[0].start = '24:00:00;00'; }
  ]) {
    const m = read('midnight');
    change(m);
    assert.throws(() => audit(m));
  }
});

test('CLI returns distinct exit codes and machine-readable decisions', () => {
  const cli = fileURLToPath(new URL('../src/check.mjs', import.meta.url));
  for (const [name, code, status] of [['midnight', 0, 'unique'], ['ambiguous', 2, 'ambiguous'],
    ['blocked', 3, 'blocked'], ['missing', 1, 'invalid']]) {
    const run = spawnSync(process.execPath, [cli, fileURLToPath(file(name))], { encoding: 'utf8' });
    assert.equal(run.status, code, run.stderr);
    assert.equal(JSON.parse(code === 1 ? run.stderr : run.stdout).status, status);
  }
});
