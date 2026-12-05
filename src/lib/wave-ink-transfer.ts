import {parseInk,serializeInk,isValidInkEncoding} from "./wave-ink";

/** Copy vector strokes only, kept in this JavaScript session, never shared
 * with Android clipboard, storage or another application. */
let savedInk:string|null=null;
export function copyWaveInk(encoded:unknown,indices?:readonly number[]):number{
 const strokes=parseInk(encoded);
 if(!strokes.length)return 0;
 let chosen=strokes;
 if(indices!==undefined){
  if(!indices.length||indices.length>strokes.length)return 0;
  const snapshot=Array.from(indices);
  if(snapshot.length!==indices.length||new Set(snapshot).size!==snapshot.length||
     snapshot.some(i=>!Number.isSafeInteger(i)||i<0||i>=strokes.length))return 0;
  const selected=new Set(snapshot);
  chosen=strokes.filter((_,i)=>selected.has(i));
 }
 try{savedInk=serializeInk(chosen);return chosen.length;}catch{return 0;}
}
/** Append strokes without touching existing strokes or binary photo data.
 * parseInk/serializeInk enforce the original limits of 120 strokes / 120 KB. */
export function pasteWaveInk(encoded:unknown):string|null{
 if(!savedInk)return null;
 const copy=parseInk(savedInk);
 if(!copy.length)return null;
 const existing=parseInk(encoded);
 // Invalid nonempty ink must not be silently replaced by the clipboard.
 if(encoded!==undefined&&encoded!==null&&!isValidInkEncoding(encoded))return null;
 if(existing.length+copy.length>120)return null;
 try{return serializeInk([...existing,...copy]);}
 catch{return null;}
}
