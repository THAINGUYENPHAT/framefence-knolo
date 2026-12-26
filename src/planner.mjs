const integer = (v,label) => {
  if (!Number.isSafeInteger(v)||v<0) throw new RangeError(label+' must be a nonnegative safe integer');
  return v;
};
const positive=(v,label)=>{integer(v,label);if(!v)throw new RangeError(label+' must be positive');return v;};
const divFloor=(n,d)=>n/d, divCeil=(n,d)=>(n+d-1n)/d;
const num=(v)=>{const n=Number(v);return integer(n,'mapped time');};
function mapped(s,x,end=false){
  const n=BigInt(x-s.start)*BigInt(s.q), d=BigInt(s.p);
  return num(BigInt(s.dest)+(end?divCeil(n,d):divFloor(n,d)));
}
export function plan(doc){
  if(doc.sourceClock!=='source_ms'||doc.outputClock!=='output_ms')throw new Error('FF-CLOCK: explicit source_ms/output_ms required');
  const duration=positive(doc.duration,'duration');
  if(!Array.isArray(doc.segments)||!doc.segments.length||!Array.isArray(doc.cues))throw new TypeError('segments and cues required');
  const segments=doc.segments.map((s,i)=>{
    ['start','end','dest'].forEach(k=>integer(s[k],`segment ${i} ${k}`));
    ['p','q'].forEach(k=>positive(s[k],`segment ${i} ${k}`));
    if(s.end<=s.start)throw new RangeError('empty segment');
    const destEnd=mapped(s,s.end,true);
    if(destEnd>duration)throw new RangeError('segment outside output');
    return {...s,destEnd};
  });
  for(const k of ['start','dest']){
    const endKey=k==='start'?'end':'destEnd';
    const sorted=[...segments].sort((a,b)=>a[k]-b[k]);
    for(let i=1;i<sorted.length;i++)if(sorted[i][k]<sorted[i-1][endKey])throw new RangeError('overlapping '+k+' segments');
  }
  const seen=new Set();
  const rows = doc.cues.map(c=>{
    if(typeof c.id!=='string'||!c.id||seen.has(c.id))throw new Error('unique cue ids required');
    seen.add(c.id);
    const result={id:c.id,status:'PASS',rules:['FF-CLOCK','FF-EXPORT'],reasons:[],mapped:null};
    const tag=(status,rule,msg)=>{result.status=status;if(!result.rules.includes(rule))result.rules.push(rule);result.reasons.push(msg);return result;};
    if(!Number.isSafeInteger(c.start)||!Number.isSafeInteger(c.end)||c.start<0||c.end<=c.start||typeof c.text!=='string'||!c.text.trim())return tag('REVIEW','FF-DURATION','invalid cue');
    const hits=segments.filter(s=>c.start<s.end&&c.end>s.start);
    if(!hits.length)return tag('DROP','FF-CUT','no retained source interval');
    if(hits.length!==1||c.start<hits[0].start||c.end>hits[0].end)return tag('REVIEW','FF-CUT','cue crosses a cut; do not invent text');
    const s=hits[0];
    const start=mapped(s,c.start), end=mapped(s,c.end,true);
    result.mapped={start,end,text:c.text};
    if(end>duration||end-start<500||end-start>7000)tag('REVIEW','FF-DURATION','outside example duration profile');
    return result;
  });
  const mappedRows=rows.filter(r=>r.mapped).sort((a,b)=>a.mapped.start-b.mapped.start||a.mapped.end-b.mapped.end);
  for(let i=0;i<mappedRows.length;i++)for(let j=i+1;j<mappedRows.length&&mappedRows[j].mapped.start<mappedRows[i].mapped.end;j++){
    for(const [a,b] of [[mappedRows[i],mappedRows[j]],[mappedRows[j],mappedRows[i]]]){
      a.status='REVIEW'; if(!a.rules.includes('FF-DURATION'))a.rules.push('FF-DURATION');
      a.reasons.push('overlap with '+b.id);
    }
  }
  return {profile:'FrameFence example 500–7000ms',duration,rows,readyForReview:true,publishAuthorized:false};
}
