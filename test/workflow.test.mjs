import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseSrt,parseTimestamp} from '../src/srt.mjs';
import {makeReview,reportHtml,runReview} from '../src/review.mjs';
import {verifyRules,checkReceiptBinding} from '../src/provenance.mjs';
import {plan} from '../src/planner.mjs';
import {readFileSync,writeFileSync,mkdtempSync,rmSync,cpSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const d=JSON.parse(readFileSync('examples/edit-map.json'));
const srt=readFileSync('examples/source.srt');
const readReceipt=rule=>JSON.parse(readFileSync('evidence/receipts/'+rule+'.receipt.json'));
const cue=(text='line',timing='00:00:00,100 --> 00:00:01,100')=>'1\n'+timing+'\n'+text+'\n';
test('SubRip fixture has five stable source cues',()=>assert.equal(parseSrt(srt).length,5));
test('UTF-8 BOM, CRLF, and Vietnamese multiline are supported',()=>assert.equal(parseSrt(Buffer.from('\uFEFF1\r\n00:00:00,100 --> 00:00:01,100\r\nChào bạn!\r\nDòng thứ hai\r\n'))[0].text,'Chào bạn!\nDòng thứ hai'));
test('Unicode spaces and punctuation are not translated or trimmed',()=>assert.equal(parseSrt(cue('  nguyên văn  '))[0].text,'  nguyên văn  '));
test('malformed timestamp rejects minutes or seconds over 59',()=>assert.throws(()=>parseTimestamp('00:60:00,000'),/Invalid/));
test('reversed interval fails closed',()=>assert.throws(()=>parseSrt(cue('line','00:00:02,000 --> 00:00:01,000')),/Invalid cue/));
test('empty text fails closed',()=>assert.throws(()=>parseSrt(cue('')),/Invalid cue/));
test('unsupported SRT position metadata fails instead of silently stripping',()=>assert.throws(()=>parseSrt(cue('line','00:00:00,100 --> 00:00:01,100 X1:42')),/Unsupported/));
test('duplicate numeric cue ids rejected',()=>assert.throws(()=>parseSrt(cue()+'\n'+cue()),/duplicate/));
test('invalid UTF-8 fails closed',()=>assert.throws(()=>parseSrt(Buffer.from([0xff,0xfe]))));
test('NUL rejected',()=>assert.throws(()=>parseSrt(cue('hello\0world')),/NUL/));
test('matching receipt binds pinned query and object id',()=>assert.match(checkReceiptBinding('FF-CUT',readReceipt('FF-CUT')),/^sha256-/));
test('valid receipt for different rule is not a substitute',()=>assert.throws(()=>checkReceiptBinding('FF-CUT',readReceipt('FF-CLOCK')),/query mismatch/));
test('modified object binding rejected even when rule name matches',()=>{const b=readReceipt('FF-CUT');b.receipt.returned[0].objectId='sha256-fake';assert.throws(()=>checkReceiptBinding('FF-CUT',b),/Rule object missing/);});
test('one-byte change in image prevents verification before any CLI call',()=>{const root=mkdtempSync(join(tmpdir(),'ff-bad-'));try{cpSync('evidence',root,{recursive:true});const p=join(root,'skills.v5'),bytes=readFileSync(p);bytes[bytes.length-1]^=1;writeFileSync(p,bytes);assert.throws(()=>verifyRules(root),/Image digest mismatch/);}finally{rmSync(root,{recursive:true,force:true});}});
test('missing proof stops report creation',()=>assert.throws(()=>makeReview(d,parseSrt(srt),{}),/Missing locally verified rule/));
test('edit-map cue injection rejected',()=>assert.throws(()=>makeReview({...d,cues:[]},[],{}),/must not contain cues/));
test('1,000 bounded rational retime cases agree with independent numeric oracle',()=>{
 let seed=123456;const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
 for(let i=0;i<1000;i++){
  const p=1+rnd(13),q=1+rnd(13),start=rnd(500),dest=rnd(300),a=start+rnd(1500),b=a+1+rnd(1000);
  const m=plan({sourceClock:'source_ms',outputClock:'output_ms',duration:100000,segments:[{start,end:start+3000,dest,p,q}],cues:[{id:'1',start:a,end:b,text:'synthetic'}]}).rows[0].mapped;
  assert.equal(m.start,dest+Math.floor((a-start)*q/p));
  assert.equal(m.end,dest+Math.ceil((b-start)*q/p));
 }
});
test('end-to-end SRT → real local Knolo proof → JSON and offline HTML',()=>{
 const temp=mkdtempSync(join(tmpdir(),'ff-review-test-'));
 try{
  const src=join(temp,'source.srt'),map=join(temp,'map.json'),out=join(temp,'out');
  const hostile='<img src=x onerror=alert(1)> & Tiếng Việt';
  writeFileSync(src,Buffer.from(srt.toString().replace('The first tile is ready.',hostile)));
  writeFileSync(map,JSON.stringify(d));
  const r=runReview(src,map,out);
  assert.deepEqual(r.counts,{PASS:2,REVIEW:2,DROP:1});
  assert.equal(r.publishAuthorized,false);assert.equal(r.rows[1].mapped,null);assert.equal(r.rows[2].mapped,null);
  assert.equal(r.rows[0].source.text,hostile);
  assert.equal(r.rows[3].mapped.start,4500);assert.equal(r.rows[3].mapped.end,5100);
  for(const row of r.rows){assert.ok(row.verifiedRulePointers.length>=2);for(const p of row.verifiedRulePointers){assert.equal(p.integrity,'record-and-replay');assert.match(p.receiptId,/^qr_/);}}
  const html=readFileSync(join(out,'review.html'),'utf8');assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt; &amp; Tiếng Việt'));assert.ok(!html.includes('<img src=x onerror=alert(1)>'));assert.ok(html.includes("default-src 'none'"));assert.equal(html,reportHtml(r));
  assert.deepEqual(JSON.parse(readFileSync(join(out,'review.json'))),r);
  assert.throws(()=>runReview(src,map,out),/already exists/);
  writeFileSync(src,'malformed');const rejected=join(temp,'rejected');
  assert.throws(()=>runReview(src,map,rejected),/cue id/);assert.equal(existsSync(rejected),false);
 } finally {rmSync(temp,{recursive:true,force:true});}
});
test('fresh MCP mode uses newly retrieved, verified, caller-redacted receipts and packages them',()=>{
 const temp=mkdtempSync(join(tmpdir(),'ff-fresh-test-'));
 try{
  const out=join(temp,'fresh');
  const report=runReview('examples/source.srt','examples/edit-map.json',out,{fresh:true});
  assert.equal(report.proofMode,'fresh-local-mcp');
  assert.deepEqual(report.counts,{PASS:2,REVIEW:2,DROP:1});
  for(const row of report.rows)for(const pointer of row.verifiedRulePointers){
   const bundle=JSON.parse(readFileSync(join(out,pointer.receiptFile)));
   assert.equal(bundle.redacted.caller,true);
   assert.equal(bundle.receipt.receiptId,pointer.receiptId);
   assert.notEqual(pointer.receiptId,readReceipt(pointer.rule).receipt.receiptId);
   assert.ok(!JSON.stringify(bundle).includes('The first tile is ready.'));
   assert.equal(checkReceiptBinding(pointer.rule,bundle),pointer.objectId);
  }
 }finally{rmSync(temp,{recursive:true,force:true});}
});

test('cached verification and citation sidecars are ignored; exported sidecars come from actual checks',()=>{
 const temp=mkdtempSync(join(tmpdir(),'ff-sidecar-test-'));
 const localReceiptDir=join(temp,'cached');
 cpSync('evidence/receipts',localReceiptDir,{recursive:true});
 const verify=join(localReceiptDir,'FF-CLOCK.verify.json'),cite=join(localReceiptDir,'FF-CLOCK.cite.json');
 try{
  writeFileSync(verify,JSON.stringify({ok:false,poisoned:true}));
  writeFileSync(cite,JSON.stringify({bundleSha256:'sha256-stale',poisoned:true}));
  const out=join(temp,'audit');
  const report=runReview('examples/source.srt','examples/edit-map.json',out,{localReceiptDir});
  const p=report.rows[0].verifiedRulePointers.find(r=>r.rule==='FF-CLOCK');
  const generatedVerify=JSON.parse(readFileSync(join(out,'rule-receipts/FF-CLOCK.verify.json')));
  const generatedCite=JSON.parse(readFileSync(join(out,'rule-receipts/FF-CLOCK.cite.json')));
  assert.equal(generatedVerify.ok,true);
  assert.equal(generatedVerify.receiptId,p.receiptId);
  assert.equal(generatedCite.bundleSha256,p.bundleSha256);
  assert.equal(generatedVerify.poisoned,undefined);
  assert.equal(generatedCite.poisoned,undefined);
  assert.deepEqual(readFileSync(join(out,p.receiptFile)),readFileSync('evidence/receipts/FF-CLOCK.receipt.json'));
 }finally{
  rmSync(temp,{recursive:true,force:true});
 }
});
