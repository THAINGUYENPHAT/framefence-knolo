# FrameFence — a pinned rule pack for reviewing captions after timeline edits

**V5 supplement to the existing FrameFence Lane 3 entry in Knolo Challenge #294.** The pinned V4 remains unchanged. The human entrant explicitly approved public release and submission of V5 under Apache-2.0 (see LICENSE) on 1 January 2027. All caption examples and rule text are original and fictional. An OpenAI AI assistant authored and tested the candidate. No claim of independent human code review is made.

## New in V5: check the actual handoff, not just the receipts

**[Open the three-case offline handoff lab](handoff-lab/index.html)** after downloading the checkout. No account or dependency installation is needed to read the recorded demonstration.

| Synthetic case | Timing alone | Produced verdict | Second-reader result |
|---|---|---|---|
| Correct export | PASS | EXACT_MATCH_ONLY | Consistent; four exact comparisons |
| Deleted text substituted | PASS | MISMATCH | Consistent; three of four matches |
| Same wrong export + copied clean verdict + updated digest | PASS | EXACT_MATCH_ONLY (forged) | **Rejected by recomputation** |

All use the same pinned Knowledge Image. In case three the wrong export's rule receipts are byte-identical to case two. The copied good audit's input hash is updated and its expected rule pointers match the wrong report. Valid Knolo retrieval is necessary but insufficient to substantiate the caption verdict.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run demo:handoff -- new-lab
npm run handoff -- examples/vi/source.srt examples/vi/edits.json examples/vi/export-good.srt handoff-lab/clean
# Expected exit 3: a consistent audit reporting a mismatch
npm run handoff -- examples/vi/source.srt examples/vi/edits.json examples/vi/export-bad.srt handoff-lab/wrong
# Expected exit 1: the claimed good verdict is false for those inputs
npm run handoff -- examples/vi/source.srt examples/vi/edits.json examples/vi/export-bad.srt handoff-lab/tampered
```

The read-only second reader checks independently supplied source, edit map and export bytes, re-verifies all four rule bundles using the pinned Knolo CLI, compares exported verify/cite sidecars with fresh CLI output, recomputes both JSON reports from the supplied inputs and compares regenerated HTML with the handed-off display. It trusts neither the producer's verdict nor its hash labels alone. It does **not** attest that the producer actually ran a fresh MCP retrieval, authenticate the originating media, prove the words spoken, or provide publication permission. Use independently held input files: a self-sourced replacement of *all* files is not detectable without an external trusted reference.

Exit 0 = consistent handoff with exact comparable cues only; 3 = consistent handoff requiring review or reporting mismatch; 1 = inconsistent/invalid evidence or inputs; 2 = usage error. **Empty or all-dropped inputs cannot produce a vacuous EXACT_MATCH_ONLY verdict.** Reports may contain private captions; keep them local.

## Why this pack?

Cut 2 seconds from the middle of a video and speed up the final segment; now the old subtitles no longer line up. A naïve offset can copy a whole sentence across a missing part of the recording. FrameFence uses a small reusable, content-addressed rule set to distinguish safe timestamp calculation from cases that need a reviewer to check the words. It is an offline decision helper, not a subtitle editor, transcription generator or publication tool. The reference review command reads ordinary UTF-8 SubRip and an explicit JSON edit map and creates a local, human-readable HTML review and a machine-readable JSON report with per-cue pinned rule receipts.

Four independently retrievable rules:
- FF-CLOCK: explicit coordinate system, exact integer rational retiming;
- FF-CUT: do not invent or duplicate words after deleting part of a cue;
- FF-DURATION: output-boundary, duration and overlap checks for an example profile;
- FF-EXPORT: separation between integrity, linguistic accuracy and permission to release.

The reference implementation applies these rules to a normalized JSON edit map plus a strict UTF-8 SubRip input (not EDL parsing). It supports one non-overlapping, positive-speed, piecewise timeline; overlapping/repeated source ranges, variable speed ramps, uncertain frame clocks, and proposed content rewrites are deliberately out of scope.

## One-minute reviewer proof: identical timing, wrong source text

Open [A/B reviewer report](example-ab/ab-audit.html) locally from the downloaded checkout. This original synthetic Vietnamese example models a short educational video: retain two source windows, speed the second to 2×, delete a recorded take. Both exports contain four identical valid cue intervals (500–7000ms and no overlap). The incorrect one substitutes an exact string present in the deleted take at **2400–3000 ms**. The file-only timing check passes both. The source-aware check flags the exact interval and expected vs actual strings; corrected export matches all four. No claim is made about the audio or meaning. The actual source review has four PASS cues and one DROP; it uses the same pinned rules and newly retrieved caller-redacted receipts.

Reproduce without a model or account:
```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run demo:ab -- my-ab-review
```
Open `my-ab-review/ab-audit.html` or inspect its JSON and sibling rule receipts. The result is produced by the actual parser, edit planner, local MCP retrieval, CLI verification and independent exact comparison rather than a hand-authored verdict.

Audit an actual exported SRT against a known source and explicit edit map (new output directory):
```sh
npm run audit -- examples/vi/source.srt examples/vi/edits.json examples/vi/export-bad.srt my-export-audit --fresh
```
Exit 0 is exact timing/text match on deterministic cues only, exit 3 means mismatch or unresolved cues (the review artifacts still exist), exit 1 is input or proof failure, exit 2 is usage error. Cue IDs can be renumbered: comparison uses exact destination intervals. Missing, duplicate, unmatched or changed cues are reported; a string matching a deleted cue is a text match, not proof of its audio origin. An unresolved cut-crossing cue remains REVIEW rather than being clipped/duplicated automatically. No fuzzy/semantic inference, implicit approval or final export. Output reports can contain supplied source and export captions: keep them private unless authorized. 

## Review in 60 seconds

Open [the precomputed offline example](example-review/review.html) from a downloaded checkout in a browser. No model, account, network, or video file is required. The synthetic 5-cue example has **2 PASS, 2 REVIEW, 1 DROP**. Expand the receipt details beside each cue; the timeline overview shows the cut and 2x segment. The HTML uses no JavaScript or external resources.

To trial your own permitted local captions, copy the example edit map, describe your actual retained source intervals and speeds as integer source-time/output-time ratios (p/q), and use a **new** output directory.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run review -- examples/source.srt examples/edit-map.json local-review --fresh
```

This runs a fresh isolated MCP retrieval of the four fixed rule queries, exports caller-redacted receipts, re-verifies and cites each receipt against the known pinned image, checks each expected query and exact rule object, and produces `local-review/review.html`, `review.json`, and the portable receipt files under `rule-receipts/`. Without `--fresh`, it replays the four shipped receipts locally. Neither mode sends caption text or media into Knolo queries. Both modes write the actual rechecked receipt bytes and newly generated CLI verification/citation JSON; cached sidecars are never trusted or copied. The report records the input file hashes, proof mode, cue source intervals, mapped intervals (if safe), review reasons and receipt associations. The HTML stays local; source cue text remains in the reports, so **do not publish reports made from private captions**. No final SRT or publication permission is produced.

Only ordinary numeric-id SRT blocks, strict HH:MM:SS,mmm timestamps, and UTF-8 (including BOM, CRLF, multiline Vietnamese) are supported. Malformed/duplicate cues, empty or reversed cue intervals, and optional position metadata are rejected explicitly rather than silently changed. The positive-speed normalized edit map remains intentionally constrained.

## Reproduce locally
Requires Node 20+, npm, and internet only to install pinned packages. Tested on Node 24.24.0 / Linux. No cloud API, model, publication account or network needed for the subsequent commands.
```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run demo
npm run verify
```
The last command creates a new `reproduced-evidence/` directory. Use a fresh directory name for subsequent runs (e.g. `node src/verify.mjs another-evidence`). It copies the image to a clean temporary reader, verifies the image pin, mounts it over MCP, searches each rule, exports caller-redacted receipts and produces actual CLI verification/citation JSON. It tests a one-byte-modified image, which must fail. The receipt verifier checks retrieval integrity and authorization; it does not prove the rule is factually correct, the inputs genuine, or publication approved.

Check the supplied result without rerunning the retrieval:
```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify evidence/receipts/FF-CUT.receipt.json --pack evidence/skills.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite evidence/receipts/FF-CUT.receipt.json --pack evidence/skills.v5
```

### Example: before and after 
The source [0,4000) remains; [4000,6000) disappears; [6000,10000) runs at 2x speed. Five fictional captions demonstrate:
| Cue | Source ms | Result | Destination ms |
|:--|--:|:--|--:|
| A | 100–1100 | PASS | 100–1100 |
| B | 3400–4700 | REVIEW, crossing cut | none |
| C | 4700–5600 | DROP, deleted | none |
| D | 7000–8200 | PASS, 2x | 4500–5100 |
| E | 8800–9000 | REVIEW, 100 ms too brief | 5400–5500 |

The decision report includes every cue with a stable ID, rationale and pointers to the verified rules in `evidence/receipts/`. It explicitly does not authorize publishing. `npm test` runs 58 deterministic tests, including 5,292 independently enumerated cut/speed/cue combinations, 1,000 seeded rational-retiming cases, eight second-reader replay tests, two zero-comparable-cue cases, malformed/UTF-8 SubRip inputs, fractional rounding collisions, invalid clocks, duplicate IDs, overlapping edits, script-markup escaping, wrong-rule receipt substitution, tampered image rejection, stale or falsified cached verification sidecars ignored and regenerated from actual CLI verification/citation, local proof replay, a fresh isolated MCP retrieval → verified report end-to-end test, and ten exact-time/text audit cases (including same-time substitution from a deleted cue, cue renumbering, 1ms drift, duplicate/missing intervals, unresolved cut and markup escaping). Tests run locally on Linux; Windows/macOS execution and live browser rendering have not yet been verified. The handoff lab is a CSS-only case gallery of recorded CLI outputs, not a browser receipt verifier.
 
### Evidence and provenance
- `skills/`: four original Markdown rule cards and machine-readable metadata.
- `evidence/skills.v5`, `pins.json`, `policy.json`: shareable image, verified pin and read-only policy. No personal memory, transcript, credentials, media or real client records.
- `evidence/receipts/`: actual redacted bundles and CLI verify/cite outputs. Queries are synthetic.
- `evidence/example-report.json`: original deterministic caption decision output.
- `examples/`: synthetic SubRip and edit-map pair; `examples/vi/` provides the original A/B input and both exported SRT files.
- `handoff-lab/`: actual generated good/incorrect audits and an intentionally forged audit copy (clearly marked invalid); per-case replay results in JSON and the offline case gallery. The pinned image is unchanged.
- `example-ab/`: genuine A/B verdicts plus source review and fresh MCP receipt evidence with verified source-rule bindings.
- `example-review/`: actual fresh MCP evidence, portable rule receipts, JSON and locally openable HTML reviewer report. Fresh receipt IDs may differ per run by design; the image pin and semantic cue decisions stay unchanged.
- `evidence/export-report.json`: actual export report with the local image path replaced by relative basename for portability.
- Rule-pack building and verification follow upstream documented workflows [Pack Share and Mount](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md) and [Portable Receipt Bundle](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md). No upstream example code or proprietary media is redistributed; npm dependencies remain separate under their own licenses.

The binary image was built from the four skills using the pinned @knolo/box in an empty home with memory, transcript and file scopes empty. Its hash is verified independently of a fresh rebuild, which may have a new build timestamp. All package versions are locked.
