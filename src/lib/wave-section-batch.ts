import type {Editor} from "@tiptap/react";
import {topLevelPageRanges} from "./wave-page-actions";
import {NodeSelection,TextSelection,type Transaction} from "@tiptap/pm/state";
import type {Node as PMNode,ResolvedPos} from "@tiptap/pm/model";
import type {Selection} from "@tiptap/pm/state";

function visibleFoldDepth(at:ResolvedPos):number|null{
 let count=0;
 for(let depth=1;depth<=at.depth;depth++){
  const node=at.node(depth);
  if(node.type.name!=="waveFold")continue;
  if(node.attrs.collapsed===true)return null;
  count++;
 }
 return count;
}
/** Both insertion paths share the existing five-level limit. Never replace
 * concealed content through a stale caret or a range crossing a closed fold. */
export function canInsertWaveFold(selection:Selection,levels:1|2):boolean{
 if(levels!==1&&levels!==2)return false;
 const from=visibleFoldDepth(selection.$from),to=visibleFoldDepth(selection.$to);
 if(from===null||to===null||Math.max(from,to)+levels>5)return false;
 let visible=true;
 if(!selection.empty)selection.$from.doc.nodesBetween(selection.from,selection.to,node=>{
  if(!visible)return false;
  if(node.type.name==="waveFold"&&node.attrs.collapsed===true){visible=false;return false;}
 });
 return visible;
}
/** Keep keyboard input outside newly hidden content. The outermost closed
 * section becomes the selection; expanding never changes visible selection. */
function keepFoldSelectionVisible(tr:Transaction):void{
 for(const resolved of [tr.selection.$from,tr.selection.$to]){
  for(let depth=1;depth<=resolved.depth;depth++){
   const node=resolved.node(depth);
   if(node.type.name==="waveFold"&&node.attrs.collapsed===true&&NodeSelection.isSelectable(node)){
    tr.setSelection(NodeSelection.create(tr.doc,resolved.before(depth)));return;
   }
  }
 }
}
function dispatchFoldChange(editor:Editor,tr:Transaction):void{
 keepFoldSelectionVisible(tr);
 editor.view.dispatch(tr.scrollIntoView());
}
/** Validate live section identity before a NodeView action. */
export function setLiveFoldAttributes(editor:Editor,pos:number,expected:PMNode,patch:{title?:string;collapsed?:boolean}):boolean{
 if(!editor.isEditable||editor.isDestroyed||!Number.isSafeInteger(pos)||pos<0||pos>=editor.state.doc.content.size)return false;
 const current=editor.state.doc.nodeAt(pos);
 if(current!==expected||current.type.name!=="waveFold"||visibleFoldDepth(editor.state.doc.resolve(pos))===null)return false;
 const attrs={...current.attrs};
 if(typeof patch.title==="string"){const title=patch.title.trim().slice(0,100);if(!title)return false;attrs.title=title;}
 if(typeof patch.collapsed==="boolean")attrs.collapsed=patch.collapsed;
 if(attrs.title===current.attrs.title&&attrs.collapsed===current.attrs.collapsed)return false;
 dispatchFoldChange(editor,editor.state.tr.setNodeMarkup(pos,undefined,attrs));
 return true;
}
/** Creating and opening a nested section is a single undoable action.
 * Use the real schema and reject a stale position or sixth fold level. */
export function appendLiveFoldChild(editor:Editor,pos:number,expected:PMNode):boolean{
 if(!editor.isEditable||editor.isDestroyed||!Number.isSafeInteger(pos)||pos<0||pos>=editor.state.doc.content.size)return false;
 const {state}=editor,current=state.doc.nodeAt(pos);
 if(current!==expected||current.type.name!=="waveFold")return false;
 const $at=state.doc.resolve(pos);
 const ancestors=visibleFoldDepth($at);
 if(ancestors===null)return false;
 if(ancestors>=4)return false;
 const paragraph=state.schema.nodes.paragraph,fold=state.schema.nodes.waveFold;
 if(!paragraph||!fold||!current.canReplaceWith(current.childCount,current.childCount,fold))return false;
 const child=fold.createAndFill({title:"Вложенный раздел",collapsed:false},paragraph.create());
 if(!child)return false;
 const at=pos+current.nodeSize-1;
 const tr=state.tr.insert(at,child);
 if(current.attrs.collapsed)tr.setNodeMarkup(pos,undefined,{...current.attrs,collapsed:false});
 tr.setSelection(TextSelection.create(tr.doc,at+2));
 dispatchFoldChange(editor,tr);
 return true;
}
/** Expand/collapse all sections as a single undoable document transaction. */
export function setAllFoldSections(editor:Editor,collapsed:boolean):number {
 if(!editor.isEditable||editor.isDestroyed)return 0;
 const tr=editor.state.tr;
 let changed=0;
 editor.state.doc.descendants((node,pos)=>{
  if(node.type.name==="waveFold"&&node.attrs.collapsed!==collapsed){
   tr.setNodeMarkup(pos,undefined,{...node.attrs,collapsed});
   changed++;
  }
 });
 if(changed)dispatchFoldChange(editor,tr);
 return changed;
}
export function countFoldSections(editor:Editor):number{
 let count=0;
 editor.state.doc.descendants(node=>{if(node.type.name==="waveFold")count++;});
 return count;
}

/** Expand or collapse only the folds of the selected logical page.
 * Ranges spanning multiple pages are rejected; one action is one Undo. */
export function setCurrentPageFoldSections(editor:Editor,collapsed:boolean):number{
 if(!editor.isEditable||editor.isDestroyed)return 0;
 const {state}=editor,{doc,selection}=state,pages=topLevelPageRanges(doc);
 const pageAt=(pos:number)=>{
  let index=0;
  for(let i=1;i<pages.length;i++)if(pos>=pages[i].start)index=i;
  return index;
 };
 const index=pageAt(selection.from);
 if(pageAt(selection.empty?selection.to:Math.max(selection.from,selection.to-1))!==index)return 0;
 const {bodyStart,end}=pages[index];
 let tr=state.tr,count=0;
 doc.nodesBetween(bodyStart,end,(node,pos)=>{
  if(node.type.name==="waveFold"&&node.attrs.collapsed!==collapsed){
   tr=tr.setNodeMarkup(pos,undefined,{...node.attrs,collapsed});
   count++;
  }
 });
 if(count)dispatchFoldChange(editor,tr);
 return count;
}
/** Show sections through the requested nesting depth in a single undoable
 * transaction. Collapsing deeper sections never deletes or rewrites their
 * contents, and their state survives save/reopen. */
export function setFoldSectionsToDepth(editor:Editor,visibleDepth:number):number{
 if(!editor.isEditable||editor.isDestroyed||!Number.isInteger(visibleDepth)||visibleDepth<0)return 0;
 const {doc}=editor.state,tr=editor.state.tr;
 let changed=0;
 doc.descendants((node,pos)=>{
  if(node.type.name!=="waveFold")return;
  const resolved=doc.resolve(pos);
  let level=1;
  for(let depth=1;depth<=resolved.depth;depth++){
   if(resolved.node(depth).type.name==="waveFold")level++;
  }
  const collapsed=level>visibleDepth;
  if(node.attrs.collapsed!==collapsed){
   tr.setNodeMarkup(pos,undefined,{...node.attrs,collapsed});
   changed++;
  }
 });
 if(changed)dispatchFoldChange(editor,tr);
 return changed;
}

/** Update only nested descendants of the innermost selected section.
 * Leave the selected section itself and other branches unchanged. One Undo. */
export function setSelectedFoldSubsections(editor:Editor,collapsed:boolean,includeSection=false):number{
 if(!editor.isEditable||editor.isDestroyed)return 0;
 const {state}=editor;
 const selected=selectedFoldSection(editor);
 if(!selected)return 0;
 const {node:section,pos}=selected;
 const start=pos+1;
 const changes:{pos:number;attrs:Record<string,unknown>}[]=[];
 if(includeSection&&section.attrs.collapsed!==collapsed)
  changes.push({pos,attrs:{...section.attrs,collapsed}});
 section.descendants((node,offset)=>{
  if(node.type.name==="waveFold"&&node.attrs.collapsed!==collapsed)
   changes.push({pos:start+offset,attrs:{...node.attrs,collapsed}});
 });
 if(!changes.length)return 0;
 let tr=state.tr;
 for(const item of changes)tr=tr.setNodeMarkup(item.pos,undefined,item.attrs);
 if(!tr.doc.type.validContent(tr.doc.content))return 0;
 dispatchFoldChange(editor,tr);
 return changes.length;
}

/** A selected section header is meaningful even after its contents have
 * been collapsed and the caret was moved to a NodeSelection. Text ranges
 * still require the same innermost containing section on both ends. */
export function selectedFoldSection(editor:Editor):{node:PMNode;pos:number}|undefined{
 if(editor.isDestroyed)return undefined;
 const {selection}=editor.state,{$from,$to}=selection;
 if(selection instanceof NodeSelection&&selection.node.type.name==="waveFold")
  return {node:selection.node,pos:selection.from};
 for(let depth=$from.depth;depth>0;depth--){
  const node=$from.node(depth);
  if(node.type.name!=="waveFold")continue;
  if(!selection.empty){
   // Both endpoints must have the same innermost fold, even if they
   // share an outer fold. A shared immutable node is not a shared position.
   let otherDepth=$to.depth;
   while(otherDepth>0&&$to.node(otherDepth).type.name!=="waveFold")otherDepth--;
   if(otherDepth!==depth||$to.node(otherDepth)!==node||$from.start(depth)!==$to.start(otherDepth))return undefined;
  }
  return {node,pos:$from.before(depth)};
 }
 return undefined;
}

/** Select the real section header without opening, editing or adding an
 * Undo entry. Header selection also enables existing section task actions. */
export function selectLiveFold(editor:Editor,pos:number,expected:PMNode):boolean{
 if(editor.isDestroyed||!Number.isSafeInteger(pos)||pos<0||pos>=editor.state.doc.content.size)return false;
 const {state}=editor,node=state.doc.nodeAt(pos);
 if(node!==expected||node.type.name!=="waveFold"||!NodeSelection.isSelectable(node))return false;
 const resolved=state.doc.resolve(pos);
 for(let depth=1;depth<=resolved.depth;depth++){
  const ancestor=resolved.node(depth);
  if(ancestor.type.name==="waveFold"&&ancestor.attrs.collapsed)return false;
 }
 const selection=NodeSelection.create(state.doc,pos);
 if(state.selection.eq(selection))return true;
 editor.view.dispatch(state.tr.setSelection(selection).setMeta("addToHistory",false).scrollIntoView());
 return true;
}

/** Apply the existing subtree command to the selected header as well.
 * Other branches and pages are not affected. */
export function setSelectedFoldBranch(editor:Editor,collapsed:boolean):number{
 return setSelectedFoldSubsections(editor,collapsed,true);
}
