// Strict, intentionally small SubRip subset: UTF-8, numeric cue ids, HH:MM:SS,mmm.
// Preserve multiline captions and literal markup; no text interpretation.
const stamp = /^(\d{2}):(\d{2}):(\d{2}),(\d{3})$/;
export function parseTimestamp(s){
  const m=stamp.exec(s);
  if(!m||Number(m[2])>=60||Number(m[3])>=60)throw new Error('Invalid SubRip timestamp: '+s);
  return Number(m[1])*3600000+Number(m[2])*60000+Number(m[3])*1000+Number(m[4]);
}
export function parseSrt(input){
  const src = typeof input==='string' ? input : new TextDecoder('utf-8',{fatal:true}).decode(input);
  const normalized = src.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/^\n+|\n+$/g,'');
  if(!normalized)return [];
  if(normalized.includes('\0'))throw new Error('NUL is not supported in SubRip');
  const seen=new Set();
  return normalized.split(/\n[ \t]*\n+/).map((block,i)=>{
    const [id,timing,...lines]=block.split('\n');
    if(!/^[1-9]\d*$/.test(id)||seen.has(id))throw new Error('Invalid or duplicate cue id at block '+(i+1));
    seen.add(id);
    const m=/^(\d{2}:\d{2}:\d{2},\d{3})[ \t]+-->[ \t]+(\d{2}:\d{2}:\d{2},\d{3})$/.exec(timing??'');
    if(!m)throw new Error('Unsupported SubRip timing at cue '+id);
    const start=parseTimestamp(m[1]),end=parseTimestamp(m[2]),text=lines.join('\n');
    if(end<=start||!text.trim())throw new Error('Invalid cue interval or empty text at cue '+id);
    return {id,start,end,text};
  });
}
