import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,copyFileSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const home=mkdtempSync(join(tmpdir(),'framefence-reader-'));
const target=resolve(process.argv[2]||'reproduced-evidence');
mkdirSync(target,{recursive:false});
const image=resolve('evidence/skills.v5'), policy=resolve('evidence/policy.json');
const pin=JSON.parse(readFileSync('evidence/pins.json','utf8')).scopes.skills;
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
assert.equal(sha(image),pin.sha256);
const cmd=(file,args,expectSuccess=true)=>{
  const r=spawnSync(process.execPath,[resolve(file),...args],{env:{HOME:home,PATH:process.env.PATH||''},encoding:'utf8',timeout:15000});
  if(expectSuccess){assert.equal(r.status,0,r.stderr||r.stdout);return r.stdout;}
  assert.notEqual(r.status,0,'tampered image unexpectedly verified');
  return r.stderr||r.stdout;
};
const knolo=(args,ok=true)=>cmd('node_modules/@knolo/cli/bin/knolo.mjs',args,ok);
try{
  const localImage=join(home,'skills.v5'), localPolicy=join(home,'policy.json'), config=join(home,'knolo-mcp.json');
  copyFileSync(image,localImage);copyFileSync(policy,localPolicy);
  const verified=JSON.parse(knolo(['verify',localImage])); assert.equal(verified.verified,true); assert.equal(verified.stateRoot,pin.stateRoot);
  knolo(['mount','add','sha256:'+pin.sha256,'--path',localImage,'--policy',localPolicy,'--config',config,'--id','skills','--agent','reader','--audit-dir',join(home,'audit')]);
  const retrieval=join(home,'retrieval.json');
  cmd('src/retrieve.mjs',[home,retrieval]);
  const rows=JSON.parse(readFileSync(retrieval,'utf8'));
  const result=[];
  for(const {rule,query,value} of rows){
    const hit=value.hits.find(h=>h.excerpt.includes('# '+rule+' ')&&h.match==='all');
    assert.ok(hit,rule+' exact rule not retrieved'); assert.equal(hit.stateRoot,pin.stateRoot);
    const bundle=join(target,rule+'.receipt.json');
    knolo(['receipt','export',hit.receiptId,'--config',config,'--out',bundle,'--redact']);
    const verify=JSON.parse(knolo(['receipt','verify',bundle,'--pack',image]));
    assert.equal(verify.ok,true);assert.equal(verify.stateRoot,pin.stateRoot);assert.equal(verify.byteSha256,pin.sha256);
    assert.equal(verify.redactedCaller,true);
    const cite=JSON.parse(knolo(['receipt','cite',bundle,'--pack',image]));
    assert.equal(cite.pack.byteSha256,pin.sha256);
    writeFileSync(join(target,rule+'.verify.json'),JSON.stringify(verify,null,2)+'\n');
    writeFileSync(join(target,rule+'.cite.json'),JSON.stringify(cite,null,2)+'\n');
    result.push({rule,query,receipt:rule+'.receipt.json',verification:verify.ok,integrity:verify.integrity,ruleObjectId:hit.objectId,match:hit.match});
  }
  const corrupt=join(home,'tampered.v5'), bytes=readFileSync(localImage);bytes[bytes.length-1]^=1;writeFileSync(corrupt,bytes);
  knolo(['receipt','verify',join(target,'FF-CLOCK.receipt.json'),'--pack',corrupt],false);
  writeFileSync(join(target,'summary.json'),JSON.stringify({pin,exactRuleReceipts:result,tamperRejected:true,privacy:'synthetic queries, caller-redacted; no private records',limitation:'Receipt verifies retrieval integrity, not cue truth or permission to publish.'},null,2)+'\n');
  console.log('Verified four exact rule receipts and citations; one-byte tamper rejected.');
}finally{rmSync(home,{recursive:true,force:true});}
