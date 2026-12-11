import type {Editor} from "@tiptap/react";
import {NodeSelection} from "@tiptap/pm/state";
import {closeHistory} from "@tiptap/pm/history";
import {isValidInkEncoding,storedInkEncoding} from "./wave-ink";

/** Compare and write the current node, not a stale React NodeView snapshot.
 * Photo identity and the previous encoded lines must still match. This
 * prevents a late gesture, undo or paste from overwriting newer ink. */
export function commitLiveWaveInk(
 editor:Editor,getPos:()=>number|undefined,kind:"waveImage"|"waveDrawing",
 expected:string,next:string,imageId?:string,
):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing||!isValidInkEncoding(expected)||!isValidInkEncoding(next))return false;
 const {state,view}=editor;
 let pos:number|undefined;
 try{pos=getPos();}catch{return false;}
 if(typeof pos!=="number"||!Number.isSafeInteger(pos)||pos<0||pos>=state.doc.content.size)return false;
 const at=state.doc.resolve(pos);
 for(let depth=1;depth<=at.depth;depth++){
  const ancestor=at.node(depth);
  if(ancestor.type.name==="waveFold"&&ancestor.attrs.collapsed===true)return false;
 }
 const current=state.doc.nodeAt(pos),key=kind==="waveImage"?"ink":"strokes";
 if(!current||current.type.name!==kind||
    (kind==="waveImage"&&(!imageId||current.attrs.imageId!==imageId))||
    storedInkEncoding(current.attrs[key])!==expected)return false;
 if(expected===next)return true;
 const tr=closeHistory(state.tr).setNodeMarkup(pos,undefined,{...current.attrs,[key]:next});
 if(state.selection instanceof NodeSelection&&state.selection.from===pos)
  tr.setSelection(NodeSelection.create(tr.doc,pos));
 view.dispatch(tr);
 return true;
}
