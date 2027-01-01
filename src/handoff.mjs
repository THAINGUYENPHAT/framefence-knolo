// Read-only second-reader replay. A Knolo receipt verifies rule retrieval,
// not a caption verdict. Bind the handoff to independently supplied inputs.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {parseSrt} from './srt.mjs';
import {makeReview,reportHtml} from './review.mjs';
import {auditExport,auditHtml} from './export-audit.mjs';
import {verifyRules,RULES} from './provenance.mjs';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=bytes=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
const MODES=new Set(['fresh-local-mcp','local-replay-of-shipped-receipts']);
export class HandoffError extends Error {
  constructor(stage){super('Handoff rejected at '+stage);this.name='HandoffError';this.stage=stage;}
}
function same(actual,expected,stage){if(!isDeepStrictEqual(actual,expected))throw new HandoffError(stage);}
function read(dir,file){try{return readFileSync(join(dir,file));}catch{throw new HandoffError(file+' unreadable');}}
function readJson(dir,file){try{return json(read(dir,file));}catch{throw new HandoffError(file+' malformed or unreadable');}}
export function replayHandoff(sourcePath,mapPath,exportPath,reportDir,{base=resolve('evidence'),cli=resolve('node_modules/@knolo/cli/bin/knolo.mjs')}={}){
  const source=readFileSync(sourcePath),map=readFileSync(mapPath),output=readFileSync(exportPath);
  const inputs={srtSha256:hash(source),editMapSha256:hash(map)},outHash=hash(output);
  const receivedReview=readJson(reportDir,'review.json'),receivedAudit=readJson(reportDir,'export-audit.json');
  if(!receivedReview||!MODES.has(receivedReview.proofMode))throw new HandoffError('review proof mode');
  // The supplied mode is only a producer label; replay never attests its history.
  same(receivedReview.inputHashes,inputs,'original source/edit-map digest');
  same(receivedAudit?.exportSha256,outHash,'export digest');
  const artifacts={};
  let proofs;
  try{proofs=verifyRules(base,cli,join(reportDir,'rule-receipts'),'rule-receipts/',artifacts);}
  catch{throw new HandoffError('pinned image or rule receipt verification');}
  // The exported sidecars are part of what a reviewer could see; never trust them.
  for(const rule of Object.keys(RULES)){
    same(readJson(reportDir,'rule-receipts/'+rule+'.verify.json'),artifacts[rule].verification,rule+' verification sidecar');
    same(readJson(reportDir,'rule-receipts/'+rule+'.cite.json'),artifacts[rule].citation,rule+' citation sidecar');
  }
  const review={...makeReview(json(map),parseSrt(source),proofs),proofMode:receivedReview.proofMode,inputHashes:inputs};
  const audit={...auditExport(review,parseSrt(output)),exportSha256:outHash};
  same(receivedReview,review,'recomputed source review');
  same(receivedAudit,audit,'recomputed export audit');
  same(read(reportDir,'review.html'),Buffer.from(reportHtml(review)),'rendered review HTML');
  same(read(reportDir,'export-audit.html'),Buffer.from(auditHtml([['Export comparison',audit]],review)),'rendered audit HTML');
  return {format:'framefence-handoff-replay-v1',replayConsistent:true,verifiedRules:Object.keys(RULES).length,
    verdict:audit.verdict,inputs:{...inputs,exportSha256:outHash},pack:review.pack,
    reviewCounts:review.counts,exactMatches:audit.sourceAware.exactMatches,expectedCount:audit.sourceAware.expectedCount,
    producerModeLabel:receivedReview.proofMode,producerModeAttested:false,publishAuthorized:false,
    limitations:'Replay checks pinned rule integrity and deterministic correspondence to the independently supplied bytes. It is not a signature, audio verification, semantic correctness, provenance of the original recording, or authorization to publish.'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [,,source,map,output,dir,...rest]=process.argv;
  if(!source||!map||!output||!dir||rest.length){console.error('Usage: node src/handoff.mjs source.srt edit-map.json exported.srt audit-directory');process.exitCode=2;}
  else try{const result=replayHandoff(source,map,output,dir);console.log(JSON.stringify(result,null,2));if(result.verdict!=='EXACT_MATCH_ONLY')process.exitCode=3;}
  catch(e){console.error(JSON.stringify({replayConsistent:false,stage:e instanceof HandoffError?e.stage:'input or computation failure',publishAuthorized:false}));process.exitCode=1;}
}
