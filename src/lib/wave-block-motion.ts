import { Fragment, type Node as PMNode, type ResolvedPos } from "@tiptap/pm/model";
import {topLevelPageRanges} from "./wave-page-actions";
import {selectedFoldSection} from "./wave-section-batch";
import {NodeSelection,TextSelection,Selection,type Transaction} from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import {closeHistory} from "@tiptap/pm/history";

/** Keep the caret/selection inside relocated nodes, not on the block that
 * later occupies the old position. Unrelated NodeView selections are ignored. */
function retainMovedSelection(tr:Transaction,selection:Selection,from:number,to:number,at:number):void{
 if(selection.from<from||selection.to>to)return;
 const offset=at-from;
 if(selection instanceof NodeSelection)tr.setSelection(NodeSelection.create(tr.doc,selection.from+offset));
 else if(selection instanceof TextSelection)
  tr.setSelection(TextSelection.create(tr.doc,selection.anchor+offset,selection.head+offset));
}
/** A Fragment has no offsetAt API; sum child sizes in the active schema. */
export function waveChildOffset(parent:PMNode,index:number):number {
  let offset=0;
  for(let i=0;i<index;i++)offset+=parent.child(i).nodeSize;
  return offset;
}


/**
 * Reorder only direct siblings inside the same parent. Never splice through a
 * folded section, list, table or other ProseMirror container.
 * A single transaction keeps the operation in the editor undo history.
 */
export function moveWaveBlock(
  editor: Editor,
  getPos: () => number | undefined,
  direction: "up" | "down",
): boolean {
  if (!editor.isEditable || editor.isDestroyed || (direction!=="up"&&direction!=="down")) return false;
  let position:number|undefined;
  try{position=getPos();}catch{return false;}
  if (typeof position !== "number" || !Number.isSafeInteger(position)) return false;

  const { state, view } = editor;
  const doc = state.doc;
  if (position < 0 || position >= doc.content.size) return false;

  const resolved = doc.resolve(position);
  if(insideCollapsedFold(resolved))return false;
  const parent = resolved.parent;
  const index = resolved.index();
  const siblingOffset = resolved.parentOffset;

  // getPos() must be a node boundary at this depth.
  if (index >= parent.childCount) return false;
  if (waveChildOffset(parent,index) !== siblingOffset) return false;

  const nextIndex = direction === "up" ? index - 1 : index + 1;
  if (nextIndex < 0 || nextIndex >= parent.childCount) return false;

  const current = parent.child(index);
  const neighbor = parent.child(nextIndex);
  // Explicit page dividers own their page: never drag a single block past
  // a divider with a generic block action. Use page movement instead.
  if(current.type.name==="wavePageBreak"||neighbor.type.name==="wavePageBreak")return false;
  const from = direction === "up" ? position - neighbor.nodeSize : position;
  const to = direction === "up" ? position + current.nodeSize : position + current.nodeSize + neighbor.nodeSize;
  const firstIndex = Math.min(index, nextIndex);
  const replacement = direction === "up"
    ? Fragment.fromArray([current, neighbor])
    : Fragment.fromArray([neighbor, current]);

  if (from < 0 || to > doc.content.size ||
      !parent.canReplace(firstIndex, firstIndex + 2, replacement)) return false;

  const tr=state.tr.replaceWith(from,to,replacement);
  retainMovedSelection(tr,state.selection,position,position+current.nodeSize,
   position+(direction==="up"?-neighbor.nodeSize:neighbor.nodeSize));
  view.dispatch(tr.scrollIntoView());
  return true;
}

/** Find the editable block containing the caret without crossing a table or
 * unrelated nested container. Only document and WaveFold are reorderable. */
/** A caret inside a table, list or callout is not an implicit command to
 * move or duplicate its whole enclosing block. WaveFold is the only safe
 * intermediate container for direct sibling block operations. */
function insideCollapsedFold($pos:ResolvedPos):boolean{
 for(let depth=1;depth<=$pos.depth;depth++){
  const node=$pos.node(depth);
  if(node.type.name==="waveFold"&&node.attrs.collapsed===true)return true;
 }
 return false;
}
function insideUnsupportedContainer($pos:ResolvedPos):boolean{
 if(insideCollapsedFold($pos))return true;
 for(let depth=1;depth<$pos.depth;depth++){
  if($pos.node(depth).type.name!=="waveFold")return true;
 }
 return false;
}
export function selectedWaveBlockPos(editor:Editor):number|undefined {
 const {selection}=editor.state,{$from}=selection;
 if(insideUnsupportedContainer($from))return undefined;
 // If the other end of a text selection is in a table, another section, or
 // another page, it cannot be treated as a single block at the starting caret.
 if(!selection.empty){
  const range=selectedWaveSiblingRange(editor);
  if(!range||range.end-range.start!==1)return undefined;
 }
 for(let depth=$from.depth;depth>=0;depth--){
  const parent=$from.node(depth);
  if(parent.type.name!=="doc"&&parent.type.name!=="waveFold")continue;
  const index=$from.index(depth);
  if(index>=parent.childCount)return undefined;
  return $from.start(depth)+waveChildOffset(parent,index);
 }
 return undefined;
}
/** Determine whole direct siblings covered by the visible selection.
 * Whitespace edges count only for a block whose actual content is selected.
 * The deepest common doc/WaveFold ancestor keeps nested content together. */
export function selectedWaveSiblingRange(editor:Editor):{from:number;to:number;start:number;end:number;depth:number}|undefined{
 const {selection}=editor.state;
 if(selection.empty)return undefined;
 const {$from,$to}=selection;
 if(insideUnsupportedContainer($from)||insideUnsupportedContainer($to))return undefined;
 for(let depth=Math.min($from.depth,$to.depth);depth>=0;depth--){
  if($from.node(depth)!==$to.node(depth)||$from.start(depth)!==$to.start(depth))continue;
  const parent=$from.node(depth);
  if(parent.type.name!=="doc"&&parent.type.name!=="waveFold")continue;
  const base=$from.start(depth);
  let offset=0,start=-1,end=-1,from=0,to=0;
  for(let index=0;index<parent.childCount;index++){
   const node=parent.child(index),begin=base+offset,finish=begin+node.nodeSize;
   if(selection.from<finish&&selection.to>begin){
    if(start<0){start=index;from=begin;}
    end=index+1;to=finish;
   }
   offset+=node.nodeSize;
  }
  if(start>=0)return {from,to,start,end,depth};
 }
 return undefined;
}

/** Move a contiguous multi-block selection without splitting rich nodes,
 * changing attachment IDs or rearranging top-level page boundaries. */
export function moveSelectedWaveBlock(editor:Editor,direction:"up"|"down"):boolean{
 if(!editor.isEditable||editor.isDestroyed||(direction!=="up"&&direction!=="down"))return false;
 const range=selectedWaveSiblingRange(editor);
 if(range&&range.end-range.start>1){
  const {state,view}=editor,{doc}=state;
  const parent=state.selection.$from.node(range.depth);
  const neighborIndex=direction==="up"?range.start-1:range.end;
  if(neighborIndex<0||neighborIndex>=parent.childCount)return false;
  const selected=parent.content.cut(
   waveChildOffset(parent,range.start),waveChildOffset(parent,range.end));
  if(selected.content.some(node=>node.type.name==="wavePageBreak"))return false;
  const neighbor=parent.child(neighborIndex);
  if(neighbor.type.name==="wavePageBreak")return false;
  const swapped=direction==="up"
   ?selected.append(Fragment.from(neighbor))
   :Fragment.from(neighbor).append(selected);
  const first=direction==="up"?neighborIndex:range.start;
  const last=direction==="up"?range.end:neighborIndex+1;
  if(!parent.canReplace(first,last,swapped))return false;
  const from=direction==="up"?range.from-neighbor.nodeSize:range.from;
  const to=direction==="up"?range.to:range.to+neighbor.nodeSize;
  if(from<0||to>doc.content.size)return false;
  const tr=state.tr.replaceWith(from,to,swapped);
  retainMovedSelection(tr,state.selection,range.from,range.to,
   range.from+(direction==="up"?-neighbor.nodeSize:neighbor.nodeSize));
  view.dispatch(tr.scrollIntoView());
  return true;
 }
 const pos=selectedWaveBlockPos(editor);
 return typeof pos==="number"&&moveWaveBlock(editor,()=>pos,direction);
}

/** Outdent one direct child from a folded section as a real sibling. Keep
 * a placeholder if it was the section's only child, because block+ is required.
 * No flattening or text reconstruction: all descendants, styles and files stay
 * attached to their original ProseMirror nodes. */
export function liftWaveBlock(editor:Editor,getPos:()=>number|undefined):boolean{
 if(!editor.isEditable||editor.isDestroyed)return false;
 let pos:number|undefined;
 try{pos=getPos();}catch{return false;}
 if(typeof pos!=="number"||!Number.isSafeInteger(pos)||pos<0||pos>=editor.state.doc.content.size)return false;
 const $pos=editor.state.doc.resolve(pos),index=$pos.index();
 if(index>=$pos.parent.childCount||waveChildOffset($pos.parent,index)!==$pos.parentOffset)return false;
 return liftWaveSiblingRange(editor,pos,pos+$pos.parent.child(index).nodeSize);
}
/** Move the selected sibling group out of its section without splitting nodes.
 * Keep the section's title and an empty paragraph if every child was moved. */
function liftWaveSiblingRange(editor:Editor,from:number,to:number):boolean{
 if(!editor.isEditable||editor.isDestroyed)return false;
 const {state,view}=editor,{doc,schema}=state;
 if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from<0||to<=from||to>doc.content.size)return false;
 const $from=doc.resolve(from),$to=doc.resolve(to),section=$from.parent;
 if(insideCollapsedFold($from)||insideCollapsedFold($to))return false;
 if(section.type.name!=="waveFold"||$from.depth<1||$from.depth!==$to.depth||section!==$to.parent||$from.start()!==$to.start())return false;
 const first=$from.index(),last=$to.index();
 if(first>=last||waveChildOffset(section,first)!==$from.parentOffset||waveChildOffset(section,last)!==$to.parentOffset)return false;
 const moving=section.content.cut($from.parentOffset,$to.parentOffset);
 if(!moving.childCount||moving.content.some(node=>node.type.name==="wavePageBreak"))return false;
 const sectionStart=$from.before($from.depth),outer=doc.resolve(sectionStart),outerIndex=outer.index();
 const remaining=section.content.cut(0,$from.parentOffset).append(section.content.cut($to.parentOffset));
 const filler=schema.nodes.paragraph;
 if(!remaining.childCount&&!filler)return false;
 const nextSection=section.copy(remaining.childCount?remaining:Fragment.from(filler.create()));
 const replacement=Fragment.from(nextSection).append(moving);
 if(!nextSection.type.validContent(nextSection.content)||!outer.parent.canReplace(outerIndex,outerIndex+1,replacement))return false;
 const tr=state.tr.replaceWith(sectionStart,sectionStart+section.nodeSize,replacement);
 retainMovedSelection(tr,state.selection,from,to,sectionStart+nextSection.nodeSize);
 view.dispatch(tr.scrollIntoView());
 return true;
}
export function liftSelectedWaveBlocks(editor:Editor):boolean{
 if(!editor.isEditable||editor.isDestroyed)return false;
 const group=selectedWaveSiblingRange(editor);
 if(group&&group.end-group.start>1)return liftWaveSiblingRange(editor,group.from,group.to);
 return liftWaveBlock(editor,()=>selectedWaveBlockPos(editor));
}

/** Count the deepest WaveFold chain within a movable subtree, including its root. */
function maxWaveFoldLevels(node:PMNode):number{
 let deepest=0;
 node.forEach(child=>{deepest=Math.max(deepest,maxWaveFoldLevels(child));});
 return (node.type.name==="waveFold"?1:0)+deepest;
}
/** Place the selected block inside the immediately preceding folded section.
 * All node content (including images, audio references and marks) is reused.
 * ProseMirror schema validation rejects forbidden parent/child combinations. */
/** Resolve only direct siblings of a document or section. */
function movableWaveRange(editor:Editor):{from:number;to:number;start:number;end:number;parent:PMNode}|undefined{
 const group=selectedWaveSiblingRange(editor);
 if(group&&group.end-group.start>1)return {...group,parent:editor.state.selection.$from.node(group.depth)};
 const pos=selectedWaveBlockPos(editor);
 if(pos===undefined)return undefined;
 const $pos=editor.state.doc.resolve(pos),parent=$pos.parent,index=$pos.index();
 if(index>=parent.childCount||waveChildOffset(parent,index)!==$pos.parentOffset)return undefined;
 return {from:pos,to:pos+parent.child(index).nodeSize,start:index,end:index+1,parent};
}
export function nestSelectedWaveBlock(editor:Editor):boolean{
 if(!editor.isEditable||editor.isDestroyed)return false;
 const range=movableWaveRange(editor);
 if(!range||range.start<1)return false;
 const {state,view}=editor,{parent,from,to,start,end}=range;
 const previous=parent.child(start-1);
 const moving=parent.content.cut(waveChildOffset(parent,start),waveChildOffset(parent,end));
 if(previous.type.name!=="waveFold"||moving.content.some(node=>node.type.name==="wavePageBreak"))return false;
 const $pos=state.doc.resolve(from);
 let nestedDepth=0;
 for(let i=0;i<=$pos.depth;i++)if($pos.node(i).type.name==="waveFold")nestedDepth++;
 if(moving.content.some(node=>nestedDepth+1+maxWaveFoldLevels(node)>5))return false;
 const childContent=previous.content.append(moving);
 if(!previous.type.validContent(childContent))return false;
 const wrapped=previous.type.create({...previous.attrs,collapsed:false},childContent,previous.marks);
 if(!parent.canReplace(start-1,end,Fragment.from(wrapped)))return false;
 const at=from-previous.nodeSize;
 const tr=state.tr.replaceWith(at,to,wrapped);
 retainMovedSelection(tr,state.selection,from,to,at+1+previous.content.size);
 view.dispatch(tr.scrollIntoView());
 return true;
}
/** Resolve direct content inside a single quote. Keep the quote wrapper,
 * never treat text inside an unrelated list/table/fold as an implicit
 * selection of the entire quote. */
function selectedQuoteCalloutRange(editor:Editor):{from:number;to:number;start:number;end:number;parent:PMNode}|undefined{
 const {selection}=editor.state,{$from,$to}=selection;
 if(insideCollapsedFold($from)||insideCollapsedFold($to))return undefined;
 for(const at of [$from,$to]){
  for(let d=1;d<at.depth;d++)if(!["blockquote","waveFold"].includes(at.node(d).type.name))return undefined;
 }
 // Ending at the first caret of the next direct paragraph does not
 // include that paragraph. Resolve the preceding text end only when
 // it is genuinely inside the same quote.
 let end=$to;
 if(selection instanceof TextSelection&&!selection.empty&&$to.parentOffset===0&&$to.depth>1&&
    $to.node($to.depth-1).type.name==="blockquote"){
  const candidate=editor.state.doc.resolve($to.before()-1);
  if(candidate.pos>=$from.pos&&candidate.depth===$to.depth&&candidate.parent.isTextblock&&
     candidate.start(candidate.depth-1)===$to.start($to.depth-1))end=candidate;
 }
 const range=$from.blockRange(end,parent=>parent.type.name==="blockquote");
 if(!range||range.parent.type.name!=="blockquote"||range.startIndex>=range.endIndex)return undefined;
 return {from:range.start,to:range.end,start:range.startIndex,end:range.endIndex,parent:range.parent};
}
/** Group selected existing content into a new section or information block.
 * The original rich nodes are retained; no HTML conversion or media copying. */
export function wrapSelectedWaveBlocks(editor:Editor,kind:"fold"|"callout",callout:"important"|"tip"|"warning"|"info"="important"):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing)return false;
 if(kind!=="fold"&&kind!=="callout")return false;
 if(kind==="callout"&&!["important","tip","warning","info"].includes(callout))return false;
 const quoteRange=kind==="callout"?selectedQuoteCalloutRange(editor):undefined;
 const range=quoteRange??movableWaveRange(editor);
 if(!range)return false;
 const {state,view}=editor,{parent,from,to,start,end}=range;
 const moving=parent.content.cut(waveChildOffset(parent,start),waveChildOffset(parent,end));
 if(!moving.childCount||moving.content.some(node=>node.type.name==="wavePageBreak"))return false;
 if(kind==="callout"){
  let protectedChild=false;
  // A quote can itself contain an information box. Apply the existing
  // no-nested-callout rule throughout the selected subtree, not just
  // its direct children; preserve the already formatted inner box.
  moving.descendants(node=>{
   if(node.type.name==="waveFold"||node.type.name==="waveCallout")protectedChild=true;
   return !protectedChild;
  });
  if(protectedChild)return false;
 }
 const type=state.schema.nodes[kind==="fold"?"waveFold":"waveCallout"];
 if(!type||!type.validContent(moving))return false;
 const $pos=state.doc.resolve(from);
 let depth=0;
 for(let i=0;i<=$pos.depth;i++)if($pos.node(i).type.name==="waveFold")depth++;
 if(kind==="fold"&&moving.content.some(node=>depth+1+maxWaveFoldLevels(node)>5))return false;
 const wrapper=type.create(kind==="fold"?{title:"Новый раздел",collapsed:false}:{kind:callout},moving);
 if(!parent.canReplace(start,end,Fragment.from(wrapper)))return false;
 const tr=(kind==="callout"?closeHistory(state.tr):state.tr).replaceWith(from,to,wrapper);
 // The exclusive range can end one position outside the wrapped
 // children. Keep a forward or reversed selection inside its new box.
 const sel=state.selection;
 if(quoteRange&&sel instanceof TextSelection&&sel.from>=from&&sel.to===to+1){
  const first=sel.from+1,last=to;
  tr.setSelection(TextSelection.create(tr.doc,sel.anchor<=sel.head?first:last,sel.anchor<=sel.head?last:first));
 }else retainMovedSelection(tr,sel,from,to,from+1);
 if(kind==="callout"&&tr.selection.empty&&state.storedMarks)tr.setStoredMarks(state.storedMarks);
 view.dispatch(tr.scrollIntoView());
 return true;
}

/** Duplicate selected block in place. This is a document edit, not a note copy. */
export function duplicateSelectedWaveBlock(editor:Editor):boolean{
 if(!editor.isEditable||editor.isDestroyed)return false;
 const range=selectedWaveSiblingRange(editor);
 if(range&&range.end-range.start>1){
  const {state,view}=editor;
  const parent=state.selection.$from.node(range.depth);
  const nodes=parent.content.cut(waveChildOffset(parent,range.start),waveChildOffset(parent,range.end));
  if(nodes.content.some(node=>node.type.name==="wavePageBreak"))return false;
  if(!parent.canReplace(range.end,range.end,nodes))return false;
  const tr=state.tr.insert(range.to,nodes);
  const sel=state.selection;
  if(sel instanceof TextSelection){
   const delta=range.to-range.from;
   tr.setSelection(TextSelection.create(tr.doc,sel.anchor+delta,sel.head+delta));
  }
  view.dispatch(tr.scrollIntoView());
  return true;
 }
 const pos=selectedWaveBlockPos(editor);
 if(pos===undefined||pos<0)return false;
 const {doc}=editor.state,$pos=doc.resolve(pos),parent=$pos.parent,index=$pos.index();
 if(index>=parent.childCount||waveChildOffset(parent,index)!==$pos.parentOffset)return false;
 const node=parent.child(index);
 // A page divider is a document boundary, not an ordinary duplicable block.
 if(node.type.name==="wavePageBreak")return false;
 if(!parent.canReplace(index+1,index+1,Fragment.from(node)))return false;
 const {state,view}=editor;
 const tr=state.tr.insert(pos+node.nodeSize,node);
 const sel=state.selection;
 if(sel instanceof NodeSelection&&sel.from===pos)
  tr.setSelection(NodeSelection.create(tr.doc,pos+node.nodeSize));
 else if(sel instanceof TextSelection&&sel.from>=pos&&sel.to<=pos+node.nodeSize)
  tr.setSelection(TextSelection.create(tr.doc,sel.anchor+node.nodeSize,sel.head+node.nodeSize));
 view.dispatch(tr.scrollIntoView());
 return true;
}

/** Resolve the exact selected callout, including a whole-node selection.
 * Equal immutable nodes at different positions are not the same container. */
function selectedCallout(editor:Editor):{node:PMNode;pos:number}|undefined{
 const {selection}=editor.state,{$from,$to}=selection;
 if(insideCollapsedFold($from)||insideCollapsedFold($to))return undefined;
 if(selection instanceof NodeSelection&&selection.node.type.name==="waveCallout")
  return {node:selection.node,pos:selection.from};
 for(let depth=$from.depth;depth>0;depth--){
  const node=$from.node(depth);
  if(node.type.name!=="waveCallout")continue;
  if(!selection.empty&&($to.depth<depth||$to.node(depth)!==node||$to.start(depth)!==$from.start(depth)))return undefined;
  return {node,pos:$from.before(depth)};
 }
 return undefined;
}
/** Change the highlighted callout without rebuilding paragraphs or losing marks. */
export function setSelectedCalloutKind(editor:Editor,kind:"important"|"tip"|"warning"|"info"):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing||!["important","tip","warning","info"].includes(kind))return false;
 const selected=selectedCallout(editor);
 if(!selected)return false;
 // Selecting the existing type is a successful no-op, not an error.
 if(selected.node.attrs.kind===kind)return true;
 const {node,pos}=selected,{state,view}=editor;
 const tr=closeHistory(state.tr).setNodeMarkup(pos,undefined,{...node.attrs,kind});
 retainMovedSelection(tr,state.selection,pos,pos+node.nodeSize,pos);
 if(tr.selection.empty&&state.storedMarks)tr.setStoredMarks(state.storedMarks);
 view.dispatch(tr.scrollIntoView());
 return true;
}
/** Apply a chosen information-box type to existing selected content instead
 * of replacing it with an empty block. A selection inside a single existing
 * callout changes that box; mixed or protected selections fail unchanged. */
export function applySelectedCallout(editor:Editor,kind:"important"|"tip"|"warning"|"info"):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing||
    !["important","tip","warning","info"].includes(kind))return false;
 const existing=selectedCallout(editor);
 if(existing)return existing.node.attrs.kind===kind||setSelectedCalloutKind(editor,kind);
 if(editor.state.selection.empty)return false;
 return wrapSelectedWaveBlocks(editor,"callout",kind);
}

/** Remove just the information-box wrapper, keeping every child block,
 * mark and attachment. Never turn a nested divider into a page boundary. */
export function unwrapSelectedCallout(editor:Editor):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing)return false;
 const selected=selectedCallout(editor);
 if(!selected)return false;
 const {node,pos}=selected,{state,view}=editor;
 if(node.content.content.some(child=>child.type.name==="wavePageBreak"))return false;
 const $at=state.doc.resolve(pos),index=$at.index();
 if(!$at.parent.canReplace(index,index+1,node.content))return false;
 const tr=closeHistory(state.tr).replaceWith(pos,pos+node.nodeSize,node.content);
 const sel=state.selection;
 if(sel instanceof TextSelection&&sel.from>=pos+1&&sel.to<=pos+node.nodeSize-1)
  tr.setSelection(TextSelection.create(tr.doc,sel.anchor-1,sel.head-1));
 else if(sel instanceof NodeSelection&&sel.from>pos&&sel.to<pos+node.nodeSize)
  tr.setSelection(NodeSelection.create(tr.doc,sel.from-1));
 else tr.setSelection(Selection.near(tr.doc.resolve(pos),1));
 if(tr.selection.empty&&state.storedMarks)tr.setStoredMarks(state.storedMarks);
 view.dispatch(tr.scrollIntoView());
 return true;
}

/** Nearest enclosing section, including its title, child blocks and media.
 * A multi-block selection is valid only when BOTH ends are inside the SAME
 * section. Otherwise moving/duplicating just the first section would silently
 * affect content the user did not select and leave the other side behind. */
export function containingWaveSectionPos(editor:Editor):number|undefined{
 return selectedFoldSection(editor)?.pos;
}
export function moveContainingWaveSection(editor:Editor,direction:"up"|"down"):boolean{
 const pos=containingWaveSectionPos(editor);
 return pos===undefined?false:moveWaveBlock(editor,()=>pos,direction);
}
export function duplicateContainingWaveSection(editor:Editor):boolean{
 if(!editor.isEditable||editor.isDestroyed)return false;
 const pos=containingWaveSectionPos(editor);
 if(pos===undefined)return false;
 const {doc}=editor.state,$pos=doc.resolve(pos);
 const index=$pos.index(),parent=$pos.parent;
 if(index>=parent.childCount||waveChildOffset(parent,index)!==$pos.parentOffset)return false;
 const node=parent.child(index);
 if(node.type.name!=="waveFold"||!parent.canReplace(index+1,index+1,Fragment.from(node)))return false;
 const {state,view}=editor;
 const tr=state.tr.insert(pos+node.nodeSize,node);
 const sel=state.selection;
 if(sel instanceof NodeSelection&&sel.from===pos)
  tr.setSelection(NodeSelection.create(tr.doc,pos+node.nodeSize));
 else if(sel instanceof TextSelection&&sel.from>=pos&&sel.to<=pos+node.nodeSize)
  tr.setSelection(TextSelection.create(tr.doc,sel.anchor+node.nodeSize,sel.head+node.nodeSize));
 view.dispatch(tr.scrollIntoView());
 return true;
}

/** Preserve the implicit first page when moving all of its blocks. Without
 * a filler, a leading divider makes page 1 empty and impossible to enter. */
function removePageTransferSource(state:Editor["state"],from:number,to:number,preserveFirst:boolean):Transaction|null{
 if(!preserveFirst)return state.tr.delete(from,to);
 const p=state.schema.nodes.paragraph;
 if(!p)return null;
 return state.tr.replaceWith(from,to,p.create());
}

/** Page commands explicitly move/copy complete logical blocks. A caret or
 * selection inside a single list/quote/callout may transfer that whole
 * container, but never a table cell, hidden section or mixed selection.
 * Ordinary up/down and duplicate retain their narrower sibling semantics. */
function pageTransferRange(editor:Editor):{from:number;to:number}|undefined{
 const {doc,selection}=editor.state,{$from,$to}=selection;
 if(insideCollapsedFold($from)||insideCollapsedFold($to))return undefined;
 const group=selectedWaveSiblingRange(editor);
 if(group&&group.depth===0&&group.end-group.start>1)return {from:group.from,to:group.to};
 const pos=selectedWaveBlockPos(editor);
 if(pos!==undefined){
  const resolved=doc.resolve(pos);
  if(resolved.depth===0&&resolved.index()<doc.childCount)return {from:pos,to:pos+doc.child(resolved.index()).nodeSize};
 }
 if($from.depth<1||$to.depth<1||$from.node(1)!==$to.node(1)||$from.start(1)!==$to.start(1))return undefined;
 const root=$from.node(1);
 if(!["waveFold","orderedList","bulletList","blockquote","waveCallout"].includes(root.type.name))return undefined;
 // Do not treat a cell selection or a caret deep in an unsupported
 // nested structure as consent to move a larger enclosing block.
 const allowed=new Set(["waveFold","orderedList","bulletList","listItem","blockquote","waveCallout"]);
 for(const endpoint of [$from,$to])for(let depth=1;depth<endpoint.depth;depth++)
  if(!allowed.has(endpoint.node(depth).type.name))return undefined;
 const from=$from.before(1);
 return {from,to:from+root.nodeSize};
}

/** Transfer a top-level text/media block, or a selection of adjacent blocks,
 * between EXISTING logical pages. Never carry or delete page dividers.
 * One ProseMirror transaction keeps the entire transfer undoable. */
export function moveWaveBlocksToAdjacentPage(editor:Editor,direction:"previous"|"next"):boolean{
 if(!editor.isEditable||editor.isDestroyed)return false;
 const {state,view}=editor,{doc}=state;
 const range=pageTransferRange(editor);
 if(!range)return false;
 const {from,to}=range;
 if(from>=to)return false;
 const content=doc.content.cut(from,to);
 if(!content.childCount||content.content.some(node=>node.type.name==="wavePageBreak"))return false;
 const pages=topLevelPageRanges(doc);
 const current=pages.findIndex(page=>from>=page.bodyStart&&from<page.end);
 if(current<0||to>pages[current].end)return false;
 const destinationIndex=current+(direction==="previous"?-1:1);
 if(destinationIndex<0||destinationIndex>=pages.length)return false;
 const destination=direction==="previous"?pages[current].start:pages[destinationIndex].bodyStart;
 if(destination>=from&&destination<=to)return false;
 let tr=removePageTransferSource(state,from,to,current===0&&from===0&&to===pages[0].end);
 if(!tr)return false;
 const mapped=tr.mapping.map(destination,-1);
 const $at=tr.doc.resolve(mapped);
 if($at.parent!==tr.doc||!tr.doc.canReplace($at.index(),$at.index(),content))return false;
 tr=tr.insert(mapped,content);
 if(!tr.doc.type.validContent(tr.doc.content))return false;
 retainMovedSelection(tr,state.selection,from,to,mapped);
 view.dispatch(tr.scrollIntoView());
 return true;
}

/** Copy a complete top-level block or selected group to another existing
 * page. The originals remain, their inline marks and media references stay
 * in the same note. Reject dividers, cross-page selections and nested splits. */
export function copyWaveBlocksToPage(editor:Editor,targetPage:number,edge:"start"|"end"="end"):boolean{
 if(!editor.isEditable||editor.isDestroyed||!Number.isSafeInteger(targetPage)||
    (edge!=="start"&&edge!=="end"))return false;
 const {state,view}=editor,{doc,selection}=state,pages=topLevelPageRanges(doc);
 const target=targetPage-1;
 if(target<0||target>=pages.length)return false;
 const range=pageTransferRange(editor);
 if(!range)return false;
 const {from,to}=range;
 if(from>=to)return false;
 const content=doc.content.cut(from,to);
 if(!content.childCount||content.content.some(node=>node.type.name==="wavePageBreak"))return false;
 const source=pages.findIndex(p=>from>=p.bodyStart&&from<p.end);
 if(source<0||source===target||to>pages[source].end)return false;
 const at=edge==="start"?pages[target].bodyStart:pages[target].end,$at=doc.resolve(at);
 if($at.parent!==doc||!doc.canReplace($at.index(),$at.index(),content))return false;
 const tr=state.tr.insert(at,content);
 if(!tr.doc.type.validContent(tr.doc.content))return false;
 const shift=at-from;
 if(selection instanceof TextSelection&&selection.from>=from&&selection.to<=to)
  tr.setSelection(TextSelection.create(tr.doc,selection.anchor+shift,selection.head+shift));
 else if(selection instanceof NodeSelection&&selection.from>=from&&selection.to<=to)
  tr.setSelection(NodeSelection.create(tr.doc,selection.from+shift));
 else tr.setSelection(Selection.near(tr.doc.resolve(at+Math.min(1,content.size))));
 view.dispatch(tr.scrollIntoView());
 return true;
}

/** Transfer a top-level block, section or contiguous selected group
 * directly to a numbered page. Keep its attachments and saved markup intact.
 * The destination is the end of that page, before the next page divider. */
export function moveWaveBlocksToPage(editor:Editor,targetPage:number,edge:"start"|"end"="end"):boolean{
 if(!editor.isEditable||editor.isDestroyed||!Number.isSafeInteger(targetPage)||
    (edge!=="start"&&edge!=="end"))return false;
 const {state,view}=editor,{doc}=state,pages=topLevelPageRanges(doc);
 const target=targetPage-1;
 if(target<0||target>=pages.length)return false;
 const range=pageTransferRange(editor);
 if(!range)return false;
 const {from,to}=range;
 if(from>=to)return false;
 const content=doc.content.cut(from,to);
 if(!content.childCount||content.content.some(node=>node.type.name==="wavePageBreak"))return false;
 const source=pages.findIndex(p=>from>=p.bodyStart&&from<p.end);
 if(source<0||source===target||to>pages[source].end)return false;
 const destination=edge==="start"?pages[target].bodyStart:pages[target].end;
 if(destination>=from&&destination<=to)return false;
 let tr=removePageTransferSource(state,from,to,source===0&&from===0&&to===pages[0].end);
 if(!tr)return false;
 const at=tr.mapping.map(destination,-1),$at=tr.doc.resolve(at);
 if($at.parent!==tr.doc||!tr.doc.canReplace($at.index(),$at.index(),content))return false;
 tr=tr.insert(at,content);
 if(!tr.doc.type.validContent(tr.doc.content))return false;
 retainMovedSelection(tr,state.selection,from,to,at);
 view.dispatch(tr.scrollIntoView());
 return true;
}

/** Move a whole selected block or contiguous group directly to the start/end
 * of its CURRENT logical page. Never cross page dividers, split rich nodes or
 * rebuild attachment references. One document transaction = one Undo. */
export function moveWaveBlocksToPageEdge(editor:Editor,edge:"start"|"end"):boolean{
 if(!editor.isEditable||editor.isDestroyed)return false;
 const {state,view}=editor,{doc}=state;
 const range=pageTransferRange(editor);
 if(!range)return false;
 const {from,to}=range;
 if(from>=to)return false;
 const fragment=doc.content.cut(from,to);
 if(!fragment.childCount||fragment.content.some(node=>node.type.name==="wavePageBreak"))return false;
 const page=topLevelPageRanges(doc).find(item=>from>=item.bodyStart&&from<item.end);
 if(!page||to>page.end)return false;
 if((edge==="start"&&from===page.bodyStart)||(edge==="end"&&to===page.end))return false;
 const destination=edge==="start"?page.bodyStart:page.end;
 let tr=state.tr.delete(from,to);
 const at=tr.mapping.map(destination,edge==="start"?1:-1);
 const $target=tr.doc.resolve(at);
 if($target.parent!==tr.doc||!tr.doc.canReplace($target.index(),$target.index(),fragment))return false;
 tr=tr.insert(at,fragment);
 if(!tr.doc.type.validContent(tr.doc.content))return false;
 retainMovedSelection(tr,state.selection,from,to,at);
 view.dispatch(tr.scrollIntoView());
 return true;
}

/** Move selected blocks to the first/last sibling position of their current
 * folded section, preserving attachment IDs, formatting and one-step Undo. */
export function moveWaveBlocksToSectionEdge(editor:Editor,edge:"start"|"end"):boolean{
 if(!editor.isEditable||editor.isDestroyed)return false;
 const {state,view}=editor,{doc,selection}=state;
 const group=selectedWaveSiblingRange(editor);
 let from:number,to:number,depth:number;
 if(group&&group.depth>0&&selection.$from.node(group.depth).type.name==="waveFold"
     &&group.end-group.start>1){
  from=group.from;to=group.to;depth=group.depth;
 }else{
  const pos=selectedWaveBlockPos(editor);
  if(pos===undefined)return false;
  const $pos=doc.resolve(pos);
  if($pos.parent.type.name!=="waveFold"||$pos.index()>=$pos.parent.childCount)return false;
  from=pos;to=pos+$pos.parent.child($pos.index()).nodeSize;depth=$pos.depth;
 }
 if(from>=to)return false;
 const section=selection.$from.node(depth);
 if(section.type.name!=="waveFold")return false;
 const start=selection.$from.start(depth),end=selection.$from.end(depth);
 if(from<start||to>end)return false;
 if((edge==="start"&&from===start)||(edge==="end"&&to===end))return false;
 // Extract siblings from their actual parent, not doc.content: slicing the
 // whole document across a nested boundary creates a wrapped waveFold and
 // silently adds another section around the moved block.
 const moved=section.content.cut(from-start,to-start);
 if(!moved.childCount||moved.content.some(node=>node.type.name==="wavePageBreak"))return false;
 let tr=state.tr.delete(from,to);
 const at=tr.mapping.map(edge==="start"?start:end,edge==="start"?1:-1);
 const $target=tr.doc.resolve(at);
 if($target.parent.type.name!=="waveFold"||
    !$target.parent.canReplace($target.index(),$target.index(),moved))return false;
 tr=tr.insert(at,moved);
 if(!tr.doc.type.validContent(tr.doc.content))return false;
 retainMovedSelection(tr,selection,from,to,at);
 view.dispatch(tr.scrollIntoView());
 return true;
}

/** Move or copy top-level blocks to a new page directly after the source.
 * Match existing page commands for a single list/quote/callout. A caret
 * inside a folded section still requires explicit selection of that section. */
export function transferWaveBlocksToNewPage(editor:Editor,mode:"move"|"copy"):boolean{
 if(!editor.isEditable||editor.isDestroyed||(mode!=="move"&&mode!=="copy"))return false;
 const {state,view}=editor,{doc,schema,selection}=state;
 const direct=movableWaveRange(editor),divider=schema.nodes.wavePageBreak;
 const range=direct?.parent===doc?direct:pageTransferRange(editor);
 if(!range||!divider)return false;
 if(direct?.parent!==doc&&doc.nodeAt(range.from)?.type.name==="waveFold")return false;
 const {from,to}=range;
 const page=topLevelPageRanges(doc).find(item=>from>=item.bodyStart&&from<item.end);
 if(!page||to>page.end)return false;
 const content=doc.content.cut(from,to);
 if(!content.childCount||content.content.some(node=>node.type.name==="wavePageBreak"))return false;
 const marker=divider.create(),created=Fragment.from(marker).append(content);
 let tr:Transaction,at:number;
 if(mode==="copy"){
  const boundary=doc.resolve(page.end);
  if(boundary.parent!==doc||!doc.canReplace(boundary.index(),boundary.index(),created))return false;
  tr=state.tr.insert(page.end,created);
  at=page.end+marker.nodeSize;
 }else{
  let remaining=doc.content.cut(page.bodyStart,from).append(doc.content.cut(to,page.end));
  if(!remaining.childCount){
   const paragraph=schema.nodes.paragraph;
   if(!paragraph)return false;
   remaining=Fragment.from(paragraph.create());
  }
  const start=doc.resolve(page.bodyStart),end=doc.resolve(page.end);
  const replacement=remaining.append(created);
  if(start.parent!==doc||end.parent!==doc||!doc.canReplace(start.index(),end.index(),replacement))return false;
  tr=state.tr.replaceWith(page.bodyStart,page.end,replacement);
  at=page.bodyStart+remaining.size+marker.nodeSize;
 }
 if(!tr.doc.type.validContent(tr.doc.content))return false;
 retainMovedSelection(tr,selection,from,to,at);
 view.dispatch(tr.scrollIntoView());
 return true;
}

/** An explicit pointer handle snapshots the selection and immutable document.
 * A stale gesture must never move a different block after an edit or Undo. */
export type WaveBlockDragSource={doc:PMNode;selection:Selection;parent:PMNode;parentStart:number;depth:number;start:number;end:number;from:number;to:number;first:number;last:number};
export function captureWaveBlockDrag(editor:Editor):WaveBlockDragSource|null{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing)return null;
 const range=movableWaveRange(editor);
 if(!range)return null;
 const {doc,selection}=editor.state,$at=doc.resolve(range.from);
 if(!["doc","waveFold"].includes(range.parent.type.name)||insideCollapsedFold($at))return null;
 const {parent,start,end}=range;
 let first=0,last=parent.childCount;
 for(let index=0;index<parent.childCount;index++){
  if(parent.child(index).type.name!=="wavePageBreak")continue;
  if(index>=start&&index<end)return null;
  if(index<start)first=index+1;
  else {last=index;break;}
 }
 if(end-start>=last-first)return null;
 return {...range,doc,selection,parentStart:$at.start(),depth:$at.depth,first,last};
}
function liveDragSource(editor:Editor,source:WaveBlockDragSource):boolean{
 return editor.isEditable&&!editor.isDestroyed&&!editor.view.composing&&
  editor.state.doc===source.doc&&editor.state.selection.eq(source.selection);
}
/** Slot is a boundary in the original parent, including the final slot.
 * Cross-page and cross-section drops are deliberately not implicit. */
export function validWaveBlockDrop(source:WaveBlockDragSource,slot:number):boolean{
 return Number.isSafeInteger(slot)&&slot>=source.first&&slot<=source.last&&(slot<source.start||slot>source.end);
}
export function moveDraggedWaveBlocks(editor:Editor,source:WaveBlockDragSource,slot:number):boolean{
 if(!liveDragSource(editor,source)||!validWaveBlockDrop(source,slot))return false;
 const fresh=captureWaveBlockDrag(editor);
 if(!fresh||fresh.from!==source.from||fresh.to!==source.to||fresh.parent!==source.parent||fresh.first!==source.first||fresh.last!==source.last)return false;
 const {state,view}=editor,{parent,start,end,parentStart,from,to}=source;
 const moving=parent.content.cut(waveChildOffset(parent,start),waveChildOffset(parent,end));
 const left=slot<start?slot:start,right=slot<start?end:slot;
 const between=slot<start?parent.content.cut(waveChildOffset(parent,slot),waveChildOffset(parent,start)):
  parent.content.cut(waveChildOffset(parent,end),waveChildOffset(parent,slot));
 const replacement=slot<start?moving.append(between):between.append(moving);
 if(!parent.canReplace(left,right,replacement))return false;
 const begin=parentStart+waveChildOffset(parent,left),finish=parentStart+waveChildOffset(parent,right);
 const tr=closeHistory(state.tr).replaceWith(begin,finish,replacement);
 retainMovedSelection(tr,state.selection,from,to,slot<start?begin:begin+between.size);
 if(state.storedMarks&&tr.selection.empty)tr.setStoredMarks(state.storedMarks);
 if(!tr.doc.type.validContent(tr.doc.content))return false;
 view.dispatch(tr.scrollIntoView());return true;
}
export type WaveBlockDropTarget={slot:number;left:number;top:number;width:number};
/** Hit-test a single direct sibling using the editor's actual DOM mapping,
 * not a guessed text offset. The returned line is viewport-relative. */
export function waveBlockDropTarget(editor:Editor,source:WaveBlockDragSource,x:number,y:number):WaveBlockDropTarget|null{
 if(!liveDragSource(editor,source)||!Number.isFinite(x)||!Number.isFinite(y))return null;
 try{
  const view=editor.view,outer=view.dom.getBoundingClientRect();
  if(x<outer.left||x>outer.right||y<outer.top||y>outer.bottom)return null;
  const hit=view.posAtCoords({left:x,top:y});
  if(!hit)return null;
  const at=source.doc.resolve(hit.pos);
  if(at.depth<source.depth||at.start(source.depth)!==source.parentStart||at.node(source.depth)!==source.parent)return null;
  let index=at.index(source.depth);
  if(index===source.parent.childCount)index--;
  if(index<source.first||index>=source.last)return null;
  const node=view.nodeDOM(source.parentStart+waveChildOffset(source.parent,index));
  if(!node||node.nodeType!==1)return null;
  const rect=(node as Element).getBoundingClientRect();
  if(![rect.left,rect.top,rect.bottom,rect.width].every(Number.isFinite)||rect.width<=0||rect.bottom<=rect.top)return null;
  const after=y>=(rect.top+rect.bottom)/2,slot=index+(after?1:0);
  if(!validWaveBlockDrop(source,slot))return null;
  return {slot,left:rect.left,top:after?rect.bottom:rect.top,width:rect.width};
 }catch{return null;}
}
