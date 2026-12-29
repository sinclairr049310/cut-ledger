// A local use constraint, *not* a replacement for knolo receipt verify.
// Never pass a user-asserted "ok" here: use the CLI result for this exact file.
import assert from 'node:assert/strict';

const queries = new Map([
  ['unique', '"forced relink"'],
  ['ambiguous', '"ambiguous relink"'],
  ['blocked', '"blocked relink"']
]);

export function checkRelevance(report, bundle, verified) {
  assert.equal(verified.ok, true);
  assert.equal(verified.decision, 'allow');
  assert.equal(verified.integrity, 'record-and-replay');
  const r = bundle.receipt;
  assert.equal(verified.receiptId, r.receiptId);
  assert.equal(verified.stateRoot, r.stateRoot);
  assert.ok(queries.has(report.status), 'unsupported result');
  assert.equal(r.query, queries.get(report.status), 'wrong playbook for this decision');
  assert.equal(r.match, 'all');
  assert.equal(r.hitCount, 1);
  assert.equal(r.returned.length, 1);
  return r.returned[0].objectId;
}
