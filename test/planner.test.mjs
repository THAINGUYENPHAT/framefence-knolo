import {test} from 'node:test';
import assert from 'node:assert/strict';
import {plan} from '../src/planner.mjs';
const setup=(cues,segments=[{start:0,end:4000,dest:0,p:1,q:1},{start:6000,end:10000,dest:4000,p:2,q:1}],duration=6000)=>({sourceClock:'source_ms',outputClock:'output_ms',duration,segments,cues});
const c=(id,start,end,text='Synthetic caption')=>({id,start,end,text});
test('wholly retained source cue maps at normal speed',()=>assert.deepEqual(plan(setup([c('a',100,1000)])).rows[0].mapped,{start:100,end:1000,text:'Synthetic caption'}));
test('half-open boundary retains first side',()=>assert.equal(plan(setup([c('a',2500,4000)])).rows[0].status,'PASS'));
test('later segment maps at 2x speed',()=>assert.equal(plan(setup([c('a',7000,8200)])).rows[0].mapped.end,5100));
test('whole gap disappears with trace',()=>assert.equal(plan(setup([c('a',4400,5500)])).rows[0].status,'DROP'));
test('partial cut requires review, never clone text',()=>assert.equal(plan(setup([c('a',3500,4800)])).rows[0].mapped,null));
test('adjacent retained segments still require cross-cut review',()=>assert.equal(plan(setup([c('a',3500,7000)])).rows[0].status,'REVIEW'));
test('fractional clock outward rounding',()=>assert.deepEqual(plan(setup([c('a',1,1501)],[{start:0,end:3000,dest:0,p:3,q:2}],2000)).rows[0].mapped,{start:0,end:1001,text:'Synthetic caption'}));
test('short mapped cue requires review',()=>assert.equal(plan(setup([c('a',7000,7200)])).rows[0].status,'REVIEW'));
test('global output bound throws',()=>assert.throws(()=>plan(setup([],undefined,2000)),/outside output/));
test('invalid clock throws',()=>assert.throws(()=>plan({...setup([]),sourceClock:'frames'}),/explicit/));
test('empty cue text rejected',()=>assert.equal(plan(setup([c('a',1,1000,'')])).rows[0].status,'REVIEW'));
test('overlapping output cues require both reviews',()=>assert.deepEqual(plan(setup([c('a',0,1800),c('b',1700,2600)])).rows.map(x=>x.status),['REVIEW','REVIEW']));
test('shared exact boundary is okay',()=>assert.deepEqual(plan(setup([c('a',0,1000),c('b',1000,2000)])).rows.map(x=>x.status),['PASS','PASS']));
test('outward rounding can cause overlap at fractional boundary',()=>assert.deepEqual(plan(setup([c('a',0,1001),c('b',1001,2000)],[{start:0,end:3000,dest:0,p:3,q:2}],2000)).rows.map(x=>x.status),['REVIEW','REVIEW']));
test('overlapping source intervals are rejected',()=>assert.throws(()=>plan(setup([],[{start:0,end:2000,dest:0,p:1,q:1},{start:1500,end:3000,dest:3000,p:1,q:1}])),/overlapping start/));
test('duplicate IDs rejected',()=>assert.throws(()=>plan(setup([c('a',0,800),c('a',1000,1800)])),/unique/));
test('no publication permission even all accepted',()=>assert.equal(plan(setup([c('a',0,800)])).publishAuthorized,false));

test('independent cell-enumeration oracle: 5,292 retention/speed/cue combinations',()=>{
  const unit=250, N=6;
  let count=0;
  for(let mask=1;mask<(1<<N);mask++){
    const runs=[];let i=0;
    while(i<N){
      if(!(mask&(1<<i))){i++;continue;}
      const first=i;while(i<N&&(mask&(1<<i)))i++;runs.push([first,i]);
    }
    for(const p of [1,2])for(const q of [1,2]){
      let dest=0;
      const segs=runs.map(([a,b])=>{const s={start:a*unit,end:b*unit,dest,p,q};dest+=Math.ceil((b-a)*unit*q/p);return s;});
      for(let start=0;start<N;start++)for(let end=start+1;end<=N;end++){
        const occupied=Array.from({length:end-start},(_,k)=>start+k);
        const kept=occupied.filter(k=>Boolean(mask&(1<<k)));
        const r=plan({sourceClock:'source_ms',outputClock:'output_ms',duration:dest,segments:segs,
          cues:[{id:'1',start:start*unit,end:end*unit,text:'synthetic'}]}).rows[0];
        if(kept.length===0){assert.equal(r.status,'DROP');assert.equal(r.mapped,null);}
        else if(kept.length!==occupied.length){assert.equal(r.status,'REVIEW');assert.equal(r.mapped,null);}
        else{
          const startRun=runs.findIndex(([a,b])=>a<=start&&start<b);
          const offset=runs.slice(0,startRun).reduce((n,[a,b])=>n+Math.ceil((b-a)*unit*q/p),0);
          const a=offset+Math.floor((start-runs[startRun][0])*unit*q/p);
          const b=offset+Math.ceil((end-runs[startRun][0])*unit*q/p);
          assert.deepEqual(r.mapped,{start:a,end:b,text:'synthetic'});
          assert.equal(r.status,b-a<500||b-a>7000?'REVIEW':'PASS');
        }
        count++;
      }
    }
  }
  assert.equal(count,5292);
});
