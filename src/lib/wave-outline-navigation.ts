import type {Editor} from "@tiptap/react";
import {NodeSelection,Selection} from "@tiptap/pm/state";
/** Navigate without constructing a TextSelection at a non-text boundary.
 * Open containing folds and select the destination in one transaction.
 * Read-only notes must never be modified by navigation. */
export function revealOutlinePosition(editor:Editor,pos:number,selectHeader=false):boolean{
 if(editor.isDestroyed)return false;
 const {state,view}=editor,{doc}=state;
 if(!Number.isSafeInteger(pos)||pos<0||pos>doc.content.size)return false;
 const $pos=doc.resolve(pos);
 // The outline passes the position just inside the selected fold. Select
 // that exact header, opening only its ancestors, not the target itself.
 const header=selectHeader&&$pos.parent.type.name==="waveFold"&&$pos.parentOffset===0
  ?$pos.before():undefined;
 if(selectHeader&&header===undefined)return false;
 const updates:{pos:number;attrs:Record<string,unknown>}[]=[];
 for(let depth=1;depth<=$pos.depth;depth++){
  const node=$pos.node(depth);
  if(node.type.name==="waveFold"&&node.attrs.collapsed&&$pos.before(depth)!==header)
   updates.push({pos:$pos.before(depth),attrs:{...node.attrs,collapsed:false}});
 }
 if(updates.length&&!editor.isEditable)return false;
 let tr=state.tr;
 for(const item of updates)tr=tr.setNodeMarkup(item.pos,undefined,item.attrs);
 const target=tr.doc.resolve(pos);
 const node=target.nodeAfter;
 const headerNode=header===undefined?undefined:tr.doc.nodeAt(header);
 let selection=header!==undefined&&headerNode&&NodeSelection.isSelectable(headerNode)
  ?NodeSelection.create(tr.doc,header)
  :node?.type.name==="wavePageBreak"&&NodeSelection.isSelectable(node)
   ?NodeSelection.create(tr.doc,pos)
   :Selection.findFrom(target,1)??Selection.findFrom(target,-1);
 if(!selection)return false;
 // A search near a non-text boundary may otherwise land in a different,
 // still-collapsed descendant. Do not leave the caret hidden.
 for(let depth=1;depth<=selection.$from.depth;depth++){
  const ancestor=selection.$from.node(depth);
  if(ancestor.type.name==="waveFold"&&ancestor.attrs.collapsed&&NodeSelection.isSelectable(ancestor)){
   selection=NodeSelection.create(tr.doc,selection.$from.before(depth));break;
  }
 }
 tr.setSelection(selection);
 if(!updates.length)tr.setMeta("addToHistory",false);
 view.dispatch(tr.scrollIntoView());
 view.focus();
 return true;
}
