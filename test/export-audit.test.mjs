import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseSrt} from '../src/srt.mjs';
import {auditExport,auditHtml} from '../src/export-audit.mjs';
const report=JSON.parse(readFileSync('example-ab/review.json'));
const good=()=>parseSrt(readFileSync('examples/vi/export-good.srt'));
const bad=()=>parseSrt(readFileSync('examples/vi/export-bad.srt'));
test('same count, times and duration profile; only exact source check distinguishes exports',()=>{
 const a=auditExport(report,bad()),b=auditExport(report,good());
 assert.deepEqual(a.timingOnly,b.timingOnly);assert.equal(a.timingOnly.passes,true);
 assert.equal(a.verdict,'MISMATCH');assert.equal(b.verdict,'EXACT_MATCH_ONLY');
 const [m]=a.sourceAware.comparisons.filter(c=>c.type==='TEXT_MISMATCH');assert.equal(m.expected.sourceId,'4');assert.deepEqual(m.matchingDeletedSourceIds,['3']);assert.equal(m.expected.start,2400);assert.equal(m.expected.end,3000);
 assert.equal(b.publishAuthorized,false);
});
test('renumbered and unsorted export cues still compare by exact time, not ID or order',()=>assert.equal(auditExport(report,good().reverse().map((c,i)=>({...c,id:'renumbered-'+i}))).verdict,'EXACT_MATCH_ONLY'));
test('deleted exact string is not proven to originate in audio, and matching valid strings do not falsely flag',()=>{const r=structuredClone(report);r.rows.find(row=>row.status==='DROP').source.text=good()[0].text;assert.equal(auditExport(r,good()).verdict,'EXACT_MATCH_ONLY');});
test('a missing cue cannot be an exact match',()=>{const r=auditExport(report,good().slice(1));assert.equal(r.verdict,'MISMATCH');assert.equal(r.sourceAware.comparisons[0].type,'EXPECTED_INTERVAL_MISSING');});
test('one millisecond timing drift gives missing and unmatched output interval',()=>{const g=good();g[2].start++;const r=auditExport(report,g);assert.equal(r.timingOnly.passes,true);assert.ok(r.sourceAware.comparisons.some(c=>c.type==='EXPECTED_INTERVAL_MISSING'));assert.ok(r.sourceAware.comparisons.some(c=>c.type==='UNMATCHED_OUTPUT_INTERVAL'));});
test('duplicate exact interval produces duplicate and overlap flags',()=>{const g=good();g.push({...g[2],id:'99'});const r=auditExport(report,g);assert.equal(r.timingOnly.passes,false);assert.ok(r.sourceAware.comparisons.some(c=>c.type==='DUPLICATE_INTERVAL'));});
test('unresolved boundary crossing is never presented as a complete match',()=>{const r=structuredClone(report);r.rows[1].status='REVIEW';r.rows[1].mapped=null;r.rows[1].reasons=['cue crosses a cut; do not invent text'];const g=good().filter((_,i)=>i!==1);assert.equal(auditExport(r,g).verdict,'REVIEW_REQUIRED');});
test('an unmatched output may be editorially valid but is never silently approved',()=>{const r=structuredClone(report);r.rows[1].status='REVIEW';r.rows[1].mapped=null;r.rows[1].reasons=['cue crosses a cut; do not invent text'];const a=auditExport(r,good());assert.equal(a.verdict,'MISMATCH');assert.equal(a.sourceAware.unresolved.length,1);assert.match(a.constraints,/may be intentional/);});
test('output exceeding edit duration is flagged independently',()=>{const g=good();g[3].end=5000;const a=auditExport(report,g);assert.equal(a.timingOnly.passes,false);assert.equal(a.timingOnly.problems[0].type,'OUTPUT_BOUND_OR_DURATION');});
test('audit HTML keeps caption markup inert and includes clear limitations',()=>{const g=good();g[2].text='<script>alert(1)</script>';const a=auditHtml([['Test',auditExport(report,g)]],report);assert.ok(a.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));assert.ok(!a.includes('<script>'));assert.match(a,/No subtitle export or publication authorization/);});
test('zero comparable cues must not produce a vacuous exact match',()=>{
 const r=structuredClone(report);r.rows=[];const a=auditExport(r,[]);
 assert.equal(a.verdict,'REVIEW_REQUIRED');assert.equal(a.timingOnly.passes,true);assert.equal(a.sourceAware.expectedCount,0);
 assert.match(auditHtml([['Empty',a]],{...r,counts:{PASS:0,DROP:0,REVIEW:0}}),/No comparable source cues/);
});
test('all intentionally dropped cues still require review, not a caption match claim',()=>{
 const r=structuredClone(report);r.rows=r.rows.filter(c=>c.status==='DROP');assert.equal(auditExport(r,[]).verdict,'REVIEW_REQUIRED');
});
