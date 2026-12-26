import {plan} from './planner.mjs';
import {readFileSync} from 'node:fs';
const fixture={sourceClock:'source_ms',outputClock:'output_ms',duration:6000,segments:[
  {start:0,end:4000,dest:0,p:1,q:1},
  {start:6000,end:10000,dest:4000,p:2,q:1}
],cues:[
 {id:'A',start:100,end:1100,text:'The first tile is ready.'},
 {id:'B',start:3400,end:4700,text:'Leave space between the tiles.'},
 {id:'C',start:4700,end:5600,text:'Discard this example.'},
 {id:'D',start:7000,end:8200,text:'Check the next tile.'},
 {id:'E',start:8800,end:9000,text:'Done.'}
]};
const report=plan(fixture);
const receipts=JSON.parse(readFileSync('evidence/receipts/summary.json','utf8'));
const linked=report.rows.map(row=>({...row,verifiedRulePointers:row.rules.map(rule=>{
 const found=receipts.exactRuleReceipts.find(x=>x.rule===rule);
 if(!found?.verification)throw new Error('Missing verified rule '+rule);
 return {rule,receipt:'evidence/receipts/'+found.receipt,objectId:found.ruleObjectId};
})}));
console.log(JSON.stringify({...report,rows:linked},null,2));
