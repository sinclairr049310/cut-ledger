import { readFileSync } from 'node:fs';
import { audit } from './relink.mjs';

try {
  if (process.argv.length !== 3) throw new Error('usage: node src/check.mjs manifest.json');
  const result = audit(JSON.parse(readFileSync(process.argv[2], 'utf8')));
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = { unique: 0, ambiguous: 2, blocked: 3 }[result.status];
} catch (error) {
  const reason = error.code ? 'manifest not readable' :
    error instanceof SyntaxError ? 'invalid JSON' : error.message;
  console.error(JSON.stringify({ status: 'invalid', reason }));
  process.exitCode = 1;
}
