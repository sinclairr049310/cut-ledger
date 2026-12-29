import assert from 'node:assert/strict';
import test from 'node:test';
import { classify } from '../src/relink.mjs';

// Independent oracle: try every unused neighbor, keeping even the last solution.
function enumerate(graph, left, partial = [], solutions = []) {
  if (partial.length === left.length) {
    solutions.push(partial);
  } else {
    for (const asset of graph[left[partial.length]]) {
      if (!partial.includes(asset)) {
        enumerate(graph, left, [...partial, asset], solutions);
      }
    }
  }
  return solutions;
}

function check(graph) {
  const left = Object.keys(graph);
  const solutions = enumerate(graph, left);
  const result = classify(structuredClone(graph));

  if (!solutions.length) {
    assert.equal(result.status, 'blocked');
    const { proxies, assets } = result.conflict;
    assert.ok(Array.isArray(proxies) && Array.isArray(assets));
    assert.equal(new Set(proxies).size, proxies.length);
    assert.ok(proxies.every(p => left.includes(p)));
    const neighbors = new Set(proxies.flatMap(p => graph[p]));
    assert.deepEqual([...assets].sort(), [...neighbors].sort());
    assert.ok(assets.length < proxies.length, 'Not a Hall violation');
    return;
  }

  assert.equal(result.status, solutions.length === 1 ? 'unique' : 'ambiguous');
  assert.deepEqual(Object.keys(result.choices).sort(), left);
  for (const [i, p] of left.entries()) {
    const expected = new Set(solutions.map(row => row[i]));
    assert.ok(Array.isArray(result.choices[p]));
    assert.deepEqual([...result.choices[p]].sort(), [...expected].sort());
  }
  function witness(mapping) {
    assert.deepEqual(Object.keys(mapping).sort(), left);
    const row = left.map(p => mapping[p]);
    assert.ok(solutions.some(s => s.every((a, i) => a === row[i])), 'Invalid witness');
    return row;
  }
  const first = witness(result.matching);
  if (solutions.length > 1) assert.notDeepEqual(witness(result.alternate), first);
}

test('classify agrees with brute force on all 5,050 small bipartite graphs', () => {
  let count = 0;
  for (let m = 1; m <= 3; m++) {
    for (let n = 1; n <= 4; n++) {
      const assets = Array.from({ length: n }, (_, j) => 'a' + j);
      for (let mask = 0; mask < 2 ** (m * n); mask++) {
        const graph = {};
        for (let i = 0; i < m; i++) {
          graph['p' + i] = assets.filter((_, j) => mask & (1 << (i * n + j)));
        }
        try {
          check(graph);
        } catch (cause) {
          throw new Error(`${m}x${n} mask=${mask}: ${JSON.stringify(graph)}`, { cause });
        }
        count++;
      }
    }
  }
  assert.equal(count, 5050);
});
