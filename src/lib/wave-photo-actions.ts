import type {Editor} from "@tiptap/react";
import type {Node as PMNode} from "@tiptap/pm/model";
import {NodeSelection} from "@tiptap/pm/state";
import {closeHistory} from "@tiptap/pm/history";
import {safeImageDescription} from "./wave-image-description";

export type PhotoPatch={width:number}|{align:"left"|"center"|"right"}|{alt:string};

/** A photo control commits against the original attributes it displayed,
 * not against a stale render after Undo, a move or an external edit.
 * Merge only the validated field into the live node to preserve ink. */
export function commitLivePhotoAttributes(editor:Editor,getPos:()=>number|undefined,expected:PMNode,patch:PhotoPatch):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing||expected.type.name!=="waveImage"||!expected.attrs.imageId)return false;
 const {state,view}=editor;
 let pos:number|undefined;
 try{pos=getPos();}catch{return false;}
 if(typeof pos!=="number"||!Number.isSafeInteger(pos)||pos<0||pos>=state.doc.content.size)return false;
 const $pos=state.doc.resolve(pos);
 for(let depth=1;depth<=$pos.depth;depth++){
  const ancestor=$pos.node(depth);
  if(ancestor.type.name==="waveFold"&&ancestor.attrs.collapsed===true)return false;
 }
 const live=state.doc.nodeAt(pos);
 if(!live||live.type!==expected.type||live.attrs.imageId!==expected.attrs.imageId)return false;
 let key:"width"|"align"|"alt",value:number|string;
 if(!patch||typeof patch!=="object"||Array.isArray(patch)||Object.keys(patch).length!==1)return false;
 if(Object.prototype.hasOwnProperty.call(patch,"width")&&"width" in patch){
  if(!Number.isSafeInteger(patch.width)||patch.width<120||patch.width>720||
     live.attrs.align!==expected.attrs.align)return false;
  key="width";value=patch.width;
 }else if(Object.prototype.hasOwnProperty.call(patch,"align")&&"align" in patch){
  if(!["left","center","right"].includes(patch.align))return false;
  key="align";value=patch.align;
 }else if(Object.prototype.hasOwnProperty.call(patch,"alt")&&"alt" in patch){
  if(typeof patch.alt!=="string")return false;
  key="alt";value=safeImageDescription(patch.alt)||"Фото в заметке";
 }else return false;
 if(live.attrs[key]!==expected.attrs[key])return false;
 if(live.attrs[key]===value)return true;
 const tr=closeHistory(state.tr).setNodeMarkup(pos,undefined,{...live.attrs,[key]:value});
 if(state.selection instanceof NodeSelection&&state.selection.from===pos)
  tr.setSelection(NodeSelection.create(tr.doc,pos));
 view.dispatch(tr);
 return true;
}
