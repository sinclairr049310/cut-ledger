// One point on the left per proxy *file*, not per use of it on a timeline.
// The exported classify helper expects a simple bipartite adjacency list.
export function classify(graph) {
  const left = Object.keys(graph).sort();
  const held = new Map();  // asset -> current owner
  const assign = new Map();
  function augment(p, seen, unavailable) {
    if (seen.has(p)) return false;
    seen.add(p);
    for (const a of graph[p]) {
      if (a === unavailable) continue;
      if (!held.has(a) || augment(held.get(a), seen, unavailable)) {
        held.set(a, p);
        assign.set(p, a);
        return true;
      }
    }
    return false;
  }
  for (const p of left) {
    const seen = new Set();
    if (!augment(p, seen)) {
      // No free neighbor on any alternating path. Every asset in this
      // neighborhood is already held by another member of the reached set.
      const proxies = [...seen].sort();
      const assets = [...new Set(proxies.flatMap(q => graph[q]))].sort();
      return { status: 'blocked', conflict: { proxies, assets } };
    }
  }
  const snapshot = () => Object.fromEntries(left.map(p => [p, assign.get(p)]));
  const matching = snapshot();
  let alternate;
  const choices = Object.fromEntries(left.map(p => [p, []]));
  // Reserve each candidate edge. At most one displaced owner needs a new
  // path; it can end at the vacated original OR at an unused spare.
  for (const p of left) {
    for (const a of graph[p]) {
      if (a === matching[p]) {
        choices[p].push(a);
        continue;
      }
      const displaced = held.get(a);
      held.delete(matching[p]);
      held.set(a, p);
      assign.set(p, a);
      if (displaced === undefined || augment(displaced, new Set(), a)) {
        choices[p].push(a);
        alternate ??= snapshot();
      }
      held.clear();
      for (const q of left) {
        held.set(matching[q], q);
        assign.set(q, matching[q]);
      }
    }
  }
  return alternate ? { status: 'ambiguous', choices, matching, alternate }
                   : { status: 'unique', choices, matching };
}

export const DAY = 2589408; // 144 ten-minute cycles of 17,982 frame positions
function need(ok, message) {
  if (!ok) throw new Error(message);
}

export function frame(tc) {
  need(typeof tc === 'string' && tc.length === 11 &&
       /^\d{2}:\d{2}:\d{2};\d{2}$/.test(tc), 'expected HH:MM:SS;FF');
  const [h, m, s, f] = tc.split(/[:;]/).map(Number);
  need(h < 24 && m < 60 && s < 60 && f < 30, 'out-of-range timecode');
  need(!(m % 10 && s === 0 && f < 2), 'skipped DF label: ' + tc);
  const minutes = h * 60 + m;
  return (minutes * 60 + s) * 30 + f - 2 * (minutes - Math.floor(minutes / 10));
}

function fields(row, keys) {
  need(row && typeof row === 'object' && !Array.isArray(row) &&
       Object.keys(row).length === keys.length && keys.every(k => Object.hasOwn(row, k)),
       'expected fields: ' + keys.join(', '));
}

function parse(row, key) {
  fields(row, [key, 'reel', 'start', 'frames']);
  for (const label of [row[key], row.reel]) {
    need(typeof label === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,47}$/.test(label),
         'bad ID or reel tag');
  }
  need(Number.isInteger(row.frames) && row.frames > 0 && row.frames < DAY,
       'frame count must be positive and shorter than one DF day');
  return { ...row, first: frame(row.start) };
}

export function audit(manifest) {
  fields(manifest, ['contract', 'rate', 'mode', 'assets', 'edits']);
  need(manifest.contract === 'one-proxy-per-original', 'unique proxy contract required');
  need(manifest.rate === '30000/1001' && manifest.mode === 'DF', 'only 30000/1001 DF');
  const { assets, edits } = manifest;
  need(Array.isArray(assets) && assets.length >= 1 && assets.length <= 128, 'expected 1..128 assets');
  need(Array.isArray(edits) && edits.length >= 1 && edits.length <= 4096, 'expected 1..4096 edits');
  const originals = assets.map(a => parse(a, 'id'));
  need(new Set(originals.map(a => a.id)).size === originals.length, 'duplicate asset ID');
  const byProxy = new Map();
  for (const edit of edits) {
    const e = parse(edit, 'proxy');
    const rows = byProxy.get(e.proxy) ?? [];
    need(!rows.length || rows[0].reel === e.reel, 'one proxy has inconsistent reel tags');
    rows.push(e);
    byProxy.set(e.proxy, rows);
  }
  need(byProxy.size <= 64, 'batch limit: 64 proxies');
  const offset = (e, a) => (e.first - a.first + DAY) % DAY;
  const candidates = Object.fromEntries([...byProxy].map(([p, rows]) => {
    const ids = originals.filter(a => a.reel === rows[0].reel &&
      rows.every(e => offset(e, a) + e.frames <= a.frames)).map(a => a.id).sort();
    return [p, ids];
  }));
  const decision = classify(candidates);
  // Never promote a plausible witness to an instruction for changing an edit.
  if (decision.status !== 'unique') return { candidates, ...decision };
  const offsets = edits.map(e => {
    const a = originals.find(x => x.id === decision.matching[e.proxy]);
    const start = offset({ first: frame(e.start) }, a);
    return { proxy: e.proxy, asset: a.id, start, endExclusive: start + e.frames };
  });
  return { candidates, ...decision, offsets };
}
