# Cut Ledger · Which original owns this edit?

A read-only proxy relink preflight and a five-card Knolo V5 pack. **One frame on proxy Q can settle the identity of proxy P.** The same edit list, with that frame removed, has two valid answers. Giving that frame to both proxies leaves none.

A post-production assistant has two camera originals and two offline proxies. The paths are gone. Both originals carry reel tag R7. The transcode log establishes one proxy per original, but the label clock restarts at midnight. Which mappings are consistent with *every use* of each file?

```text
Source position      24 25 26 27 28 29 | 00 01 02 03 04 05 06 07 08 09 10 11
card-A               == == == == == == | == == == == == ==
card-B                                 | == == == == == == == == == == == ==
cut on P                               | PP PP PP
cut on Q                            QQ |             QQ QQ
                                    ^^  midnight
```

Only A can supply the frame at 23:59:59;29. Q's later use ends *exactly* at the end of A. Therefore Q takes A and P takes B, despite P fitting both. Changing a single cut is enough to change the right question an agent should ask.

## Try it locally

Node 20+ with npm. The solver and the offline visual lab use only Node built-ins. Run from this folder:

```sh
node src/check.mjs cases/midnight.json
node scripts/lab.mjs
```

Open the generated **lab.html**. Toggle the three edit lists, inspect the witness maps and read the relevant card. The viewer uses the supplied synthetic scenes; it does not verify receipts itself.

| Fixture | What changed | Expected action | CLI exit |
| --- | --- | --- | --- |
| [ambiguous](cases/ambiguous.json) | Only post-midnight cuts | Hold. Show two different covers. Ask for a known source ID. | 2 |
| [midnight](cases/midnight.json) | Add one pre-midnight frame on Q | Compare P→B, Q→A and the reported offsets with the actual media. | 0 |
| [blocked](cases/blocked.json) | Add that frame to P as well | Stop. Two proxies compete for one feasible asset. | 3 |
| Invalid manifest | Unsupported rate, skipped label, missing contract, etc. | Reject instead of guessing. | 1 |

## Verify the handoff

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run replay
```

Only dependency installation needs a registry. No model, keys, registry login, media files or remote service at runtime. On Windows use `npm.cmd` if the PowerShell npm shim is disabled.

- **Decision test:** checks the three edit lists, CLI exits, invalid input and all 18,000 nominal labels in a ten-minute cycle (17,982 valid). An independent brute-force oracle enumerates the solutions of all 5,050 bipartite graphs of dimensions 1×1 through 3×4, checking every feasible edge, both witnesses or a shortage certificate.
- **Pack test:** stages exactly the five [cards](cards) in an isolated directory. The box API builds only the files scope, with no default skill or memory roots. Export must report zero findings and zero overrides. The rebuilt image must equal [the supplied image](proof/files.v5) byte for byte. Each recorded bundle goes through the official CLI's verify and cite commands.
- **Relevance test:** even a perfectly valid receipt for “forced relink” is the wrong advice for an ambiguous edit list. All six wrong pairings of three valid bundles and three solver results must be rejected. This checks the route to a card, not the truth of its content.
- **Fresh replay:** starts the local stdio MCP server against the newly built pinned mount, calls `knolo_verify`, searches the actual three phrases, and fetches each object with `knolo_get`. Full card text and returned object IDs must match. Each new receipt is exported, verified and cited. IDs, timings and bundle digests can change. The image pin and retrieved object IDs must not. `npm run replay` leaves the published evidence untouched; `npm run record` intentionally replaces it for a new edition.

### Portable evidence

Built with `@knolo/box@0.1.2`, served by `@knolo/mcp@0.2.4`, verified with `@knolo/cli@6.2.11`. [Pin](proof/pin.json):

```text
sha256     5cdeffb5c11774ec61277f269be399c8b55f8676d7a2c71b255f799b593fed5f
stateRoot  sha256-715fdb02ed8b6216ca57880ad6d1cd06284e9631513eeccb5aa9b7e061b285f7
```

| Exact phrase | Card | Export | Original CLI output |
| --- | --- | --- | --- |
| "forced relink" | [Anchor](cards/03-unique.md) | [bundle](proof/midnight.bundle.json) | [verify](proof/midnight.verify.txt) · [cite](proof/midnight.cite.json) |
| "ambiguous relink" | [Two maps](cards/04-ambiguous.md) | [bundle](proof/ambiguous.bundle.json) | [verify](proof/ambiguous.verify.txt) · [cite](proof/ambiguous.cite.json) |
| "blocked relink" | [Shortage](cards/05-blocked.md) | [bundle](proof/blocked.bundle.json) | [verify](proof/blocked.verify.txt) · [cite](proof/blocked.cite.json) |

To check a single example after install, without running the scripts:

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify proof/midnight.bundle.json --pack proof/files.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite proof/midnight.bundle.json --pack proof/files.v5
```

**What the receipt does not say:** it covers a search over a pinned guide. It does not cover a manifest, a sentence, a real-world file identity, an editorial decision or a visual match. Never conform automatically from a receipt. The checked-in prompts are public phrases; the code does not put a customer manifest in a query.

## Using your own normalized input

Pass a local JSON file to `node src/check.mjs`. Copy the shape in [midnight.json](cases/midnight.json). Use unique JSON keys. This is not an EDL parser.

1. Confirm the [batch contract](cards/01-intake.md) independently. The original inventory must be complete. Each distinct proxy was made from a different original, with unchanged source labels. Not all originals need to have proxies. No split, combined, retimed, discontinuous or mixed-rate media.
2. Declare `contract: "one-proxy-per-original"`, `rate: "30000/1001"` and `mode: "DF"`. Use 1–128 originals and 1–4,096 uses of up to 64 proxies. IDs and exact shared reel tags are case-sensitive ASCII tokens of 1–48 characters, starting with a letter or digit; dot, dash and underscore are also allowed thereafter. Do not trim a camera tag to force a match.
3. Each asset has `id, reel, start, frames`. Each edit has `proxy, reel, start, frames`. Give source labels as HH:MM:SS;FF, and positive whole frame counts strictly shorter than one [label cycle](cards/02-clock.md). Multiple edits may name one proxy. Offsets are zero-based, half-open and follow input edit order.
4. Keep the originals and the manifest local. The CLI reads only the specified JSON and writes a report to stdout or a validation error to stderr. Check the transcode log and pictures before relinking. A feasible assignment remains conditional on the supplied data.

### Why a global check?

[relink.mjs](src/relink.mjs) intersects eligible files across **all** cuts of each proxy, then finds a left-covering matching with augmenting paths. If an augmentation fails, the reached proxies and their full neighborhood certify the shortfall. If it succeeds, the solver reserves each alternative edge in turn and tries to rehouse its displaced owner. This also handles paths ending at an unused original, not just swaps. It reports all supported choices, not a factorial list of maps. Individual choices cannot in general be combined independently.

Clock background: [Apple, Timecode Media Handlers](https://developer.apple.com/library/archive/documentation/QuickTime/RM/MediaTypesAndHandlers/MHFundamentals/E-Chapter%20copy%205/5TimecodeMediaHandle.html) and [Avid, Supporting Applications Guide, p. 62](https://resources.avid.com/SupportFiles/attach/Supporting_Applications_Guide.pdf#page=62). These explain the labeling convention. The relink contract is specific to this example, not an industry-wide assumption.

## License and provenance

[Apache-2.0](LICENSE) for the original cards, synthetic manifests, image, demo, source and recorded examples. OpenAI Codex generated and tested this work for a human entrant in [Knolo Challenge #294, Lane 3](https://github.com/HiveForensics-AI/knolo-core/issues/294). No production footage, client data or personal transcripts were used. Knolo packages are installed separately under their respective licenses.
