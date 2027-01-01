import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {runAudit} from '../src/export-audit.mjs';
import {replayHandoff,HandoffError} from '../src/handoff.mjs';
import {readFileSync,writeFileSync,mkdtempSync,rmSync,cpSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
const source='examples/vi/source.srt',map='examples/vi/edits.json';
const good='examples/vi/export-good.srt',bad='examples/vi/export-bad.srt';
let temp,g,b;
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
const read=p=>JSON.parse(readFileSync(p));
const write=(p,v)=>writeFileSync(p,JSON.stringify(v,null,2)+'\n');
const modify=(p,fn)=>{const original=readFileSync(p);try{fn(p);}finally{writeFileSync(p,original);}};
const reject=(err,stage)=>err instanceof HandoffError&&err.stage===stage;
before(()=>{temp=mkdtempSync(join(tmpdir(),'ff-handoff-'));g=join(temp,'g');b=join(temp,'b');runAudit(source,map,good,g);runAudit(source,map,bad,b);});
after(()=>{if(temp)rmSync(temp,{recursive:true,force:true});});
test('second reader independently replays good and bad reports, not just pass flags',()=>{
 const a=replayHandoff(source,map,good,g),z=replayHandoff(source,map,bad,b);
 assert.equal(a.verdict,'EXACT_MATCH_ONLY');assert.equal(a.exactMatches,4);assert.equal(a.replayConsistent,true);
 assert.equal(z.verdict,'MISMATCH');assert.equal(z.exactMatches,3);assert.equal(z.replayConsistent,true);
 assert.equal(z.verifiedRules,4);assert.deepEqual(a.pack,z.pack);assert.equal(a.publishAuthorized,false);
 assert.equal(a.producerModeAttested,false);
});
test('stale successful report rejected against altered export before any proof replay',()=>{
 assert.throws(()=>replayHandoff(source,map,bad,g),e=>reject(e,'export digest'));
});
test('copying the clean report and recopying correct new input digest still fails at verdict replay',()=>{
 const path=join(b,'export-audit.json');
 modify(path,p=>{const forged=read(join(g,'export-audit.json'));forged.exportSha256=hash(bad);write(p,forged);
  assert.throws(()=>replayHandoff(source,map,bad,b),e=>reject(e,'recomputed export audit'));
 });
});
test('source receives different bytes even with same visible text: fail closed',()=>{
 const src=join(temp,'src.srt');writeFileSync(src,Buffer.concat([Buffer.from([0xef,0xbb,0xbf]),readFileSync(source)]));
 assert.throws(()=>replayHandoff(src,map,good,g),e=>reject(e,'original source/edit-map digest'));
});
test('verify and cite sidecar content must agree with newly executed CLI',()=>{
 const p=join(g,'rule-receipts/FF-CUT.verify.json');
 modify(p,p=>{const a=read(p);a.ok=false;write(p,a);assert.throws(()=>replayHandoff(source,map,good,g),e=>reject(e,'FF-CUT verification sidecar'));});
});
test('valid receipt for a different rule fails even if the output audit is unchanged',()=>{
 const path=join(g,'rule-receipts/FF-CUT.receipt.json');
 modify(path,p=>{writeFileSync(p,readFileSync(join(g,'rule-receipts/FF-CLOCK.receipt.json')));assert.throws(()=>replayHandoff(source,map,good,g),e=>reject(e,'pinned image or rule receipt verification'));});
});
test('review JSON edit cannot conceal a removed cue, valid rule receipts are insufficient',()=>{
 const path=join(g,'review.json');
 modify(path,p=>{const v=read(p);v.rows=v.rows.filter(row=>row.status!=='DROP');v.counts.DROP=0;write(p,v);
  assert.throws(()=>replayHandoff(source,map,good,g),e=>reject(e,'recomputed source review'));});
});
test('modified human-facing HTML is detected even though JSON, input hashes and receipts are untouched',()=>{
 const path=join(b,'export-audit.html');
 modify(path,p=>{writeFileSync(p,readFileSync(join(g,'export-audit.html')));assert.throws(()=>replayHandoff(source,map,bad,b),e=>reject(e,'rendered audit HTML'));});
});
