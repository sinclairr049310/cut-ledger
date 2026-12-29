// Generate a single offline viewer. No template can read an operator's files.
// The forensic checks run in npm test / npm run replay, not in the browser.
import { readFileSync, writeFileSync } from 'node:fs';
import { audit } from '../src/relink.mjs';
import { checkRelevance } from '../src/route.mjs';

const base = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, base), 'utf8');
const json = path => JSON.parse(read(path));
const data = ['ambiguous','midnight','blocked'].map((name, i) => {
  const input = json('cases/' + name + '.json');
  const report = audit(input);
  const bundle = json('proof/' + name + '.bundle.json');
  const id = checkRelevance(report, bundle, json('proof/' + name + '.verify.txt'));
  return { name, report, query: bundle.receipt.query, id, rid: bundle.receipt.receiptId,
    card: read('cards/' + ['04-ambiguous','03-unique','05-blocked'][i] + '.md') };
});
const html = read('scripts/lab.template.html').replace('/*CASES*/', () =>
  JSON.stringify(data).replaceAll('<', '\\u003c'));
writeFileSync(new URL('lab.html', base), html);
console.log('Open lab.html locally. Use npm test for receipt verification.');
