/** Pure helpers shared by offline document exports. */
export function exportColorHex(input:string):string|undefined{
 const value=input.trim().toLowerCase();
 if(/^#[0-9a-f]{6}$/.test(value))return value.slice(1).toUpperCase();
 if(/^#[0-9a-f]{3}$/.test(value))return [...value.slice(1)].map(ch=>ch+ch).join("").toUpperCase();
 const match=/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/.exec(value);
 if(!match)return undefined;
 const channels=match.slice(1).map(Number);
 if(channels.some(n=>n>255))return undefined;
 return channels.map(n=>n.toString(16).padStart(2,"0")).join("").toUpperCase();
}
export function xmlSafeExportText(text:string):string{
 return Array.from(text,ch=>{
  const n=ch.codePointAt(0)!;
  return n===9||n===10||n===13||(n>=32&&n<=0xd7ff)||(n>=0xe000&&n<=0xfffd)||(n>=0x10000&&n<=0x10ffff)?ch:"\uFFFD";
 }).join("");
}
export type ExportContentPart<T>={kind:"inline";nodes:T[]}|{kind:"block";node:T};
/** Keep inline runs and nested blocks in original order. */
export function splitExportContent<T>(children:readonly T[],isBlock:(node:T)=>boolean):ExportContentPart<T>[]{
 const parts:ExportContentPart<T>[]=[];
 let inline:T[]=[];
 const flush=()=>{if(inline.length)parts.push({kind:"inline",nodes:inline});inline=[];};
 for(const node of children){
  if(isBlock(node)){flush();parts.push({kind:"block",node});}
  else inline.push(node);
 }
 flush();return parts;
}
export function exportWordAlignment(value:string,rtl:boolean):"left"|"right"|"center"|"both"|undefined{
 if(value==="justify")return "both";
 if(value==="left"||value==="right"||value==="center")return value;
 return rtl?"right":undefined;
}
