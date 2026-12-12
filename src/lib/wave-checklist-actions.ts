import type {Editor} from "@tiptap/react";
import {Fragment,type Node as PMNode} from "@tiptap/pm/model";
import {waveChildOffset} from "./wave-block-motion";
import {TextSelection,NodeSelection,type EditorState,type Transaction} from "@tiptap/pm/state";
import {canSplit} from "@tiptap/pm/transform";
import {closeHistory} from "@tiptap/pm/history";
import {splitListItem,liftListItem} from "@tiptap/pm/schema-list";
import {selectedFoldSection} from "./wave-section-batch";
import type {CheckShape} from "./wave-checklist";
import {topLevelPageRanges} from "./wave-page-actions";
import {safeWaveMarkBoundary} from "./wave-format-selection";

export type ChecklistCounts={total:number;done:number;pending:number};
export function countDocumentTasks(doc:PMNode):ChecklistCounts{
 let total=0,done=0;
 doc.descendants(node=>{
  if(node.type.name==="waveChecklistItem"){
   total++;
   if(node.attrs.done===true)done++;
  }
 });
 return {total,done,pending:total-done};
}

/** Bulk actions are ONE ProseMirror transaction / ONE undoable edit.
 * Update existing nodes only: no text, shape, attached file or nesting changes. */
export function setDocumentTasksDone(editor:Editor,done:boolean):number{
 if(!editor.isEditable||editor.isDestroyed)return 0;
 const updates:{pos:number;attrs:Record<string,unknown>}[]=[];
 editor.state.doc.descendants((node,pos)=>{
  if(node.type.name==="waveChecklistItem"&&node.attrs.done!==done)
   updates.push({pos,attrs:{...node.attrs,done}});
 });
 if(!updates.length)return 0;
 let tr=editor.state.tr;
 for(const item of updates)tr=tr.setNodeMarkup(item.pos,undefined,item.attrs);
 editor.view.dispatch(tr.scrollIntoView());
 return updates.length;
}

/** The active text selection may cover multiple tasks in a section.
 * Do not accidentally touch tasks beyond the selection or cross page breaks.
 * A caret inside a task remains a one-item operation. */
function selectedChecklistRows(editor:Editor,excludeTrailingCaret:boolean|"nonempty"="nonempty"):{pos:number;node:PMNode}[]{
 if(editor.view.composing||continuationInsideCollapsedFold(editor.state))return [];
 const {selection}=editor.state,{$from,$to}=selection;
 if(selection.empty){
  return $from.parent.type.name==="waveChecklistItem"&&$from.depth>0
   ?[{pos:$from.before(),node:$from.parent}]:[];
 }
 // Tasks also exist in information blocks and quotes. Restrict the edit
 // to direct siblings of ONE parent, never guess a first row across containers.
 for(let depth=Math.min($from.depth,$to.depth);depth>=0;depth--){
  if($from.node(depth)!==$to.node(depth)||$from.start(depth)!==$to.start(depth))continue;
  const parent=$from.node(depth),base=$from.start(depth);
  if(parent.isTextblock)continue;
  const rows:{pos:number;node:PMNode}[]=[];
  let pos=base;
  for(let i=0;i<parent.childCount;i++){
   const node=parent.child(i),end=pos+node.nodeSize;
   const trailing=excludeTrailingCaret&&selection instanceof TextSelection&&
    rows.length>0&&node.isTextblock&&selection.to===pos+1&&
    (excludeTrailingCaret===true||node.content.size>0);
   // Completion/shape commands can explicitly include an empty task:
   // its sole caret is the only possible end of a full-row selection.
   // Structural conversion/continuation still use the strict boundary.
   if(selection.from<end&&selection.to>pos&&!trailing){
    if(node.type.name!=="waveChecklistItem")return [];
    rows.push({pos,node});
   }
   pos=end;
  }
  return rows;
 }
 return [];
}
/** Keyboard toggle mirrors the explicit selection actions: complete mixed
 * selected tasks, or reset them if every selected task is complete. */
export function toggleSelectedChecklistItems(editor:Editor):boolean{
 if(!editor.isEditable||editor.isDestroyed)return false;
 const rows=selectedChecklistRows(editor);
 if(!rows.length)return false;
 return setSelectedTasksDone(editor,rows.some(({node})=>node.attrs.done!==true))>0;
}

/** Change the saved marker of one or more selected tasks as ONE undoable edit.
 * Preserve inline formatting, direction, completion flags and task text. */
/** A stale checkbox NodeView or a locked editor must never alter saved tasks.
 * Always use the current ProseMirror node rather than cached DOM state. */
export function toggleWaveChecklistAtPosition(editor:Editor,pos:number):boolean{
 if(!editor.isEditable||editor.isDestroyed||!Number.isInteger(pos)||
    pos<0||pos>=editor.state.doc.content.size)return false;
 const {state,view}=editor;
 const node=state.doc.nodeAt(pos);
 if(node?.type.name!=="waveChecklistItem")return false;
 const $pos=state.doc.resolve(pos);
 if($pos.index()>=$pos.parent.childCount||
    waveChildOffset($pos.parent,$pos.index())!==$pos.parentOffset)return false;
 view.dispatch(state.tr.setNodeMarkup(pos,undefined,{...node.attrs,done:node.attrs.done!==true}).scrollIntoView());
 return true;
}

export function setSelectedChecklistShape(editor:Editor,shape:CheckShape):boolean{
 if(!editor.isEditable||editor.isDestroyed||
    !["square","circle","diamond","check"].includes(shape))return false;
 const rows=selectedChecklistRows(editor);
 if(!rows.length)return false;
 const changed=rows.filter(({node})=>node.attrs.shape!==shape);
 if(!changed.length)return true;
 let tr=editor.state.tr;
 for(const {pos,node} of changed)tr=tr.setNodeMarkup(pos,undefined,{...node.attrs,shape});
 editor.view.dispatch(tr.scrollIntoView());
 return true;
}

/** Change only the selected checklist rows' completion state. Does not
 * modify other pages or tasks in the same note. One Undo reverses the group. */
export function setSelectedTasksDone(editor:Editor,done:boolean):number{
 if(!editor.isEditable||editor.isDestroyed)return 0;
 const rows=selectedChecklistRows(editor).filter(({node})=>node.attrs.done!==done);
 if(!rows.length)return 0;
 let tr=editor.state.tr;
 for(const {pos,node} of rows)tr=tr.setNodeMarkup(pos,undefined,{...node.attrs,done});
 editor.view.dispatch(tr.scrollIntoView());
 return rows.length;
}

/** Carry the active text formatting into an empty continuation, but never
 * silently turn the next task into a concealed Tape answer or a hyperlink. */
function keepTaskTypingMarks(state:EditorState,tr:Transaction):void{
 const active=state.storedMarks??state.selection.$from.marks();
 tr.ensureMarks(active.filter(mark=>mark.type.name!=="waveTape"&&mark.type.name!=="link"&&tr.selection.$from.parent.type.allowsMarkType(mark.type)));
}

/** Split the selected task at the actual caret, preserving both halves'
 * inline marks and text. The continuation is always unchecked. This function
 * is also exposed as a touch-friendly action for keyboards without Enter. */
function continuationInsideCollapsedFold(state:EditorState):boolean{
 const {$from,$to}=state.selection;
 for(const pos of [$from,$to])for(let d=1;d<=pos.depth;d++){
  const node=pos.node(d);
  if(node.type.name==="waveFold"&&node.attrs.collapsed===true)return true;
 }
 return false;
}
export function continueSelectedChecklistItem(editor:Editor):boolean{
 if(!editor.isEditable||editor.isDestroyed)return false;
 const {state}=editor;
 const {from,to,$from,$to}=state.selection;
 if(editor.view.composing||continuationInsideCollapsedFold(state)||$from.parent.type.name!=="waveChecklistItem"||
    $to.parent.type.name!=="waveChecklistItem"||
    $from.before()!==$to.before()||!safeWaveMarkBoundary($from)||!safeWaveMarkBoundary($to))return false;
 const tr=closeHistory(state.tr);
 if(from!==to)tr.delete(from,to);
 const pos=from,$pos=tr.doc.resolve(pos);
 const parent=$pos.parent;
 if(parent.type.name!=="waveChecklistItem")return false;
 // Inline atoms such as a hard break are content, not an empty task.
 let onlyWhitespace=true;
 parent.forEach(child=>{if(!child.isText||child.text?.trim())onlyWhitespace=false;});
 if(onlyWhitespace){
  const paragraph=state.schema.nodes.paragraph;
  if(!paragraph)return false;
  // Preserve attributes shared with paragraphs, including RTL and alignment.
  // Checklist-only marker and completion flags are never carried over.
  const sharedAttrs:Record<string,unknown>={};
  for(const key of Object.keys(paragraph.spec.attrs??{})){
   if(Object.prototype.hasOwnProperty.call(parent.attrs,key))
    sharedAttrs[key]=parent.attrs[key];
  }
  // Some nested containers require a checklist item and do not allow a
  // paragraph in its place. Never dispatch an invalid document on Enter.
  const containerDepth=$pos.depth-1;
  const container=$pos.node(containerDepth),index=$pos.index(containerDepth);
  if(!container.canReplaceWith(index,index+1,paragraph)||!paragraph.validContent(parent.content))return false;
  tr.setNodeMarkup($pos.before(),paragraph,sharedAttrs);
  keepTaskTypingMarks(state,tr);
  editor.view.dispatch(tr.scrollIntoView());
  return true;
 }
 // At the first character of a completed task, insert a NEW unchecked row
 // before the original. Do not silently move completed text to unchecked.
 if(state.selection.empty&&$pos.parentOffset===0){
  const before=$pos.before(),$at=tr.doc.resolve(before);
  if(!$at.parent.canReplaceWith($at.index(),$at.index(),parent.type))return false;
  tr.insert(before,parent.type.create({...parent.attrs,done:false}));
  tr.setSelection(TextSelection.create(tr.doc,before+1));
  keepTaskTypingMarks(state,tr);
  editor.view.dispatch(tr.scrollIntoView());
  return true;
 }
 const spec={type:parent.type,attrs:{...parent.attrs,done:false}};
 if(!canSplit(tr.doc,pos,1,[spec]))return false;
 tr.split(pos,1,[spec]);
 tr.setSelection(TextSelection.near(tr.doc.resolve(pos+1)));
 keepTaskTypingMarks(state,tr);
 editor.view.dispatch(tr.scrollIntoView());
 return true;
}

/** Insert an unchecked task immediately after the caret's task.
 * Unlike a generic Tiptap insertContentAt, check the direct parent schema
 * first: invalid nested structures must remain unchanged. One transaction
 * creates one undoable row, and the caret moves into the new empty task. */
export function insertUncheckedChecklistAfter(editor:Editor):boolean{
 if(!editor.isEditable||editor.isDestroyed||!editor.state.selection.empty)return false;
 const {state}=editor,{$from}=state.selection;
 const row=$from.parent;
 if(editor.view.composing||continuationInsideCollapsedFold(state)||row.type.name!=="waveChecklistItem")return false;
 const at=$from.after(),$at=state.doc.resolve(at);
 if(!$at.parent.canReplaceWith($at.index(),$at.index(),row.type))return false;
 const next=row.type.create({...row.attrs,done:false});
 const tr=closeHistory(state.tr).insert(at,next);
 tr.setSelection(TextSelection.create(tr.doc,at+1));
 keepTaskTypingMarks(state,tr);
 editor.view.dispatch(tr.scrollIntoView());
 return true;
}

/** Create an unchecked task immediately BEFORE the active task without
 * touching the current task's content, shape, marks, direction or done state. */
export function insertUncheckedChecklistBefore(editor:Editor):boolean{
 if(!editor.isEditable||editor.isDestroyed||!editor.state.selection.empty)return false;
 const {state,view}=editor,{$from}=state.selection,row=$from.parent;
 if(editor.view.composing||continuationInsideCollapsedFold(state)||row.type.name!=="waveChecklistItem")return false;
 const at=$from.before(),$at=state.doc.resolve(at);
 if(!$at.parent.canReplaceWith($at.index(),$at.index(),row.type))return false;
 const tr=closeHistory(state.tr).insert(at,row.type.create({...row.attrs,done:false}));
 tr.setSelection(TextSelection.create(tr.doc,at+1));
 keepTaskTypingMarks(state,tr);
 view.dispatch(tr.scrollIntoView());
 return true;
}

/** Insert several unchecked tasks as a single undoable edit. Completion
 * and formatting of the original item are never changed. */
export function insertUncheckedChecklistRowsAfter(editor:Editor,count:number):boolean{
 if(!editor.isEditable||editor.isDestroyed||!editor.state.selection.empty||
    !Number.isSafeInteger(count)||count<1||count>10)return false;
 const {state,view}=editor,{$from}=state.selection,row=$from.parent;
 if(editor.view.composing||continuationInsideCollapsedFold(state)||row.type.name!=="waveChecklistItem")return false;
 const at=$from.after(),$at=state.doc.resolve(at);
 const nodes=Fragment.fromArray(Array.from({length:count},()=>row.type.create({...row.attrs,done:false})));
 if(!$at.parent.canReplace($at.index(),$at.index(),nodes))return false;
 const tr=closeHistory(state.tr).insert(at,nodes);
 if(!tr.doc.type.validContent(tr.doc.content))return false;
 tr.setSelection(TextSelection.create(tr.doc,at+1));
 keepTaskTypingMarks(state,tr);
 view.dispatch(tr.scrollIntoView());
 return true;
}
/** Add several unchecked rows before the current row in ONE transaction.
 * Existing completed text and formatting remain untouched. Bounds and
 * schema validation match batch insertion after the current task. */
export function insertUncheckedChecklistRowsBefore(editor:Editor,count:number):boolean{
 if(!editor.isEditable||editor.isDestroyed||!editor.state.selection.empty||
    !Number.isSafeInteger(count)||count<1||count>10)return false;
 const {state,view}=editor,{$from}=state.selection,row=$from.parent;
 if(editor.view.composing||continuationInsideCollapsedFold(state)||row.type.name!=="waveChecklistItem")return false;
 const at=$from.before(),$at=state.doc.resolve(at);
 const rows=Fragment.fromArray(Array.from({length:count},()=>row.type.create({...row.attrs,done:false})));
 if(!$at.parent.canReplace($at.index(),$at.index(),rows))return false;
 const tr=closeHistory(state.tr).insert(at,rows);
 if(!tr.doc.type.validContent(tr.doc.content))return false;
 tr.setSelection(TextSelection.create(tr.doc,at+1));
 keepTaskTypingMarks(state,tr);
 view.dispatch(tr.scrollIntoView());
 return true;
}

/** Continue each selected task with a new unchecked row, atomically.
 * Selection must contain only sibling tasks on one page; no text, marks,
 * completion state, page break, or attachments from originals are altered. */
export function continueSelectedChecklistRows(editor:Editor):number{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing||continuationInsideCollapsedFold(editor.state))return 0;
 const selection=editor.state.selection;
 if(selection instanceof TextSelection&&(!safeWaveMarkBoundary(selection.$from)||!safeWaveMarkBoundary(selection.$to)))return 0;
 const rows=selectedChecklistRows(editor,true);
 if(!rows.length||rows.length>100)return 0;
 let tr=closeHistory(editor.state.tr);
 for(let i=rows.length-1;i>=0;i--){
  const {pos,node}=rows[i],at=pos+node.nodeSize;
  const $at=tr.doc.resolve(at);
  if(!$at.parent.canReplaceWith($at.index(),$at.index(),node.type))return 0;
  tr=tr.insert(at,node.type.create({...node.attrs,done:false}));
 }
 if(!tr.doc.type.validContent(tr.doc.content))return 0;
 tr.setSelection(TextSelection.create(tr.doc,rows[0].pos+rows[0].node.nodeSize+1));
 keepTaskTypingMarks(editor.state,tr);
 editor.view.dispatch(tr.scrollIntoView());
 return rows.length;
}

/** The section-scoped toolbar is meaningful only when the whole selection
 * belongs to the SAME innermost section. A range across two sections, from
 * a section into plain text or into a different nested section must not
 * silently mark the first section's tasks as completed. */
function selectedChecklistSection(editor:Editor):{node:PMNode;pos:number}|undefined{
 return selectedFoldSection(editor);
}

/** Return the innermost containing section; mixed-section selections have
 * no single active section. Reading task counts never modifies the note. */
export function selectedSectionTaskCounts(editor:Editor):ChecklistCounts|undefined{
 if(editor.isDestroyed)return undefined;
 const section=selectedChecklistSection(editor);
 return section?countDocumentTasks(section.node):undefined;
}

/** Mark only tasks belonging to the innermost section containing the selection.
 * One transaction = one Undo; all text, media and sibling tasks survive. */
export function setSelectedSectionTasksDone(editor:Editor,done:boolean):number{
 if(!editor.isEditable||editor.isDestroyed)return 0;
 const selected=selectedChecklistSection(editor);
 if(!selected)return 0;
 const {state}=editor,section=selected.node,sectionPos=selected.pos;
 const updates:{pos:number;attrs:Record<string,unknown>}[]=[];
 section.descendants((node,pos)=>{
  if(node.type.name==="waveChecklistItem"&&node.attrs.done!==done)
   updates.push({pos:sectionPos+1+pos,attrs:{...node.attrs,done}});
 });
 if(!updates.length)return 0;
 let tr=state.tr;
 for(const item of updates)tr=tr.setNodeMarkup(item.pos,undefined,item.attrs);
 editor.view.dispatch(tr.scrollIntoView());
 return updates.length;
}


/** The active logical page is bounded by top-level page breaks only.
 * Checklists inside a nested section belong to their containing page. */
function selectedPageTaskRange(editor:Editor):{from:number;to:number}|undefined{
 const pages=topLevelPageRanges(editor.state.doc);
 const {from,to,empty}=editor.state.selection;
 // A bulk action must not change the first page when the user's selection
 // extends into another page. The right boundary is exclusive.
 const end=empty?to:Math.max(from,to-1);
 let first=0,last=0;
 for(let i=1;i<pages.length;i++){
  if(from>=pages[i].start)first=i;
  if(end>=pages[i].start)last=i;
 }
 if(first!==last)return undefined;
 return {from:pages[first].bodyStart,to:pages[first].end};
}
export function currentPageTaskCounts(editor:Editor):ChecklistCounts{
 if(editor.isDestroyed)return {total:0,done:0,pending:0};
 const range=selectedPageTaskRange(editor);
 if(!range)return {total:0,done:0,pending:0};
 const {from,to}=range;
 let total=0,done=0;
 editor.state.doc.nodesBetween(from,to,node=>{
  if(node.type.name==="waveChecklistItem"){
   total++;
   if(node.attrs.done===true)done++;
  }
 });
 return {total,done,pending:total-done};
}
/** Complete or reset tasks on the active page as one undoable edit,
 * without touching other pages or rebuilding nested sections. */
export function setCurrentPageTasksDone(editor:Editor,done:boolean):number{
 if(!editor.isEditable||editor.isDestroyed)return 0;
 const range=selectedPageTaskRange(editor);
 if(!range)return 0;
 const {from,to}=range;
 const updates:{pos:number;attrs:Record<string,unknown>}[]=[];
 editor.state.doc.nodesBetween(from,to,(node,pos)=>{
  if(node.type.name==="waveChecklistItem"&&node.attrs.done!==done)
   updates.push({pos,attrs:{...node.attrs,done}});
 });
 if(!updates.length)return 0;
 let tr=editor.state.tr;
 for(const item of updates)tr=tr.setNodeMarkup(item.pos,undefined,item.attrs);
 editor.view.dispatch(tr.scrollIntoView());
 return updates.length;
}

/** Turn selected paragraphs into independent saved tasks (or tasks back into
 * paragraphs) as one undoable edit. This never reconstructs text from HTML:
 * inline marks, bidi direction and text remain the original ProseMirror
 * fragments. Mixed media, headings, page dividers and nested list structures
 * are rejected together instead of silently deleting unsupported content. */
export function convertSelectedChecklistBlocks(
 editor:Editor,mode:"tasks"|"paragraphs",shape:CheckShape="square"
):number{
 if(!editor.isEditable||editor.isDestroyed||(mode!=="tasks"&&mode!=="paragraphs"))return 0;
 const {state}=editor;
 if(editor.view.composing||continuationInsideCollapsedFold(state))return 0;
 const selection=state.selection;
 // Conversion is narrower than general block movement: only direct
 // paragraph/task siblings inside a single explicitly supported container.
 // A selection crossing containers or pages is rejected in full.
 const {$from,$to}=selection;
 if(selection instanceof TextSelection&&(!safeWaveMarkBoundary($from)||!safeWaveMarkBoundary($to)))return 0;
 const allowed=new Set(["doc","waveFold","waveCallout","blockquote"]);
 let parent:PMNode|undefined,first=-1,last=-1,from=0,to=0;
 for(let depth=Math.min($from.depth,$to.depth);depth>=0;depth--){
  const candidate=$from.node(depth);
  if(candidate!==$to.node(depth)||$from.start(depth)!==$to.start(depth)||!allowed.has(candidate.type.name))continue;
  const base=$from.start(depth);
  let offset=base;
  for(let index=0;index<candidate.childCount;index++){
   const child=candidate.child(index),end=offset+child.nodeSize;
   // A range ending at the first caret of a following direct textblock
   // includes its opening token, not its text. Do not convert that row.
   const exclusiveEnd=selection instanceof TextSelection&&!selection.empty&&
    child.isTextblock&&selection.to===offset+1&&selection.from<offset;
   const selected=!exclusiveEnd&&(selection.empty?selection.from>=offset&&selection.from<end:selection.from<end&&selection.to>offset);
   if(selected){if(first<0){first=index;from=offset;}last=index+1;to=end;}
   offset=end;
  }
  parent=candidate;
  break;
 }
 if(!parent)return 0;
 if(first>=last||first<0||last>parent.childCount)return 0;
 const fromType=mode==="tasks"?"paragraph":"waveChecklistItem";
 const toType=mode==="tasks"?state.schema.nodes.waveChecklistItem:state.schema.nodes.paragraph;
 if(!toType||(mode==="tasks"&&!["square","circle","diamond","check"].includes(shape)))return 0;
 const replacements:PMNode[]=[];
 for(let index=first;index<last;index++){
  const node=parent.child(index);
  if(node.type.name!==fromType)return 0;
  const attrs=mode==="tasks"
   ? {...node.attrs,shape,done:false}
   : {...node.attrs,shape:undefined,done:undefined};
  // The paragraph schema receives text-direction but not checklist metadata.
  if(mode==="paragraphs"){delete attrs.shape;delete attrs.done;}
  if(!toType.validContent(node.content))return 0;
  replacements.push(toType.create(attrs,node.content,node.marks));
 }
 const replacement=Fragment.fromArray(replacements);
 if(!parent.canReplace(first,last,replacement))return 0;
 const tr=closeHistory(state.tr).replaceWith(from,to,replacement).scrollIntoView();
 if(!tr.doc.type.validContent(tr.doc.content))return 0;
 // Identical node sizes preserve the original range, except for a
 // trailing exclusive caret, which stays at the last converted text.
 if(selection instanceof TextSelection){
  const right=selection.to===to+1?to-1:selection.to;
  tr.setSelection(TextSelection.create(tr.doc,selection.anchor<=selection.head?selection.from:right,selection.anchor<=selection.head?right:selection.from));
 }
 else if(selection instanceof NodeSelection){const node=tr.doc.nodeAt(selection.from);if(node&&NodeSelection.isSelectable(node))tr.setSelection(NodeSelection.create(tr.doc,selection.from));}
 editor.view.dispatch(tr);
 return replacements.length;
}

/** Touch equivalent of Enter for the existing checklist, bullet and numbered
 * lists. A selected range is never deleted by this explicit toolbar action.
 * Keep paragraph attributes and typing marks when splitting an ordinary item. */
export function continueSelectedListItem(editor:Editor):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing||!editor.state.selection.empty)return false;
 const {state}=editor,{$from}=state.selection,paragraph=$from.parent;
 if(continuationInsideCollapsedFold(state))return false;
 if(paragraph.type.name==="waveChecklistItem")return continueSelectedChecklistItem(editor);
 if(!(state.selection instanceof TextSelection)||paragraph.type.name!=="paragraph"||$from.depth<3||!safeWaveMarkBoundary($from))return false;
 const item=$from.node($from.depth-1),list=$from.node($from.depth-2);
 if(item.type.name!=="listItem"||!["bulletList","orderedList"].includes(list.type.name))return false;
 const empty=paragraph.content.size===0;
 // Do not lift an empty paragraph if its item contains another paragraph or nested list.
 if(empty&&item.childCount!==1)return false;
 const command=empty?liftListItem(item.type):splitListItem(item.type);
 return command(state,tr=>{
  // Continuing/exiting a list is an explicit structural edit; Undo
  // returns to the text immediately before the action, not before typing.
  closeHistory(tr);
  const next=tr.selection.$from;
  if(next.parent.type===paragraph.type&&next.depth>0){
   if(!next.parent.hasMarkup(paragraph.type,paragraph.attrs,paragraph.marks))
    tr.setNodeMarkup(next.before(),undefined,paragraph.attrs,paragraph.marks);
   keepTaskTypingMarks(state,tr);
  }
  editor.view.dispatch(tr.scrollIntoView());
 });
}

/** Insert empty ordinary list items next to the current item. Do not split
 * its text, move nested children or rebuild ordered-list numbering. */
export function insertEmptyListItems(editor:Editor,count:number,side:"before"|"after"):boolean{
 if(!editor.isEditable||editor.isDestroyed||!Number.isSafeInteger(count)||count<1||count>10||
    (side!=="before"&&side!=="after"))return false;
 const {state}=editor,selection=state.selection;
 if(editor.view.composing||continuationInsideCollapsedFold(state)||!(selection instanceof TextSelection)||!selection.empty)return false;
 const {$from}=selection,paragraph=$from.parent;
 if(paragraph.type.name!=="paragraph"||$from.depth<3)return false;
 const itemDepth=$from.depth-1,listDepth=itemDepth-1;
 const item=$from.node(itemDepth),list=$from.node(listDepth);
 if(item.type.name!=="listItem"||!["bulletList","orderedList"].includes(list.type.name))return false;
 const index=$from.index(listDepth)+(side==="after"?1:0);
 const empty=paragraph.type.create(paragraph.attrs);
 if(!item.type.validContent(Fragment.from(empty)))return false;
 const children=Fragment.fromArray(Array.from({length:count},()=>item.type.create(item.attrs,empty)));
 if(!list.canReplace(index,index,children))return false;
 const pos=side==="before"?$from.before(itemDepth):$from.after(itemDepth);
 const tr=closeHistory(state.tr).insert(pos,children);
 tr.setSelection(TextSelection.create(tr.doc,pos+2));
 keepTaskTypingMarks(state,tr);
 editor.view.dispatch(tr.scrollIntoView());
 return true;
}

/** Convert the selected consecutive simple items of ONE ordinary list to
 * independent checklist rows. Preserve the unselected portions of the list,
 * including the starting number of a remaining ordered-list suffix.
 * Refuse nested/multi-paragraph selected items instead of flattening them. */
export function convertSelectedListItemsToTasks(editor:Editor,shape:CheckShape="square"):number{
 if(!editor.isEditable||editor.isDestroyed||!["square","circle","diamond","check"].includes(shape))return 0;
 const {state}=editor,{selection}=state;
 if(editor.view.composing||continuationInsideCollapsedFold(state))return 0;
 if(!(selection instanceof TextSelection)||!safeWaveMarkBoundary(selection.$from)||!safeWaveMarkBoundary(selection.$to))return 0;
 const {$from,$to}=selection,depth=$from.depth-2;
 if(depth<1||$to.depth!==$from.depth)return 0;
 const list=$from.node(depth),parent=$from.node(depth-1);
 if(!["bulletList","orderedList"].includes(list.type.name)||
    !["doc","waveFold","waveCallout","blockquote"].includes(parent.type.name)||
    $to.node(depth)!==list||$from.start(depth)!==$to.start(depth)||
    $from.parent.type.name!=="paragraph"||$to.parent.type.name!=="paragraph")return 0;
 const first=$from.index(depth);
 let last=$to.index(depth);
 const endsBeforeNext=!selection.empty&&last>first&&$to.parentOffset===0&&$to.index(depth+1)===0;
 if(endsBeforeNext)last--;
 if(first<0||last<first||last>=list.childCount)return 0;
 const task=state.schema.nodes.waveChecklistItem;
 if(!task)return 0;
 const before:PMNode[]=[],after:PMNode[]=[],converted:PMNode[]=[];
 for(let i=0;i<list.childCount;i++){
  const item=list.child(i);
  if(i<first){before.push(item);continue;}
  if(i>last){after.push(item);continue;}
  const para=item.firstChild;
  if(item.type.name!=="listItem"||item.childCount!==1||!para||para.type.name!=="paragraph"||
     !task.validContent(para.content))return 0;
  converted.push(task.create({...para.attrs,shape,done:false},para.content,para.marks));
 }
 const listPos=$from.before(depth),index=$from.index(depth-1);
 const output:PMNode[]=[];
 const prefix=before.length?list.type.create(list.attrs,Fragment.fromArray(before),list.marks):undefined;
 if(prefix)output.push(prefix);
 output.push(...converted);
 if(after.length){
  const attrs={...list.attrs};
  if(list.type.name==="orderedList"){
   const start=Number(attrs.start??1);
   if(!Number.isSafeInteger(start)||!Number.isSafeInteger(start+last+1))return 0;
   attrs.start=start+last+1;
  }
  output.push(list.type.create(attrs,Fragment.fromArray(after),list.marks));
 }
 const fragment=Fragment.fromArray(output);
 if(!parent.canReplace(index,index+1,fragment))return 0;
 const firstPos=listPos+(prefix?.nodeSize??0);
 const lastPos=firstPos+converted.slice(0,-1).reduce((sum,node)=>sum+node.nodeSize,0);
 const left=firstPos+1+$from.parentOffset,right=lastPos+1+(endsBeforeNext?converted[converted.length-1].content.size:$to.parentOffset);
 const tr=closeHistory(state.tr).replaceWith(listPos,listPos+list.nodeSize,fragment);
 tr.setSelection(TextSelection.create(tr.doc,selection.anchor<=selection.head?left:right,selection.anchor<=selection.head?right:left));
 editor.view.dispatch(tr.scrollIntoView());
 return converted.length;
}

/** Explicit inverse of list-to-task conversion. Convert only consecutive
 * task siblings, preserving original inline content and text attributes.
 * The ordinary list has no completion flags; Undo restores them exactly. */
export function convertSelectedTasksToList(editor:Editor,kind:"bulletList"|"orderedList"):number{
 if(!editor.isEditable||editor.isDestroyed||!["bulletList","orderedList"].includes(kind))return 0;
 const {state}=editor,{selection}=state;
 if(editor.view.composing||continuationInsideCollapsedFold(state))return 0;
 if(!(selection instanceof TextSelection)||selection.$from.parent.type.name!=="waveChecklistItem"||
    !safeWaveMarkBoundary(selection.$from)||!safeWaveMarkBoundary(selection.$to))return 0;
 // The first caret of a following ordinary paragraph is an exclusive
 // endpoint, not an additional selected block.
 if(selection.$to.parent.type.name!=="waveChecklistItem"&&
    (selection.empty||selection.$to.parentOffset!==0||!selection.$to.parent.isTextblock))return 0;
 const rows=selectedChecklistRows(editor,true);
 if(!rows.length)return 0;
 const from=rows[0].pos,last=rows[rows.length-1],to=last.pos+last.node.nodeSize;
 const at=state.doc.resolve(from),parent=at.parent,index=at.index();
 if(!["doc","waveFold","waveCallout","blockquote"].includes(parent.type.name))return 0;
 if(rows.some((row,i)=>parent.maybeChild(index+i)!==row.node||
    (i>0&&row.pos!==rows[i-1].pos+rows[i-1].node.nodeSize)))return 0;
 const paragraph=state.schema.nodes.paragraph,item=state.schema.nodes.listItem,list=state.schema.nodes[kind];
 if(!paragraph||!item||!list)return 0;
 const items:PMNode[]=[];
 for(const {node} of rows){
  if(!paragraph.validContent(node.content))return 0;
  const p=paragraph.create(node.attrs,node.content,node.marks);
  if(!item.validContent(Fragment.from(p)))return 0;
  items.push(item.create(null,p));
 }
 const children=Fragment.fromArray(items);
 if(!list.validContent(children))return 0;
 const replacement=list.create(null,children);
 if(!parent.canReplaceWith(index,index+rows.length,list))return 0;
 const left=from+3+selection.$from.parentOffset;
 const right=from+3+items.slice(0,-1).reduce((size,node)=>size+node.nodeSize,0)+
  (selection.to===to+1?last.node.content.size:selection.$to.parentOffset);
 const tr=closeHistory(state.tr).replaceWith(from,to,replacement);
 tr.setSelection(TextSelection.create(tr.doc,selection.anchor<=selection.head?left:right,selection.anchor<=selection.head?right:left));
 editor.view.dispatch(tr.scrollIntoView());
 return rows.length;
}

/** Continue several ordinary list items at once. Insert a new empty
 * sibling after each selected item (including any existing nested children).
 * Preserve the enclosing list and its starting number, text and formatting. */
export function continueSelectedOrdinaryListRows(editor:Editor):number{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing||continuationInsideCollapsedFold(editor.state))return 0;
 const {state}=editor,{selection}=state;
 if(!(selection instanceof TextSelection)||selection.empty||!safeWaveMarkBoundary(selection.$from)||!safeWaveMarkBoundary(selection.$to))return 0;
 const {$from,$to}=selection,depth=$from.depth-2;
 if(depth<1||$to.depth!==$from.depth||$from.parent.type.name!=="paragraph"||$to.parent.type.name!=="paragraph")return 0;
 const list=$from.node(depth);
 if(!["bulletList","orderedList"].includes(list.type.name)||$to.node(depth)!==list||$from.start(depth)!==$to.start(depth))return 0;
 const first=$from.index(depth);
 let last=$to.index(depth);
 // A range ending at the very start of the next item did not select its
 // text. Only exclude that item when the endpoint is in its FIRST paragraph.
 if(last>first&&$to.parentOffset===0&&$to.index(depth+1)===0)last--;
 if(first<0||last<first||last>=list.childCount||last-first+1>100)return 0;
 const rows:{pos:number;node:PMNode}[]=[];
 for(let index=first;index<=last;index++){
  const item=list.child(index),p=item.firstChild;
  if(item.type.name!=="listItem"||!p||p.type.name!=="paragraph")return 0;
  const blank=p.type.create(p.attrs);
  if(!item.type.validContent(Fragment.from(blank)))return 0;
  const next=item.type.create(item.attrs,blank);
  if(!list.canReplace(index+1,index+1,Fragment.from(next)))return 0;
  rows.push({pos:$from.start(depth)+waveChildOffset(list,index)+item.nodeSize,node:next});
 }
 const tr=closeHistory(state.tr);
 for(let index=rows.length-1;index>=0;index--)tr.insert(rows[index].pos,rows[index].node);
 tr.setSelection(TextSelection.create(tr.doc,rows[0].pos+2));
 keepTaskTypingMarks(state,tr);
 editor.view.dispatch(tr.scrollIntoView());
 return rows.length;
}
