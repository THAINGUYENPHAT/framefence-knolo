import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {resolve, join} from 'node:path';
import assert from 'node:assert/strict';
export const SHA='a5a72571158f700efd56d420f52ed4a39dd47a2fd8fca4b1737825d992599d2a';
export const ROOT='sha256-c232bb3f2a173ce8920dd850a593cd15394070f16af7bda13f4eefe9e04d48ce';
export const RULES=Object.freeze({
 'FF-CLOCK':['retiming coordinate drift','sha256-3aeb13c9e6ed9a744f736127e5b64380e5769b163282823828da5b4a9f6dbcac'],
 'FF-CUT':['captions across edit cuts','sha256-2c8375befea0c0b3c5e7b8027b29aef30cccf12a61fbd1bcd73a09d580478f9b'],
 'FF-DURATION':['boundary checks duration profile','sha256-3ee9cb57e899aace66873f44999f05278c0473f6545a37b72eaf25835e24a3f8'],
 'FF-EXPORT':['human controlled handoff','sha256-d37ced7c3cb8eda89d80f97c0c1ecf47c824712f74543aa7672983e3325be32c']
});
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export function checkReceiptBinding(rule, bundle){
  const [query,id]=RULES[rule]??[];
  assert.ok(query,'Unknown rule');
  assert.equal(bundle.pack.byteSha256,SHA,'Pack pin mismatch');
  assert.equal(bundle.pack.stateRoot,ROOT,'Pack root mismatch');
  assert.equal(bundle.receipt.query,query,'Receipt query mismatch for '+rule);
  assert.ok(bundle.receipt.returned.some(o=>o.objectId===id),'Rule object missing for '+rule);
  assert.ok(bundle.receipt.queryResult.hits.some(o=>o.objectId===id),'Rule hit missing for '+rule);
  assert.equal(bundle.redacted.caller,true);
  return id;
}
export function verifyRules(base=resolve('evidence'),cli=resolve('node_modules/@knolo/cli/bin/knolo.mjs'),receiptDir=join(base,'receipts'),receiptPrefix='evidence/receipts/',artifacts={}){
  const image=join(base,'skills.v5');
  assert.equal(sha(readFileSync(image)),SHA,'Image digest mismatch; no report was generated');
  const run=(act,path)=>{
    const r=spawnSync(process.execPath,[cli,'receipt',act,path,'--pack',image],{encoding:'utf8',timeout:15000});
    assert.equal(r.status,0,'Knolo receipt '+act+' rejected: '+(r.stderr||r.stdout||r.error));
    return JSON.parse(r.stdout);
  };
  return Object.fromEntries(Object.keys(RULES).map(rule=>{
    const filename=rule+'.receipt.json',path=join(receiptDir,filename);
    const bytes=readFileSync(path),bundle=JSON.parse(bytes);
    const objectId=checkReceiptBinding(rule,bundle);
    const v=run('verify',path);
    assert.equal(v.ok,true);assert.equal(v.integrity,'record-and-replay');
    assert.equal(v.decision,'allow');assert.equal(v.redactedCaller,true);
    assert.equal(v.byteSha256,SHA);assert.equal(v.stateRoot,ROOT);
    const cite=run('cite',path);
    assert.equal(cite.pack.byteSha256,SHA);assert.equal(cite.pack.stateRoot,ROOT);
    assert.equal(cite.bundleSha256,'sha256-'+sha(bytes));
    // Export only the bytes and verification results actually checked here.
    // Cached .verify/.cite sidecars are untrusted and never consulted.
    artifacts[rule]={bytes,verification:v,citation:cite};
    return [rule,{rule,objectId,receiptId:v.receiptId,receiptFile:receiptPrefix+filename,bundleSha256:cite.bundleSha256,integrity:v.integrity}];
  }));
}
