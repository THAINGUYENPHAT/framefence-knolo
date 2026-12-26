import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {resolve} from 'node:path';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const home=resolve(process.argv[2]||'.isolated/reader');
const out=resolve(process.argv[3]||'.isolated/retrieval.json');
const child=spawn(process.execPath,[resolve('node_modules/@knolo/mcp/bin/knolo-mcp.mjs'),'--config',resolve(home,'knolo-mcp.json')],{
  env:{PATH:process.env.PATH||'',HOME:home},stdio:['pipe','pipe','inherit']
});
const lines=createInterface({input:child.stdout});
const pending=new Map();
let id=0;
lines.on('line',line=>{let m;try{m=JSON.parse(line);}catch{return;}if(pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);clearTimeout(p.timer);if(m.error)p.reject(new Error(JSON.stringify(m.error)));else p.resolve(m.result);}});
child.on('exit',()=>{for(const p of pending.values()){clearTimeout(p.timer);p.reject(new Error('MCP exited'));}pending.clear();});
async function call(method,params){return new Promise((resolve,reject)=>{const idx=++id;const timer=setTimeout(()=>{pending.delete(idx);reject(new Error('MCP timeout '+method));},12000);pending.set(idx,{resolve,reject,timer});child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:idx,method,params})+'\n');});}
const payload=r=>r.structuredContent??JSON.parse(r.content.find(c=>c.type==='text').text);
try{
  await call('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'framefence-demo',version:'0.1.0'}});
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n');
  const queries=[['FF-CLOCK','retiming coordinate drift'],['FF-CUT','captions across edit cuts'],['FF-DURATION','boundary checks duration profile'],['FF-EXPORT','human controlled handoff']];
  const results=[];
  for(const [rule,query] of queries){
    const response=await call('tools/call',{name:'knolo_search',arguments:{query,imageIds:['skills'],limit:3}});
    assert.equal(response.isError??false,false); 
    const value=payload(response);
    results.push({rule,query,value});
  }
  writeFileSync(out,JSON.stringify(results,null,2)+'\n');
}finally{child.stdin.end();child.kill();lines.close();}
