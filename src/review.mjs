import {parseSrt} from './srt.mjs';
import {plan} from './planner.mjs';
import {verifyRules,SHA,ROOT,RULES} from './provenance.mjs';
import {readFileSync,writeFileSync,mkdirSync,existsSync,mkdtempSync,rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
export const escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function makeReview(editMap,cues,proofs){
  if(Object.hasOwn(editMap,'cues'))throw new Error('Edit map must not contain cues; pass original SRT separately');
  const decision=plan({...editMap,cues});
  const byId=new Map(cues.map(c=>[c.id,c]));
  const counts={PASS:0,REVIEW:0,DROP:0};
  const rows=decision.rows.map(row=>{
    counts[row.status]++;
    const source=byId.get(row.id);
    return {...row,source:{start:source.start,end:source.end,text:source.text},verifiedRulePointers:row.rules.map(rule=>{
      if(!proofs[rule])throw new Error('Missing locally verified rule '+rule);
      return proofs[rule];
    })};
  });
  return {...decision,counts,editMap:{sourceClock:editMap.sourceClock,outputClock:editMap.outputClock,segments:editMap.segments.map(({start,end,dest,p,q})=>({start,end,dest,p,q}))},pack:{sha256:SHA,stateRoot:ROOT},rows};
}
export function reportHtml(report){
  const h=escapeHtml, f=n=>String(n)+' ms';
  const sourceExtent=report.rows.reduce((max,r)=>Math.max(max,r.source.end),report.editMap.segments.reduce((max,s)=>Math.max(max,s.end),0));
  const sourceBars=report.editMap.segments.map(s=>'<span class="bar kept" style="left:'+100*s.start/sourceExtent+'%;width:'+100*(s.end-s.start)/sourceExtent+'%" title="Retained source: '+f(s.start)+' to '+f(s.end)+'"></span>').join('');
  const destBars=report.editMap.segments.map(s=>'<span class="bar kept" style="left:'+100*s.dest/report.duration+'%;width:'+100*(Number((BigInt(s.end-s.start)*BigInt(s.q)+BigInt(s.p)-1n)/BigInt(s.p)))/report.duration+'%" title="Destination start '+f(s.dest)+'; speed '+s.p+'/'+s.q+'"></span>').join('');
  const rows=report.rows.map(row=>{
    const span=row.mapped?f(row.mapped.start)+' → '+f(row.mapped.end):'No safe mapped interval';
    const details=row.verifiedRulePointers.map(p=>'<li><code>'+h(p.rule)+'</code> · '+h(p.receiptId)+'<br><small>'+h(p.bundleSha256)+'</small></li>').join('');
    const bar=row.mapped?'<span class="bar '+row.status.toLowerCase()+'" style="left:'+100*row.mapped.start/report.duration+'%;width:'+100*(row.mapped.end-row.mapped.start)/report.duration+'%"></span>':'';
    return '<article class="'+row.status.toLowerCase()+'"><header><strong>Cue '+h(row.id)+'</strong><b>'+h(row.status)+'</b></header><p class="caption">'+h(row.source.text)+'</p><div class="times">Source: '+f(row.source.start)+' → '+f(row.source.end)+'<br>Output: '+span+'</div><div class="track" aria-label="Mapping on output timeline">'+bar+'</div><p>'+h(row.reasons.join('; ')||'Timing checks passed; word accuracy still requires human review.')+'</p><details><summary>Locally verified rule receipts</summary><ul>'+details+'</ul></details></article>';
  }).join('');
  return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\';"><title>FrameFence | Local review</title><style>body{margin:0;background:#0e1725;color:#e9f2ff;font:16px/1.5 system-ui}main{max-width:960px;margin:auto;padding:36px 20px}h1{font-size:2.5rem;margin:0}.muted,small{color:#a7bfd6;overflow-wrap:anywhere}section.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.stats div,article{background:#17273b;border:1px solid #34516a;border-radius:12px;padding:18px;margin:12px 0}.stats strong{font-size:2rem;display:block}.pass b{color:#61dfa6}.review b{color:#f6ca6a}.drop b{color:#ff9393}article header{display:flex;justify-content:space-between}.caption{white-space:pre-wrap;font-size:1.2rem}.times{font-variant-numeric:tabular-nums;color:#a7bfd6}.track{height:12px;background:#0b1725;border-radius:8px;position:relative;overflow:hidden;margin-top:10px}.bar{position:absolute;height:100%;background:#61dfa6}.bar.review{background:#f6ca6a}.bar.kept{background:#63b9ff;border-right:1px solid #0b1725}.summary-track{background:#17273b;border:1px solid #34516a;border-radius:12px;padding:18px}.summary-track .track{height:18px}article,.stats div{min-width:0}ul{padding-left:20px}summary{cursor:pointer;color:#9dd9ff}.warn{border-left:4px solid #f6ca6a;padding-left:12px;color:#f6ca6a}code{overflow-wrap:anywhere}</style><main><p class="muted">FRAMEFENCE · VERIFIED RULE REVIEW</p><h1>Caption edit review</h1><p>Output duration: '+f(report.duration)+' · Offline, no network requests.</p><p class="warn">Review only. No final subtitle export, no publication authorization. Receipt integrity is not proof of spoken words.</p><section class="stats">'+Object.entries(report.counts).map(([status,n])=>'<div class="'+status.toLowerCase()+'"><b>'+status+'</b><strong>'+n+'</strong></div>').join('')+'</section><section class="summary-track"><strong>Timeline overview</strong><p>Source retained intervals · observed extent '+f(sourceExtent)+'</p><div class="track">'+sourceBars+'</div><p>Destination segments · '+f(report.duration)+'</p><div class="track">'+destBars+'</div><p class="muted">Blue = retained intervals; empty = not covered by edit segments. Cue bars below show individual mapped intervals.</p></section><p class="muted">Proof mode: '+h(report.proofMode??'local verification')+'</p>'+rows+'<p class="muted">Pinned Knowledge Image: '+h(report.pack.sha256)+'<br>State root: '+h(report.pack.stateRoot)+'</p></main></html>';
}
export function runReview(srtPath,mapPath,out,{fresh=false,localReceiptDir=resolve('evidence/receipts')}={}){
  if(existsSync(out))throw new Error('Output directory already exists; choose a new path');
  const srtBytes=readFileSync(srtPath),mapBytes=readFileSync(mapPath);
  const cues=parseSrt(srtBytes),editMap=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(mapBytes));
  const base=resolve('evidence'),cli=resolve('node_modules/@knolo/cli/bin/knolo.mjs');
  let temp,receiptDir=resolve(localReceiptDir);
  try{
    if(fresh){
      temp=mkdtempSync(join(tmpdir(),'framefence-fresh-'));
      receiptDir=join(temp,'receipts');
      const r=spawnSync(process.execPath,[resolve('src/verify.mjs'),receiptDir],{encoding:'utf8',timeout:60000});
      if(r.status!==0)throw new Error('Fresh MCP retrieval failed: '+(r.stderr||r.stdout||r.error));
    }
    const artifacts={};
    const proofs=verifyRules(base,cli,receiptDir,'rule-receipts/',artifacts);
    const report={...makeReview(editMap,cues,proofs),proofMode:fresh?'fresh-local-mcp':'local-replay-of-shipped-receipts',inputHashes:{srtSha256:hash(srtBytes),editMapSha256:hash(mapBytes)}};
    mkdirSync(out,{recursive:false,mode:0o700});
    mkdirSync(join(out,'rule-receipts'),{mode:0o700});
    for(const rule of Object.keys(RULES)){
      const {bytes,verification,citation}=artifacts[rule];
      const write=(kind,content)=>writeFileSync(join(out,'rule-receipts',rule+'.'+kind+'.json'),content,{flag:'wx',mode:0o600});
      write('receipt',bytes);
      write('verify',JSON.stringify(verification,null,2)+'\n');
      write('cite',JSON.stringify(citation,null,2)+'\n');
    }
    writeFileSync(join(out,'review.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
    writeFileSync(join(out,'review.html'),reportHtml(report),{flag:'wx',mode:0o600});
    return report;
  }finally{if(temp)rmSync(temp,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [, ,srt,map,out,...rest]=process.argv;
  if(!srt||!map||!out||rest.length>1||(rest.length===1&&rest[0]!=='--fresh')){console.error('Usage: node src/review.mjs source.srt edit-map.json new-output-directory [--fresh]');process.exitCode=2;}
  else {try{const r=runReview(srt,map,out,{fresh:rest[0]==='--fresh'});console.log(JSON.stringify(r.counts)+' — REVIEW ONLY');}catch(e){console.error(e.message);process.exitCode=1;}}
}
