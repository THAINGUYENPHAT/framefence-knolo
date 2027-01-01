// Original synthetic, reproducible case gallery. Screens show recorded local
// runs, not live cryptographic verification inside the browser.
import {runAudit,auditPanel} from './export-audit.mjs';
import {replayHandoff,HandoffError} from './handoff.mjs';
import {escapeHtml as h} from './review.mjs';
import {readFileSync,writeFileSync,mkdirSync,existsSync,cpSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const source='examples/vi/source.srt',map='examples/vi/edits.json';
const good='examples/vi/export-good.srt',bad='examples/vi/export-bad.srt';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const write=(p,v)=>writeFileSync(p,JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const read=p=>JSON.parse(readFileSync(p));
function expectedRejection(fn,stage){
  try{fn();throw new Error('Expected replay rejection');}
  catch(e){assert.ok(e instanceof HandoffError);assert.equal(e.stage,stage);return {replayConsistent:false,stage:e.stage,publishAuthorized:false};}
}
export function buildDemo(out){
  if(existsSync(out))throw new Error('Choose a new output directory');
  mkdirSync(out,{mode:0o700});
  const cleanDir=join(out,'clean'),wrongDir=join(out,'wrong'),tamperedDir=join(out,'tampered');
  const c=runAudit(source,map,good,cleanDir,{fresh:true}),w=runAudit(source,map,bad,wrongDir);
  const cr=replayHandoff(source,map,good,cleanDir),wr=replayHandoff(source,map,bad,wrongDir);
  assert.equal(cr.verdict,'EXACT_MATCH_ONLY');assert.equal(wr.verdict,'MISMATCH');
  assert.equal(c.timingOnly.passes,true);assert.equal(w.timingOnly.passes,true);
  cpSync(wrongDir,tamperedDir,{recursive:true});
  // The wrong export's original rule proofs stay untouched. The forged report
  // borrows the clean verdict, masks stale input digest and keeps wrong proofs.
  // Align the copied comparison pointers to the clean deterministic expected
  // rows' original corresponding wrong-report receipts, so the failure is a
  // verdict mismatch, not just a stale receipt ID.
  const forged=structuredClone(c);
  forged.exportSha256=sha(readFileSync(bad));forged.proofMode=w.proofMode;
  forged.sourceReviewHashes=structuredClone(w.sourceReviewHashes);
  for(const comparison of forged.sourceAware.comparisons){
    const original=w.sourceAware.comparisons.find(x=>x.expected?.sourceId===comparison.expected?.sourceId);
    comparison.expected.verifiedRulePointers=structuredClone(original.expected.verifiedRulePointers);
  }
  const path=join(tamperedDir,'export-audit.json');writeFileSync(path,JSON.stringify(forged,null,2)+'\n');
  const tr=expectedRejection(()=>replayHandoff(source,map,bad,tamperedDir),'recomputed export audit');
  const summary={format:'framefence-handoff-demo-v1',cases:[
    {id:'clean',input:'export-good.srt',producerVerdict:c.verdict,timingOnly:c.timingOnly.passes,replay:cr},
    {id:'wrong',input:'export-bad.srt',producerVerdict:w.verdict,timingOnly:w.timingOnly.passes,replay:wr},
    {id:'tampered',input:'export-bad.srt',producerVerdict:forged.verdict,timingOnly:forged.timingOnly.passes,replay:tr,
      note:'Wrong export with a copied clean verdict, new export digest and correctly corresponding rule pointers. Receipt bytes are unchanged.'}
  ],samePack:c.pack,limitations:'Synthetic example. Browser presents recorded results; run the CLI to independently replay. No publication authorization.'};
  for(const rule of ['FF-CLOCK','FF-CUT','FF-DURATION','FF-EXPORT']){
    assert.deepEqual(readFileSync(join(wrongDir,'rule-receipts',rule+'.receipt.json')),readFileSync(join(tamperedDir,'rule-receipts',rule+'.receipt.json')));
  }
  write(join(out,'handoff-demo.json'),summary);
  // Do not display the forged report as a genuine review; label it explicitly.
  const panes=[
    ['clean','01 · Correct export','All four exact interval/text matches.',c,cr],
    ['wrong','02 · Wrong export','Identical timing, but one deleted line reappears.',w,wr],
    ['tampered','03 · Forged handoff','A copied PASS report with updated hash; the actual output is still wrong.',forged,tr]];
  const ribbon=panes.map(([id,title,,,r])=>'<input type="radio" name="case" id="'+id+'" '+(id==='clean'?'checked':'')+'><label for="'+id+'">'+h(title)+'</label>').join('');
  const sections=panes.map(([id,title,desc,a,r])=>'<div class="case '+id+'"><div class="notice"><div><h2>'+h(title)+'</h2><p>'+h(desc)+'</p></div><span class="pill '+(r.replayConsistent?'green':'red')+'">'+(r.replayConsistent?'REPLAY CONSISTENT':'REPLAY REJECTED')+'</span></div>'+
     (r.replayConsistent?'<p class="quiet">Four checks against the original pinned image; independent deterministic report replay. '+h(r.exactMatches)+' / '+h(r.expectedCount)+' comparable cues match. Consistent does not mean approved.</p>':'<p class="danger">Rejected at: '+h(r.stage)+'. Valid receipts did not authorize the claimed verdict. The table below is the deliberately forged claim, not a trusted audit.</p>')+
     auditPanel(id==='tampered'?'Deliberately forged claim':'Recorded producer audit',a)+'</div>').join('');
  const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\';"><title>FrameFence | Handoff lab</title><style>'+
  'body{background:#081625;color:#eff6ff;font:16px/1.55 system-ui;margin:0}main{max-width:1100px;margin:auto;padding:32px 22px}.eyebrow{color:#68d5f5;font-weight:700;letter-spacing:.14em;font-size:.76rem}h1{font-size:clamp(2.1rem,5vw,3.5rem);line-height:1.12;margin:10px 0}.intro{max-width:720px;color:#b8cae0;font-size:1.1rem}.ribbon{display:flex;flex-wrap:wrap;gap:8px;margin:24px 0}input{position:absolute;opacity:0;width:1px;height:1px}label{cursor:pointer;border:1px solid #36526b;background:#142a40;padding:10px 16px;border-radius:9px;font-weight:600}input:checked+label{background:#c3ecff;color:#102637;border-color:#c3ecff}input:focus-visible+label{outline:3px solid #f1b33a}.case{display:none;width:100%;margin-top:12px}#clean:checked~.clean,#wrong:checked~.wrong,#tampered:checked~.tampered{display:block}.notice,header{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:16px}.notice{padding:15px 20px;background:#1a324b;border-radius:12px}.notice h2,header h2{margin:0}.notice p{margin:5px 0}.pill{padding:8px 12px;border-radius:40px;font-size:.8rem;font-weight:700}.green,.good{color:#7ce1af}.red,.bad{color:#ffa1a1}.green{background:#124a3b}.red{background:#5a2431}.warn{color:#ffd580}.quiet,.muted{color:#b4c6da;overflow-wrap:anywhere}.danger{background:#3b2636;border-left:4px solid #ff9595;padding:12px}.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:14px 0}.stats div{background:#203c59;border-radius:10px;padding:12px}.stats strong{display:block;font-size:1.3rem}section{background:#11263d;border:1px solid #31536f;padding:18px;border-radius:14px;margin:16px 0}table{border-collapse:collapse;width:100%;table-layout:fixed}td,th{padding:9px;border-bottom:1px solid #31536f;vertical-align:top;text-align:left;overflow-wrap:anywhere}th{color:#9abdd9}code{overflow-wrap:anywhere;color:#9dd6e8}a{color:#93ddf4}@media(max-width:600px){main{padding:16px 10px}.ribbon{display:block}label{display:block;margin:8px 0}td,th{font-size:.76rem;padding:5px}.stats div{padding:7px;font-size:.8rem}.stats strong{font-size:1rem}}</style><main><p class="eyebrow">FRAMEFENCE / OFFLINE SECOND-READER LAB</p><h1>Valid receipts. Wrong verdict.</h1><p class="intro">Two Vietnamese subtitle exports have identical timestamps. One accidentally contains a deleted take. An integrity receipt is only half of the handoff: a second reader must replay the actual source, edit map and exported captions.</p><p class="warn">Synthetic demonstration · Select a case. This page presents recorded CLI results; no live receipt verification, no network, no authorization.</p><div class="ribbon">'+ribbon+sections+'</div><section><h2>Reproduce the proof</h2><p><code>npm run demo:handoff -- new-directory</code></p><p>Rebuilds two audits, locally verifies the pinned Knolo rule receipts, then rejects a deliberately tampered report. The original image is unchanged.</p><p class="muted">Image SHA-256: '+h(summary.samePack.sha256)+'<br>State root: '+h(summary.samePack.stateRoot)+'</p><p>Check the <a href="handoff-demo.json">machine-readable results</a>. The three report directories contain the actual generated receipts and review artifacts. The tampered directory is deliberately invalid.</p></section></main></html>';
  writeFileSync(join(out,'index.html'),html,{flag:'wx'});
  return summary;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{const out=process.argv[2]||'handoff-lab';const r=buildDemo(out);console.log(JSON.stringify(r.cases.map(c=>({id:c.id,producerVerdict:c.producerVerdict,replay:c.replay.replayConsistent,verdict:c.replay.verdict??c.replay.stage})),null,2));}
 catch(e){console.error(e.message);process.exitCode=1;}
}
