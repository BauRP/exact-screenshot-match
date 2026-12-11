import type {Mark,Node as PMNode,ResolvedPos} from "@tiptap/pm/model";
import {TextSelection,type EditorState,type Transaction} from "@tiptap/pm/state";
import {opaquePaperHex} from "./note-caret-color";

export type WaveFormatSelection={doc:PMNode;from:number;to:number;anchor:number;head:number;marks:readonly Mark[]|null};

/** ProseMirror positions count UTF-16 code units. Marks must not divide
 * a supplementary character into two invalid text nodes. */
export function safeWaveMarkBoundary(at:ResolvedPos):boolean{
 if(!at.parent.inlineContent)return false;
 const offset=at.parentOffset;
 if(offset<=0||offset>=at.parent.content.size)return true;
 const left=at.parent.textBetween(offset-1,offset,"","\uFFFC");
 const right=at.parent.textBetween(offset,offset+1,"","\uFFFC");
 return !(/[\uD800-\uDBFF]$/.test(left)&&/^[\uDC00-\uDFFF]/.test(right));
}

/** A visible range can have a folded subtree between its endpoints.
 * Reject it rather than silently styling the hidden children. */
function visibleFormatRange(doc:PMNode,anchor:ResolvedPos,head:ResolvedPos):boolean{
 if(!safeWaveMarkBoundary(anchor)||!safeWaveMarkBoundary(head))return false;
 for(const at of [anchor,head]){
  for(let d=1;d<=at.depth;d++)if(at.node(d).type.name==="waveFold"&&at.node(d).attrs.collapsed===true)return false;
 }
 const from=Math.min(anchor.pos,head.pos),to=Math.max(anchor.pos,head.pos);
 let visible=true;
 if(from<to)doc.nodesBetween(from,to,node=>{
  if(!visible)return false;
  if(node.type.name==="waveFold"&&node.attrs.collapsed===true){visible=false;return false;}
 });
 return visible;
}

/** Formatting is a text operation, not a conversion of a selected atom
 * into a nearby text selection. Preserve direction and cursor marks. */
export function captureWaveFormatSelection(state:EditorState):WaveFormatSelection|null{
 const sel=state.selection;
 if(!(sel instanceof TextSelection)||!visibleFormatRange(state.doc,sel.$anchor,sel.$head))return null;
 return {doc:state.doc,from:sel.from,to:sel.to,anchor:sel.anchor,head:sel.head,marks:sel.empty?state.storedMarks:null};
}

export function resolveWaveFormatSelection(state:EditorState,saved:WaveFormatSelection|null):WaveFormatSelection|null{
 if(!captureWaveFormatSelection(state))return null;
 if(!saved)return captureWaveFormatSelection(state);
 if(saved.doc!==state.doc||!Number.isSafeInteger(saved.anchor)||!Number.isSafeInteger(saved.head)||
    saved.from!==Math.min(saved.anchor,saved.head)||saved.to!==Math.max(saved.anchor,saved.head)||
    saved.from<0||saved.to>state.doc.content.size)return null;
 const anchor=state.doc.resolve(saved.anchor),head=state.doc.resolve(saved.head);
 if(!visibleFormatRange(state.doc,anchor,head))return null;
 return saved;
}

/** Only non-positional transactions can refresh a cached range without
 * a new selection event. Never carry marks from a different cursor. */
export function refreshWaveFormatSelection(state:EditorState,tr:Transaction,saved:WaveFormatSelection|null):WaveFormatSelection|null{
 if(!saved)return null;
 const current=captureWaveFormatSelection(state);
 if(!current)return null;
 if(saved.doc!==tr.before||saved.anchor!==current.anchor||saved.head!==current.head)return saved;
 if(tr.docChanged){
  let positional=false;
  for(const map of tr.mapping.maps)map.forEach(()=>{positional=true;});
  if(positional)return saved;
 }
 return current;
}

export type WaveTextStyle={fontFamily:string|null;fontSize:number|null;color:string|null};

/** Report the common style of the selected text. Missing font/size and
 * mixed values have no active choice. Plain text uses the note's ink.
 * Stored marks describe the next typed character, including an empty
 * stored-marks array after clearing formatting. */
export function selectedWaveTextStyle(state:EditorState,defaultInk:string):WaveTextStyle{
 const empty:WaveTextStyle={fontFamily:null,fontSize:null,color:defaultInk};
 const range=captureWaveFormatSelection(state);
 if(!range)return empty;
 const read=(marks:readonly Mark[]):WaveTextStyle=>{
  const attrs=marks.find(mark=>mark.type.name==="textStyle")?.attrs;
  const raw=typeof attrs?.fontSize==="string"?/^([0-9]+(?:\.[0-9]+)?)px$/i.exec(attrs.fontSize.trim()):null;
  const size=raw?Number(raw[1]):null;
  return {fontFamily:typeof attrs?.fontFamily==="string"&&attrs.fontFamily.trim()?attrs.fontFamily:null,
   fontSize:size!==null&&Number.isFinite(size)&&size>0?size:null,
   color:typeof attrs?.color==="string"&&attrs.color.trim()?attrs.color:defaultInk};
 };
 if(range.from===range.to)return read(state.storedMarks??state.selection.$from.marks());
 let result:WaveTextStyle|undefined;
 state.doc.nodesBetween(range.from,range.to,(node)=>{
  if(!node.isText)return;
  const style=read(node.marks);
  if(!result){result=style;return;}
  if(result.fontFamily!==style.fontFamily)result.fontFamily=null;
  if(result.fontSize!==style.fontSize)result.fontSize=null;
  // Equivalent exact opaque CSS colors are one selected color, not
  // a mixed choice. Keep the first stored representation unchanged.
  const colorKey=(color:string|null)=>color===null?null:opaquePaperHex(color)??color.toLowerCase();
  if(colorKey(result.color)!==colorKey(style.color))result.color=null;
 });
 return result??empty;
}
