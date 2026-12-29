// Everything derived from the fixed list below, never a workstation config.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, copyFileSync } from 'node:fs';
import { buildBox, exportBox } from '@knolo/box';
import { audit } from '../src/relink.mjs';
import { checkRelevance } from '../src/route.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const saved = join(root, 'proof');
const mode = process.argv[2];
assert.ok(['verify', 'record', 'replay'].includes(mode), 'use verify, record or replay');
const work = mkdtempSync(join(root, '.work-'));
const staging = join(work, 'source');
const out = join(work, 'box');
const release = join(work, 'release');
const image = join(release, 'files.v5');
const configFile = join(out, 'knolo-mcp-shared.json');
const tools = join(root, 'node_modules', '@knolo');
const read = p => readFileSync(p, 'utf8');
const json = p => JSON.parse(read(p));
const put = (p, data) => writeFileSync(p, JSON.stringify(data, null, 2) + '\n');
const cards = ['01-intake','02-clock','03-unique','04-ambiguous','05-blocked'];
const scenarios = [
  ['midnight',  'unique',    'forced relink',    cards[2]],
  ['ambiguous', 'ambiguous', 'ambiguous relink', cards[3]],
  ['blocked',   'blocked',   'blocked relink',   cards[4]],
];

async function pack() {
  const sources = join(staging, 'cards');
  mkdirSync(sources, { recursive: true });
  for (const id of cards) {
    const name = id + '.md';
    writeFileSync(join(sources, name), read(join(root, 'cards', name)).replace(/\r\n/g, '\n'));
  }
  const config = {
    output: out, grokHome: staging, agents: ['editor'], agentId: 'editor', sessionId: 'cut-ledger',
    scopes: { files: { roots: [sources] }, skills: { roots: [] },
              memory: { roots: [] }, transcripts: { roots: [] } }
  };
  const { scopes, skipped } = await buildBox(config);
  assert.deepEqual(Object.keys(scopes), ['files']);
  assert.deepEqual(skipped, []);
  const report = await exportBox({ config, out: release, license: 'Apache-2.0', scopes: ['files'] });
  assert.equal(report.ok, true);
  assert.deepEqual(report.findings, []);
  assert.deepEqual(report.overrides, []);
  assert.equal(report.images[0].chunks, cards.length);
  const { sha256, stateRoot } = scopes.files;
  put(join(release, 'pin.json'), { sha256, stateRoot });
  return { sha256, stateRoot };
}

function receipt(...args) {
  return execFileSync(process.execPath,
    [join(tools, 'cli/bin/knolo.mjs'), 'receipt', ...args],
    { cwd: work, encoding: 'utf8', timeout: 20000, windowsHide: true });
}

// A single in-flight request at a time. No remote server or model.
async function usingMount(fn) {
  const server = spawn(process.execPath,
    [join(tools, 'mcp/bin/knolo-mcp.mjs'), '--config', configFile],
    { cwd: work, stdio: ['pipe','pipe','inherit'], windowsHide: true });
  const closed = once(server, 'close');
  const lines = createInterface({ input: server.stdout })[Symbol.asyncIterator]();
  let id = 0;
  function send(msg) {
    server.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...msg }) + '\n');
  }
  async function ask(method, params) {
    send({ id: ++id, method, params });
    for (;;) {
      const line = await lines.next();
      assert.ok(!line.done, 'MCP ended during ' + method);
      const message = JSON.parse(line.value);
      if (message.id !== id) continue;
      assert.ok(!message.error, JSON.stringify(message.error));
      return message.result;
    }
  }
  const timer = setTimeout(() => server.kill(), 60000);
  try {
    await ask('initialize', { protocolVersion: '2025-06-18', capabilities: {},
      clientInfo: { name: 'cut-ledger', version: '1.0.0' } });
    send({ method: 'notifications/initialized' });
    await fn(async (name, args) => {
      const result = await ask('tools/call', { name, arguments: args });
      assert.ok(!result.isError, result.content?.[0]?.text);
      return result.structuredContent;
    });
  } finally {
    server.stdin.end();
    const [code] = await closed;
    clearTimeout(timer);
    assert.equal(code, 0, 'MCP did not shut down cleanly');
  }
}

function verifyPair(dir, key) {
  const bundle = join(dir, key + '.bundle.json');
  const args = [bundle, '--pack', join(dir, 'files.v5')];
  const verification = receipt('verify', ...args);
  const citation = receipt('cite', ...args);
  return { verification, citation };
}

async function record(pin) {
  await usingMount(async call => {
    const { results } = await call('knolo_verify', { imageId: 'files' });
    assert.equal(results.length, 1);
    assert.equal(results[0].valid, true);
    assert.equal(results[0].stateRoot, pin.stateRoot);
    for (const [name, status, query, card] of scenarios) {
      const report = audit(json(join(root, 'cases', name + '.json')));
      assert.equal(report.status, status);
      const result = await call('knolo_search', { query: '"' + query + '"', imageIds: ['files'] });
      assert.equal(result.hits.length, 1, JSON.stringify(result));
      const hit = result.hits[0];
      assert.ok(hit.excerpt.includes(card), hit.excerpt);
      assert.equal(hit.receiptId, result.receipts[0].receiptId);
      assert.equal(hit.stateRoot, pin.stateRoot);
      const chunk = await call('knolo_get', { imageId: 'files', objectId: hit.objectId,
        stateRoot: hit.stateRoot });
      assert.ok(chunk.content.includes(read(join(root, 'cards', card + '.md')).replace(/\r\n/g, '\n').trim()));
      if (mode === 'replay') {
        const frozen = json(join(saved, name + '.bundle.json'));
        assert.equal(hit.objectId, frozen.receipt.returned[0].objectId);
      }
      const bundle = join(release, name + '.bundle.json');
      receipt('export', hit.receiptId, '--config', configFile, '--out', bundle);
      const { verification, citation } = verifyPair(release, name);
      checkRelevance(report, json(bundle), JSON.parse(verification));
      writeFileSync(join(release, name + '.verify.txt'), verification);
      writeFileSync(join(release, name + '.cite.json'), citation);
      console.log(name, report.status, '->', card, hit.receiptId);
    }
  });
}

function verifySaved(pin) {
  assert.deepEqual(json(join(saved, 'pin.json')), pin);
  assert.deepEqual(readFileSync(image), readFileSync(join(saved, 'files.v5')));
  for (const [name, status] of scenarios) {
    const report = audit(json(join(root, 'cases', name + '.json')));
    assert.equal(report.status, status);
    const { verification, citation } = verifyPair(saved, name);
    const bundle = json(join(saved, name + '.bundle.json'));
    const checked = JSON.parse(verification);
    assert.deepEqual(checked, json(join(saved, name + '.verify.txt')));
    assert.deepEqual(JSON.parse(citation), json(join(saved, name + '.cite.json')));
    checkRelevance(report, bundle, checked);
    for (const [other] of scenarios) {
      if (other === name) continue;
      const different = audit(json(join(root, 'cases', other + '.json')));
      assert.throws(() => checkRelevance(different, bundle, checked), /wrong playbook/);
    }
    console.log(name, 'saved bundle verifies and cite matches');
  }
}

try {
  const pin = await pack();
  console.log(pin);
  if (mode !== 'record') {
    verifySaved(pin);
    console.log('Rejected all six cross-routes with otherwise valid receipts.');
  }
  if (mode !== 'verify') await record(pin);
  if (mode === 'record') {
    mkdirSync(saved, { recursive: true });
    const files = ['files.v5', 'pin.json', ...scenarios.flatMap(([name]) =>
      ['.bundle.json', '.verify.txt', '.cite.json'].map(s => name + s))];
    for (const file of files) copyFileSync(join(release, file), join(saved, file));
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
