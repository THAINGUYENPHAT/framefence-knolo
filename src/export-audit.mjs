// A source-aware comparison after the pinned rule review. Exact text and timing
// equality are independent local checks, not claims that receipts prove meaning.
import {parseSrt} from './srt.mjs';
import {runReview,escapeHtml as h} from './review.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const key=c=>c.start+':'+c.end;
const digest=b=>createHash('sha256').update(b).digest('hex');
const bucket=cues=>{
 const map=new Map();
 for(const c of cues){const k=key(c);if(!map.has(k))map.set(k,[]);map.get(k).push(c);}
 return map;
};
export function auditExport(sourceReview,actual){
 const eligible=sourceReview.rows.filter(r=>r.status==='PASS').map(r=>({sourceId:r.id,...r.mapped,verifiedRulePointers:r.verifiedRulePointers}));
 const unresolved=sourceReview.rows.filter(r=>r.status==='REVIEW').map(r=>({sourceId:r.id,reasons:r.reasons}));
 const removedByText=new Map();
 for(const r of sourceReview.rows.filter(r=>r.status==='DROP')){
  const t=r.source.text;if(!removedByText.has(t))removedByText.set(t,[]);removedByText.get(t).push(r.id);
 }
 const sorted=[...actual].sort((a,b)=>a.start-b.start||a.end-b.end);
 const outputProblems=[];
 let maxEnd=-1,maxId=null;
 for(const c of sorted){
  if(c.start<0||c.end>sourceReview.duration||c.end<=c.start||c.end-c.start<500||c.end-c.start>7000)outputProblems.push({type:'OUTPUT_BOUND_OR_DURATION',exportId:c.id});
  if(c.start<maxEnd)outputProblems.push({type:'OUTPUT_OVERLAP',exportId:c.id,otherExportId:maxId});
  if(c.end>maxEnd){maxEnd=c.end;maxId=c.id;}
 }
 const expectedByTime=bucket(eligible),actualByTime=bucket(actual);
 const comparisons=[];
 for(const e of eligible){
  const hits=actualByTime.get(key(e))??[];
  if(!hits.length){comparisons.push({type:'EXPECTED_INTERVAL_MISSING',expected:e,actual:[]});continue;}
  if(hits.length!==1){comparisons.push({type:'DUPLICATE_INTERVAL',expected:e,actual:hits});continue;}
  const a=hits[0];
  comparisons.push({type:a.text===e.text?'EXACT_MATCH':'TEXT_MISMATCH',expected:e,actual:[a],
   matchingDeletedSourceIds:a.text===e.text?[]:(removedByText.get(a.text)??[])});
 }
 for(const a of actual)if(!expectedByTime.has(key(a)))comparisons.push({type:'UNMATCHED_OUTPUT_INTERVAL',expected:null,actual:[a],matchingDeletedSourceIds:removedByText.get(a.text)??[]});
 const mismatch=comparisons.some(c=>c.type!=='EXACT_MATCH')||outputProblems.length>0;
 return {verdict:mismatch?'MISMATCH':(unresolved.length||eligible.length===0)?'REVIEW_REQUIRED':'EXACT_MATCH_ONLY',
  timingOnly:{passes:outputProblems.length===0,problems:outputProblems,cueCount:actual.length},
  sourceAware:{expectedCount:eligible.length,exactMatches:comparisons.filter(c=>c.type==='EXACT_MATCH').length,comparisons,unresolved},
  pack:sourceReview.pack,proofMode:sourceReview.proofMode,sourceReviewHashes:sourceReview.inputHashes,
  constraints:'Exact matching compares supplied strings and integer intervals, not meaning, truth, real audio or publication permission. Unresolved source cues and zero comparable cues require human review; an unmatched output may be intentional. A string matching a deleted cue is evidence of a text match, not proof of where the audio came from.',
  publishAuthorized:false};
}
export function auditPanel(label,result){
 const tone=result.verdict==='MISMATCH'?'bad':result.verdict==='REVIEW_REQUIRED'?'warn':'good';
 const rows=result.sourceAware.comparisons.map(c=>{
   const actual=c.actual.map(a=>h(a.text)).join('<br>')||'—';
   const interval=c.expected?c.expected.start+'–'+c.expected.end+' ms':c.actual.map(a=>a.start+'–'+a.end+' ms').join(', ');
   const note=c.matchingDeletedSourceIds?.length?' · exact text also appears in deleted source cue(s) '+h(c.matchingDeletedSourceIds.join(', ')):'';
   return '<tr class="'+(c.type==='EXACT_MATCH'?'good':'bad')+'"><td>'+h(interval)+'</td><td>'+h(c.expected?.text??'No deterministic expected cue')+'</td><td>'+actual+'</td><td><strong>'+h(c.type)+'</strong>'+note+'</td></tr>';
 }).join('');
 const errors=result.timingOnly.problems.map(p=>'<li>'+h(p.type)+' · export cue '+h(p.exportId)+'</li>').join('');
 const unresolved=result.sourceAware.unresolved.map(r=>'<li>Source cue '+h(r.sourceId)+': '+h(r.reasons.join('; '))+'</li>').join('');
 return '<section><header><h2>'+h(label)+'</h2><strong class="'+tone+'">'+h(result.verdict)+'</strong></header><div class="stats"><div>File-only timing<strong class="'+(result.timingOnly.passes?'good':'bad')+'">'+(result.timingOnly.passes?'PASS':'FAIL')+'</strong></div><div>Export cues<strong>'+result.timingOnly.cueCount+'</strong></div><div>Source matches<strong>'+result.sourceAware.exactMatches+' / '+result.sourceAware.expectedCount+'</strong></div></div>'+(errors?'<ul>'+errors+'</ul>':'')+(unresolved?'<p class="warn">Unresolved source decisions</p><ul>'+unresolved+'</ul>':'')+(result.sourceAware.expectedCount===0?'<p class="warn">No comparable source cues: an empty match is not evidence of caption accuracy.</p>':'')+'<table><thead><tr><th>Output interval</th><th>Expected source text</th><th>Actual export</th><th>Comparison</th></tr></thead><tbody>'+rows+'</tbody></table></section>';
}
export function auditHtml(panels,report,{demo=false}={}){
 const title=demo?'Same timestamps. One wrong subtitle.':'Compare edited captions against a known source';
 const description=demo?'Both Vietnamese synthetic exports pass timing-only checks. The bad export substitutes a line from a removed take; source-aware comparison catches the precise interval.':'Local exact-time and exact-text audit of the supplied source, edit map and output file.';
 return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\';"><title>FrameFence | '+h(title)+'</title><style>body{margin:0;background:#101b2e;color:#eff5ff;font:16px/1.55 system-ui}main{max-width:1120px;margin:auto;padding:35px 20px}h1{font-size:clamp(2rem,5vw,3.3rem);line-height:1.13;margin:12px 0}h2{margin:0}header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.badge{color:#91c8ff;letter-spacing:.12em;font-size:.8rem}.good{color:#7de0b4}.bad{color:#ff9a99}.warn{color:#ffd477}.muted{color:#b1c2da;overflow-wrap:anywhere}.stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:14px 0}.stats div{background:#253951;border-radius:9px;padding:12px}.stats strong{display:block;font-size:1.4rem}section{background:#1a2a40;border:1px solid #364f6a;border-radius:16px;padding:18px;margin:20px 0}table{width:100%;border-collapse:collapse;table-layout:fixed}td,th{padding:10px;text-align:left;border-bottom:1px solid #3d536e;overflow-wrap:anywhere;vertical-align:top}th{color:#a5c9eb}td:nth-child(2),td:nth-child(3){color:#eff5ff}a{color:#a5d9ff}code{overflow-wrap:anywhere}@media(max-width:600px){main{padding:16px 8px}section{padding:10px}.stats{gap:5px}.stats div{font-size:.8rem;padding:7px}.stats strong{font-size:1.1rem}td,th{padding:5px;font-size:.75rem}}</style><main><p class="badge">FRAMEFENCE / SOURCE-AWARE AUDIT</p><h1>'+h(title)+'</h1><p>'+h(description)+'</p><p class="warn">Review only. No subtitle export or publication authorization. Exact text is not a semantic or speech verification.</p>'+panels.map(([l,r])=>auditPanel(l,r)).join('')+'<section><h2>Reproducible evidence</h2><p>Original source plan: '+h(report.counts.PASS)+' PASS · '+h(report.counts.REVIEW)+' REVIEW · '+h(report.counts.DROP)+' DROP. Pin below; rule receipts in the sibling rule-receipts directory and referenced in review.json.</p><p class="muted">Proof mode: '+h(report.proofMode)+'<br>Image SHA-256: '+h(report.pack.sha256)+'<br>State root: '+h(report.pack.stateRoot)+'</p><p>Knolo receipts verify the local retrieval of the pinned rules. The independent comparison above checks the supplied text and times, not actual speech, factual correctness or permission to release.</p></section></main></html>';
}
export function runAudit(source,map,exportFile,out,{fresh=false}={}){
 const bytes=readFileSync(exportFile),actual=parseSrt(bytes);
 const report=runReview(source,map,out,{fresh});
 const audit={...auditExport(report,actual),exportSha256:digest(bytes)};
 writeFileSync(join(out,'export-audit.json'),JSON.stringify(audit,null,2)+'\n',{flag:'wx',mode:0o600});
 writeFileSync(join(out,'export-audit.html'),auditHtml([['Export comparison',audit]],report),{flag:'wx',mode:0o600});
 return audit;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [,,source,map,exportFile,out,...rest]=process.argv;
 if(!source||!map||!exportFile||!out||rest.length>1||(rest.length===1&&rest[0]!=='--fresh')){
  console.error('Usage: node src/export-audit.mjs source.srt edit-map.json exported.srt new-output-directory [--fresh]');process.exitCode=2;
 }else try{const a=runAudit(source,map,exportFile,out,{fresh:rest[0]==='--fresh'});console.log(a.verdict+' — REVIEW ONLY');if(a.verdict!=='EXACT_MATCH_ONLY')process.exitCode=3;}catch(e){console.error(e.message);process.exitCode=1;}
}
