import {Fragment,type Node as PMNode} from "@tiptap/pm/model";
import type {Editor} from "@tiptap/react";
import {NodeSelection,TextSelection,Selection} from "@tiptap/pm/state";
import {closeHistory} from "@tiptap/pm/history";
import {canSplit} from "@tiptap/pm/transform";
import {notePageMemory} from "./note-page-memory";
import {safeWaveMarkBoundary} from "./wave-format-selection";

/** A page consists of its divider and all following top-level blocks up to
 * the next divider. Nested dividers are intentionally not rearranged:
 * nested dividers remain inside their parent sections and do not split pages. */
type PageRange={start:number;bodyStart:number;end:number};
export function topLevelPageRanges(doc:PMNode):PageRange[]{
 const positions:number[]=[0];
 doc.forEach((node,pos)=>{
  if(node.type.name==="wavePageBreak")positions.push(pos);
 });
 return positions.map((start,index)=>({
  start,bodyStart:index===0?0:start+(doc.nodeAt(start)?.nodeSize||1),
  end:positions[index+1]??doc.content.size
 }));
}
/** Navigate within the requested page, without editing the note or creating
 * undo entries. A page containing only media or an empty divider is valid.
 * Selection.findFrom avoids illegal TextSelection at top-level boundaries. */
export function navigateWavePage(editor:Editor,index:number,edge:"start"|"end"="start",focus=true):boolean{
 if(editor.isDestroyed||editor.view.composing||!Number.isSafeInteger(index)||(edge!=="start"&&edge!=="end"))return false;
 const {state,view}=editor,{doc}=state;
 const page=topLevelPageRanges(doc)[index];
 if(!page)return false;
 const boundary=edge==="start"?page.bodyStart:page.end;
 const found=page.bodyStart<page.end?Selection.findFrom(doc.resolve(boundary),edge==="start"?1:-1):null;
 let selection=found&&found.from>=page.bodyStart&&found.from<page.end&&found.to<=page.end
  ?found:index>0&&doc.nodeAt(page.start)?.type.name==="wavePageBreak"
   ?NodeSelection.create(doc,page.start):null;
 if(!selection)return false;
 // A page jump must not put the caret inside a collapsed section. Select
 // its outermost visible header instead, without changing saved fold state.
 for(let depth=1;depth<=selection.$from.depth;depth++){
  const ancestor=selection.$from.node(depth);
  if(ancestor.type.name==="waveFold"&&ancestor.attrs.collapsed===true&&NodeSelection.isSelectable(ancestor)){
   selection=NodeSelection.create(doc,selection.$from.before(depth));break;
  }
 }
 view.dispatch(state.tr.setSelection(selection).setMeta("addToHistory",false).scrollIntoView());
 if(focus)view.focus();
 return true;
}
function currentPageIndex(pages:PageRange[],pos:number):number{
 let index=0;
 for(let i=1;i<pages.length;i++)if(pos>=pages[i].start)index=i;
 return index;
}
/** A page command must not guess its target from a selection crossing pages.
 * The right edge is exclusive: selecting text up to a divider is still only
 * a selection of the preceding page. */
function singleSelectedPageIndex(pages:PageRange[],selection:Selection):number|undefined{
 const first=currentPageIndex(pages,selection.from);
 const end=selection.empty?selection.to:Math.max(selection.from,selection.to-1);
 return currentPageIndex(pages,end)===first?first:undefined;
}
/** Keep the generated copy suffix visible within the persisted label limit.
 * Never split a UTF-16 surrogate pair at the boundary. The original label
 * remains unchanged on the original page. */
export function pageCopyLabel(label:string,suffix:string):string{
 let base=label.slice(0,Math.max(0,80-suffix.length));
 if(/[\uD800-\uDBFF]$/.test(base))base=base.slice(0,-1);
 return base+suffix;
}

/** Duplicate the whole logical page as ONE undoable ProseMirror transaction.
 * No attachment IDs are regenerated: both copies are in the SAME saved note
 * and retain a valid reference to the same locally stored binary files. */
export function duplicateCurrentPage(editor:Editor):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing)return false;
 const {doc,schema,selection}=editor.state;
 const pages=topLevelPageRanges(doc),divider=schema.nodes.wavePageBreak;
 if(!pages.length||!divider)return false;
 const i=singleSelectedPageIndex(pages,selection);
 if(i===undefined)return false;
 const page=pages[i];
 const body=doc.content.cut(page.bodyStart,page.end);
 const original=i>0?doc.nodeAt(page.start):undefined;
 const oldLabel=String(original?.attrs.label||"Страница "+(i+1));
 const label=pageCopyLabel(oldLabel," — копия");
 const marker=divider.create({...original?.attrs,label,autoLayout:false});
 const copied=Fragment.from(marker).append(body);
 const at=doc.resolve(page.end);
 if(at.parent!==doc||!doc.canReplace(at.index(),at.index(),copied))return false;
 const tr=closeHistory(editor.state.tr).replaceWith(page.end,page.end,copied);
 // Focus the duplicate, not the old original. A second duplicate should
 // operate on the new page. Preserve the relative caret or selected divider.
 const delta=page.end+marker.nodeSize-page.bodyStart;
 if(selection instanceof NodeSelection&&i>0&&selection.from===page.start)
  tr.setSelection(NodeSelection.create(tr.doc,page.end));
 else if(selection instanceof NodeSelection&&selection.from>=page.bodyStart&&selection.to<=page.end)
  tr.setSelection(NodeSelection.create(tr.doc,selection.from+delta));
 else if(selection instanceof TextSelection&&selection.from>=page.bodyStart&&selection.to<=page.end)
  tr.setSelection(TextSelection.create(tr.doc,selection.anchor+delta,selection.head+delta));
 else tr.setSelection(Selection.near(tr.doc.resolve(Math.min(page.end+marker.nodeSize+1,tr.doc.content.size))));
 editor.view.dispatch(tr.scrollIntoView());
 return true;
}
/** Create two or three independent page copies in ONE undoable transaction.
 * Shared embedded media IDs are intentional inside the same note. The
 * original page and each copied section retain every mark, field and label.
 * Reject cross-page selections and invalid counts rather than partial edits. */
export function duplicateCurrentPageMultiple(editor:Editor,count:2|3):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing||(count!==2&&count!==3))return false;
 const {state,view}=editor,{doc,schema,selection}=state;
 const pages=topLevelPageRanges(doc),divider=schema.nodes.wavePageBreak;
 if(!divider)return false;
 const index=singleSelectedPageIndex(pages,selection);
 if(index===undefined)return false;
 const page=pages[index],body=doc.content.cut(page.bodyStart,page.end);
 const original=index>0?doc.nodeAt(page.start):undefined;
 const originalLabel=String(original?.attrs.label||"Страница "+(index+1));
 let copies=Fragment.empty;
 for(let n=1;n<=count;n++){
  const marker=divider.create({...original?.attrs,label:pageCopyLabel(originalLabel," — копия "+n),autoLayout:false});
  copies=copies.append(Fragment.from(marker)).append(body);
 }
 const $target=doc.resolve(page.end);
 if($target.parent!==doc||!doc.canReplace($target.index(),$target.index(),copies))return false;
 const tr=closeHistory(state.tr).insert(page.end,copies);
 if(!tr.doc.type.validContent(tr.doc.content))return false;
 const last=page.end+(count-1)*(body.size+divider.create().nodeSize),lastBody=last+divider.create().nodeSize;
 if(selection instanceof NodeSelection&&index>0&&selection.from===page.start)
  tr.setSelection(NodeSelection.create(tr.doc,last));
 else if(selection instanceof NodeSelection&&selection.from>=page.bodyStart&&selection.to<=page.end)
  tr.setSelection(NodeSelection.create(tr.doc,selection.from+lastBody-page.bodyStart));
 else if(selection instanceof TextSelection&&selection.from>=page.bodyStart&&selection.to<=page.end){
  const diff=lastBody-page.bodyStart;
  tr.setSelection(TextSelection.create(tr.doc,selection.anchor+diff,selection.head+diff));
 }else tr.setSelection(Selection.near(tr.doc.resolve(Math.min(lastBody+1,tr.doc.content.size))));
 view.dispatch(tr.scrollIntoView());
 return true;
}

/** Reorder pages after the initial page without rebuilding individual blocks
 * or losing formatting, media, section trees or saved page labels. The initial
 * page is special (it has no divider), so it is deliberately never swapped. */
export function moveCurrentPage(editor:Editor,direction:"up"|"down"):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing||(direction!=="up"&&direction!=="down"))return false;
 const {doc,selection}=editor.state;
 const pages=topLevelPageRanges(doc);
 if(pages.length<3)return false;
 const index=singleSelectedPageIndex(pages,selection);
 if(index===undefined)return false;
 const other=index+(direction==="up"?-1:1);
 if(index<1||other<1||other>=pages.length)return false;
 const left=pages[Math.min(index,other)],right=pages[Math.max(index,other)];
 if(left.end!==right.start)return false;
 const replacement=doc.content.cut(right.start,right.end).append(doc.content.cut(left.start,left.end));
 const $from=doc.resolve(left.start),$to=doc.resolve(right.end);
 if($from.parent!==doc||$to.parent!==doc||!doc.canReplace($from.index(),$to.index(),replacement))return false;
 const tr=closeHistory(editor.state.tr).replaceWith(left.start,right.end,replacement);
 // A ProseMirror ReplaceStep maps the old selection to the replaced boundary.
 // Keep the cursor or selected node inside the MOVED page instead. Otherwise
 // a second tap on Move can unexpectedly move a different page.
 const original=pages[index];
 const movedStart=direction==="down"?left.start+(right.end-right.start):left.start;
 const shift=movedStart-original.start;
 const anchor=selection.anchor+shift,head=selection.head+shift;
 if(selection instanceof NodeSelection){
  tr.setSelection(NodeSelection.create(tr.doc,selection.from+shift));
 }else if(selection instanceof TextSelection){
  tr.setSelection(TextSelection.create(tr.doc,anchor,head));
 }else{
  tr.setSelection(Selection.near(tr.doc.resolve(selection.from+shift)));
 }
 editor.view.dispatch(tr.scrollIntoView());
 return true;
}

/** Move the active named page directly to the first or last editable page.
 * Initial undivided page remains fixed; all child nodes are preserved. */
export function moveCurrentPageToEdge(editor:Editor,edge:"first"|"last"):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing||(edge!=="first"&&edge!=="last"))return false;
 const {state,view}=editor,{doc,selection}=state,pages=topLevelPageRanges(doc);
 if(pages.length<3)return false;
 const i=singleSelectedPageIndex(pages,selection);
 if(i===undefined||i<1||(edge==="first"&&i===1)||(edge==="last"&&i===pages.length-1))return false;
 const page=pages[i],nodes=doc.content.cut(page.start,page.end);
 if(nodes.firstChild?.type.name!=="wavePageBreak")return false;
 let tr=closeHistory(state.tr).delete(page.start,page.end);
 const at=edge==="first"?pages[1].start:tr.doc.content.size,$at=tr.doc.resolve(at);
 if($at.parent!==tr.doc||!tr.doc.canReplace($at.index(),$at.index(),nodes))return false;
 tr=tr.insert(at,nodes);
 const delta=at-page.start;
 if(selection instanceof NodeSelection)tr.setSelection(NodeSelection.create(tr.doc,selection.from+delta));
 else if(selection instanceof TextSelection)
  tr.setSelection(TextSelection.create(tr.doc,selection.anchor+delta,selection.head+delta));
 else tr.setSelection(Selection.near(tr.doc.resolve(selection.from+delta)));
 if(!tr.doc.type.validContent(tr.doc.content))return false;
 view.dispatch(tr.scrollIntoView());
 return true;
}

/** Move a named page directly to any existing page position. The first
 * divider-free page stays fixed. Keep the entire original subtree, including
 * media IDs and inline marks; one transaction preserves Undo history.
 * Refuse selections spanning pages instead of moving only their first half. */
export function moveCurrentPageToIndex(editor:Editor,targetIndex:number):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing)return false;
 const {state,view}=editor,{doc,selection}=state;
 const pages=topLevelPageRanges(doc),sourceIndex=singleSelectedPageIndex(pages,selection);
 if(pages.length<3||sourceIndex===undefined||sourceIndex<1||
    !Number.isSafeInteger(targetIndex)||targetIndex<1||targetIndex>=pages.length||
    targetIndex===sourceIndex)return false;
 const source=pages[sourceIndex];
 const moving=doc.content.cut(source.start,source.end);
 if(moving.firstChild?.type.name!=="wavePageBreak")return false;
 let tr=closeHistory(state.tr).delete(source.start,source.end);
 const remaining=topLevelPageRanges(tr.doc);
 const at=targetIndex===pages.length-1?tr.doc.content.size:remaining[targetIndex]?.start;
 if(at===undefined)return false;
 const $at=tr.doc.resolve(at);
 if($at.parent!==tr.doc||!tr.doc.canReplace($at.index(),$at.index(),moving))return false;
 tr=tr.insert(at,moving);
 const offset=at-source.start;
 if(selection instanceof NodeSelection)
  tr.setSelection(NodeSelection.create(tr.doc,selection.from+offset));
 else if(selection instanceof TextSelection)
  tr.setSelection(TextSelection.create(tr.doc,selection.anchor+offset,selection.head+offset));
 else tr.setSelection(Selection.near(tr.doc.resolve(selection.from+offset)));
 if(!tr.doc.type.validContent(tr.doc.content))return false;
 view.dispatch(tr.scrollIntoView());
 return true;
}

/** Insert a new, empty top-level page AFTER the active page without splitting
 * text blocks, images, audio, or nested sections. One undoable transaction. */
export function insertBlankPageAfter(editor:Editor):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing)return false;
 const {doc,schema,selection}=editor.state;
 const pages=topLevelPageRanges(doc),divider=schema.nodes.wavePageBreak,paragraph=schema.nodes.paragraph;
 if(!pages.length||!divider||!paragraph)return false;
 const index=singleSelectedPageIndex(pages,selection);
 if(index===undefined)return false;
 const at=pages[index].end;
 const content=Fragment.fromArray([divider.create(),paragraph.create()]);
 const resolved=doc.resolve(at);
 if(resolved.parent!==doc||!doc.canReplace(resolved.index(),resolved.index(),content))return false;
 const tr=closeHistory(editor.state.tr).insert(at,content);
 tr.setSelection(TextSelection.create(tr.doc,at+divider.create().nodeSize+1));
 editor.view.dispatch(tr.scrollIntoView());
 return true;
}

/** Insert an empty page immediately before the current logical page.
 * The first page has no divider: prepend [empty paragraph, divider] instead
 * of introducing an invalid leading marker or rewriting the first page. */
export function insertBlankPageBefore(editor:Editor):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing)return false;
 const {doc,schema,selection}=editor.state;
 const pages=topLevelPageRanges(doc),divider=schema.nodes.wavePageBreak,paragraph=schema.nodes.paragraph;
 if(!divider||!paragraph||!pages.length)return false;
 const index=singleSelectedPageIndex(pages,selection);
 if(index===undefined)return false;
 const at=pages[index].start;
 const content=Fragment.fromArray(index===0?
   [paragraph.create(),divider.create()]:[divider.create(),paragraph.create()]);
 const $at=doc.resolve(at);
 if($at.parent!==doc||!doc.canReplace($at.index(),$at.index(),content))return false;
 const tr=closeHistory(editor.state.tr).insert(at,content);
 tr.setSelection(TextSelection.create(tr.doc,index===0?1:at+divider.create().nodeSize+1));
 editor.view.dispatch(tr.scrollIntoView());
 return true;
}

/** Add 2–5 empty pages BEFORE the selected page in one Undo step.
 * The first page is divider-free, so preserve that invariant even when
 * adding multiple pages before it. Never rebuild text or change media IDs. */
export function insertBlankPagesBefore(editor:Editor,count:number):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing||!Number.isSafeInteger(count)||count<2||count>5)return false;
 const {state,view}=editor,{doc,schema,selection}=state;
 const pages=topLevelPageRanges(doc),index=singleSelectedPageIndex(pages,selection);
 const divider=schema.nodes.wavePageBreak,paragraph=schema.nodes.paragraph;
 if(index===undefined||!divider||!paragraph)return false;
 const at=pages[index].start;
 const nodes:PMNode[]=[];
 for(let i=0;i<count;i++){
  if(index===0)nodes.push(paragraph.create(),divider.create());
  else nodes.push(divider.create(),paragraph.create());
 }
 const fragment=Fragment.fromArray(nodes),$at=doc.resolve(at);
 if($at.parent!==doc||!doc.canReplace($at.index(),$at.index(),fragment))return false;
 const tr=closeHistory(state.tr).insert(at,fragment);
 if(!tr.doc.type.validContent(tr.doc.content))return false;
 tr.setSelection(TextSelection.create(tr.doc,index===0?1:at+divider.create().nodeSize+1));
 view.dispatch(tr.scrollIntoView());
 return true;
}

/** Add 2–5 blank pages directly after the active page in ONE transaction.
 * Refuse selections spanning pages; do not touch saved text, photos or marks. */
export function insertBlankPagesAfter(editor:Editor,count:number):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing||!Number.isSafeInteger(count)||count<2||count>5)return false;
 const {state,view}=editor,{doc,schema,selection}=state;
 const pages=topLevelPageRanges(doc),index=singleSelectedPageIndex(pages,selection);
 const divider=schema.nodes.wavePageBreak,paragraph=schema.nodes.paragraph;
 if(index===undefined||!divider||!paragraph)return false;
 const at=pages[index].end;
 const nodes:PMNode[]=[];
 for(let i=0;i<count;i++)nodes.push(divider.create(),paragraph.create());
 const content=Fragment.fromArray(nodes),$at=doc.resolve(at);
 if($at.parent!==doc||!doc.canReplace($at.index(),$at.index(),content))return false;
 const tr=closeHistory(state.tr).insert(at,content);
 tr.setSelection(TextSelection.create(tr.doc,at+divider.create().nodeSize+1));
 if(!tr.doc.type.validContent(tr.doc.content))return false;
 view.dispatch(tr.scrollIntoView());
 return true;
}

/** Split an ordinary paragraph at the caret into two pages.
 * The original rich ProseMirror fragments are reused verbatim. Everything
 * after the caret (including inline marks) stays on the new page, and the
 * operation remains one undoable transaction. Only quote/callout wrappers
 * may continue across a page; never split folds, tasks, lists or tables. */
export function splitPageAtCaret(editor:Editor,measuredPosition?:number,automatic=false):boolean{
 if(!editor.isEditable||editor.isDestroyed)return false;
 const {state,view}=editor,{doc,schema,selection}=state;
 if(!selection.empty||view.composing)return false;
 if(measuredPosition!==undefined&&(!Number.isSafeInteger(measuredPosition)||measuredPosition<0||measuredPosition>doc.content.size))return false;
 const $pos=measuredPosition===undefined?selection.$from:doc.resolve(measuredPosition);
 if(measuredPosition!==undefined&&(!$pos.sameParent(selection.$from)||view.composing))return false;
 // Page splitting is for normal paragraphs only. Never turn one checked task
 // into two separate checked tasks or split a heading by accident.
 if($pos.depth<1||$pos.depth>8||$pos.parent.type.name!=="paragraph")return false;
 for(let d=1;d<$pos.depth;d++)if(!["blockquote","waveCallout"].includes($pos.node(d).type.name))return false;
 const paragraph=$pos.parent;
 const offset=$pos.parentOffset;
 // Splitting at a boundary creates an unexpected blank page. Use the
 // explicit "before" / "after" actions instead.
 if(offset<=0||offset>=paragraph.content.size)return false;
 // Explicit and measured cuts must both keep each concealed answer and
 // inline code run intact. Explicit cuts may surround an inline atom.
 if(!measuredParagraphBoundaryFilter(paragraph,measuredPosition===undefined)?.(offset))return false;
 const divider=schema.nodes.wavePageBreak;
 if(!divider)return false;
 // ProseMirror positions count UTF-16 units. A programmatic selection
 // inside an emoji must not create two invalid strings on separate pages.
 const before=paragraph.textBetween(offset-1,offset,"","\uFFFC");
 const after=paragraph.textBetween(offset,offset+1,"","\uFFFC");
 if(/[\uD800-\uDBFF]$/.test(before)&&/^[\uDC00-\uDFFF]/.test(after))return false;
 if(/^[\p{M}\u200D]/u.test(after)||before==="\u200D")return false;
 if($pos.depth>1)return splitNestedWaveParagraph(editor,$pos.pos,automatic,measuredPosition===undefined);
 const left=paragraph.copy(paragraph.content.cut(0,offset));
 const right=paragraph.copy(paragraph.content.cut(offset));
 if(!left.type.validContent(left.content)||!right.type.validContent(right.content))return false;
 const boundary=divider.create(automatic?{autoLayout:true}:undefined);
 const replacement=Fragment.fromArray([left,boundary,right]);
 const index=$pos.index(0),root=doc;
 if(!root.canReplace(index,index+1,replacement))return false;
 const from=$pos.before(1),to=from+paragraph.nodeSize;
 const tr=closeHistory(state.tr).replaceWith(from,to,replacement);
 // Explicit commands select the continuation; live reflow preserves
 // the user's logical caret and typing marks on either side of the cut.
 const continuation=from+left.nodeSize+boundary.nodeSize+1;
 const originalOffset=selection.$from.parentOffset;
 const cursor=automatic?(originalOffset<offset?from+1+originalOffset:continuation+originalOffset-offset):continuation;
 if(cursor<=tr.doc.content.size){
  tr.setSelection(TextSelection.create(tr.doc,cursor));
  if(state.storedMarks)tr.setStoredMarks(state.storedMarks);
 }
 view.dispatch(tr.scrollIntoView());
 return true;
}

/** Merge only an active named page into its predecessor. A selection
 * spanning two pages must never delete a guessed divider. One Undo. */
export function mergeCurrentPageWithPrevious(editor:Editor):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing)return false;
 const {doc,selection}=editor.state,pages=topLevelPageRanges(doc);
 const index=singleSelectedPageIndex(pages,selection);
 if(index===undefined||index<1)return false;
 const pos=pages[index].start,divider=doc.nodeAt(pos);
 if(divider?.type.name!=="wavePageBreak")return false;
 const tr=closeHistory(editor.state.tr).delete(pos,pos+divider.nodeSize);
 if(!tr.doc.type.validContent(tr.doc.content))return false;
 editor.view.dispatch(tr.scrollIntoView());
 return true;
}

/** Merge a precise number of following pages into the current one. Delete
 * only top-level markers, backwards in a single undoable transaction.
 * Never touch nested markers, text, media or the next unselected page. */
export function mergeFollowingWavePages(editor:Editor,count:2|3):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing||(count!==2&&count!==3))return false;
 const {state,view}=editor,{doc,selection}=state;
 const pages=topLevelPageRanges(doc),index=singleSelectedPageIndex(pages,selection);
 if(index===undefined||index+count>=pages.length)return false;
 const markers=pages.slice(index+1,index+count+1).map(p=>({pos:p.start,node:doc.nodeAt(p.start)}));
 if(markers.some(item=>item.node?.type.name!=="wavePageBreak"))return false;
 const tr=closeHistory(state.tr);
 for(let i=markers.length-1;i>=0;i--){
  const {pos,node}=markers[i];
  if(!node)return false;
  tr.delete(pos,pos+node.nodeSize);
 }
 if(!tr.doc.type.validContent(tr.doc.content))return false;
 view.dispatch(tr.scrollIntoView());
 return true;
}

/** Merge the current page into two or three preceding pages. Only their
 * top-level boundaries are removed; earlier and later pages stay intact. */
export function mergePrecedingWavePages(editor:Editor,count:2|3):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing||(count!==2&&count!==3))return false;
 const {state,view}=editor,{doc,selection}=state;
 const pages=topLevelPageRanges(doc),index=singleSelectedPageIndex(pages,selection);
 if(index===undefined||index<count)return false;
 const markers=pages.slice(index-count+1,index+1).map(p=>({pos:p.start,node:doc.nodeAt(p.start)}));
 if(markers.some(item=>item.node?.type.name!=="wavePageBreak"))return false;
 const tr=closeHistory(state.tr);
 for(let i=markers.length-1;i>=0;i--){
  const {pos,node}=markers[i];
  if(!node)return false;
  tr.delete(pos,pos+node.nodeSize);
 }
 if(!tr.doc.type.validContent(tr.doc.content))return false;
 view.dispatch(tr.scrollIntoView());
 return true;
}

/** Merge current page with its NEXT page by removing only the top-level
 * divider. This never removes text/media and works for the initial page. */
export function mergeCurrentPageWithNext(editor:Editor):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing)return false;
 const {doc,selection}=editor.state,pages=topLevelPageRanges(doc);
 const index=singleSelectedPageIndex(pages,selection);
 if(index===undefined||index>=pages.length-1)return false;
 const nextDivider=pages[index+1].start,node=doc.nodeAt(nextDivider);
 if(node?.type.name!=="wavePageBreak")return false;
 const tr=closeHistory(editor.state.tr).delete(nextDivider,nextDivider+node.nodeSize);
 if(!tr.doc.type.validContent(tr.doc.content))return false;
 editor.view.dispatch(tr.scrollIntoView());
 return true;
}


/** Only paragraph-only whitespace pages are safe to discard; never erase
 * photos, audio, drawings, checklists, section nodes or nonblank text. */
export function isEmptyPageBody(body:Fragment):boolean{
 for(let i=0;i<body.childCount;i++){
  const node=body.child(i);
  if(node.type.name!=="paragraph")return false;
  // An "empty" paragraph can still carry manual RTL, font, alignment or
  // styled whitespace. Deleting its page would destroy those saved settings.
  const defaults=Object.fromEntries(Object.entries(node.type.spec.attrs??{}).map(([key,spec])=>[key,spec.default]));
  if(Object.keys(node.attrs).some(key=>node.attrs[key]!==defaults[key])||
     node.marks.length)return false;
  let blank=true;
  node.forEach(child=>{
   if(!child.isText||Boolean(child.text?.trim())||child.marks.length)blank=false;
  });
  if(!blank)return false;
 }
 return true;
}

/** Remove all truly empty pages in ONE undoable document transaction.
 * Page 1 is never removed. Work backwards so positions don't shift;
 * keep every non-empty page, binary reference, style and nested block. */
export function removeAllEmptyPages(editor:Editor):number{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing)return 0;
 const {doc}=editor.state,pages=topLevelPageRanges(doc),removed:number[]=[];
 for(let i=1;i<pages.length;i++){
  const p=pages[i],body=doc.content.cut(p.bodyStart,p.end);
  if(isEmptyPageBody(body))removed.push(i);
 }
 if(!removed.length)return 0;
 let tr=closeHistory(editor.state.tr);
 for(let i=removed.length-1;i>=0;i--){
  const page=pages[removed[i]];
  tr=tr.delete(page.start,page.end);
 }
 if(!tr.doc.type.validContent(tr.doc.content))return 0;
 editor.view.dispatch(tr.scrollIntoView());
 return removed.length;
}

/** Erase only a completely empty page. Never remove text, photos, drawings,
 * audio, checklists, or a page that contains even one non-empty nested block. */
export function removeEmptyCurrentPage(editor:Editor):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing)return false;
 const {doc,selection}=editor.state,pages=topLevelPageRanges(doc);
 if(pages.length<=1)return false;
 const index=singleSelectedPageIndex(pages,selection);
 if(index===undefined||index<=0)return false;
 const page=pages[index];
 // A divider followed immediately by another divider is also an empty page.
 // Its body is Fragment.empty, so it is safe to delete that divider alone.
 if(page.end<page.bodyStart)return false;
 const nodes=doc.content.cut(page.bodyStart,page.end);
 if(!isEmptyPageBody(nodes))return false;
 editor.view.dispatch(closeHistory(editor.state.tr).delete(page.start,page.end).scrollIntoView());
 return true;
}

/** Start a new page at an existing whole top-level block, without splitting
 * its text or flattening sections, tables or media. A contiguous selection
 * of top-level text blocks can start a page as a group. Nested and cross-page
 * selections are rejected; use blank-page insertion at the first boundary. */
export function splitPageBeforeBlock(editor:Editor):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing)return false;
 const {state,view}=editor,{doc,schema,selection}=state;
 const {$from,$to}=selection;
 let pos:number;
 if(selection instanceof NodeSelection&&$from.depth===0)pos=selection.from;
 else if(selection instanceof TextSelection&&$from.depth===1&&$to.depth===1&&
         $from.parent.isTextblock&&$to.parent.isTextblock)pos=$from.before(1);
 else return false;
 const node=doc.nodeAt(pos),divider=schema.nodes.wavePageBreak;
 if(!node||!divider||node.type.name==="wavePageBreak")return false;
 const page=topLevelPageRanges(doc).find(p=>pos>=p.bodyStart&&pos<p.end);
 if(!page||pos===page.bodyStart||selection.to>page.end)return false;
 const at=doc.resolve(pos),marker=divider.create();
 if(at.parent!==doc||!doc.canReplaceWith(at.index(),at.index(),divider))return false;
 const tr=closeHistory(state.tr).insert(pos,marker),offset=marker.nodeSize;
 if(selection instanceof NodeSelection)tr.setSelection(NodeSelection.create(tr.doc,selection.from+offset));
 else tr.setSelection(TextSelection.create(tr.doc,selection.anchor+offset,selection.head+offset));
 if(!tr.doc.type.validContent(tr.doc.content))return false;
 view.dispatch(tr.scrollIntoView());
 return true;
}

/** Explicit inclusive range of logical pages. Indices are zero-based;
 * the picker captures a document snapshot before calling these commands.
 * The first page has no divider and cannot be moved as a named page. */
export type WavePageRangeAction="merge"|"copy"|"move"|"removeEmpty";
export function validWavePageRange(total:number,first:number,last:number,action:WavePageRangeAction,target?:number):boolean{
 if(!Number.isSafeInteger(total)||total<1||!Number.isSafeInteger(first)||!Number.isSafeInteger(last)||
    first<0||last<first||last>=total)return false;
 if(action==="merge")return first<last;
 if(action==="copy")return true;
 if(action==="removeEmpty")return last>=1;
 if(action!=="move"||first===0||target===undefined||!Number.isSafeInteger(target))return false;
 return target>=1&&target<=total-(last-first+1)&&target!==first;
}

/** Merge an explicitly chosen interval in a single undo event. Only the
 * selected internal top-level dividers are removed, never their content. */
export function mergeWavePageRange(editor:Editor,first:number,last:number):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing)return false;
 const {state,view}=editor,{doc}=state,pages=topLevelPageRanges(doc);
 if(!validWavePageRange(pages.length,first,last,"merge"))return false;
 const tr=closeHistory(state.tr);
 for(let i=last;i>first;i--){
  const pos=pages[i].start,node=doc.nodeAt(pos);
  if(node?.type.name!=="wavePageBreak")return false;
  tr.delete(pos,pos+node.nodeSize);
 }
 if(!tr.doc.type.validContent(tr.doc.content))return false;
 view.dispatch(tr.scrollIntoView());
 return true;
}

/** Duplicate a contiguous interval immediately after its final page.
 * Preserve complete page bodies, nested sections, marks and media refs.
 * Media IDs stay shared within this same note, not across independent notes. */
export function duplicateWavePageRange(editor:Editor,first:number,last:number):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing)return false;
 const {state,view}=editor,{doc,schema}=state,pages=topLevelPageRanges(doc);
 if(!validWavePageRange(pages.length,first,last,"copy"))return false;
 const divider=schema.nodes.wavePageBreak;
 if(!divider)return false;
 let copies=Fragment.empty;
 for(let i=first;i<=last;i++){
  const page=pages[i],original=i===0?undefined:doc.nodeAt(page.start);
  if(i>0&&original?.type.name!=="wavePageBreak")return false;
  const label=pageCopyLabel(String(original?.attrs.label||"Страница "+(i+1))," — копия");
  copies=copies.append(Fragment.from(divider.create({...original?.attrs,label,autoLayout:false})))
    .append(doc.content.cut(page.bodyStart,page.end));
 }
 const at=pages[last].end,$at=doc.resolve(at);
 if($at.parent!==doc||!doc.canReplace($at.index(),$at.index(),copies))return false;
 const tr=closeHistory(state.tr).insert(at,copies);
 if(!tr.doc.type.validContent(tr.doc.content))return false;
 tr.setSelection(NodeSelection.create(tr.doc,at));
 view.dispatch(tr.scrollIntoView());
 return true;
}

/** Move a range of named pages together, using the requested FINAL first
 * page position. Page 1 remains fixed and the original order is preserved. */
export function moveWavePageRange(editor:Editor,first:number,last:number,target:number):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing)return false;
 const {state,view}=editor,{doc,selection}=state,pages=topLevelPageRanges(doc);
 if(!validWavePageRange(pages.length,first,last,"move",target))return false;
 const from=pages[first].start,to=pages[last].end,content=doc.content.cut(from,to);
 if(content.firstChild?.type.name!=="wavePageBreak")return false;
 const tr=closeHistory(state.tr).delete(from,to),remaining=topLevelPageRanges(tr.doc);
 const at=target===remaining.length?tr.doc.content.size:remaining[target]?.start;
 if(at===undefined)return false;
 const $at=tr.doc.resolve(at);
 if($at.parent!==tr.doc||!tr.doc.canReplace($at.index(),$at.index(),content))return false;
 tr.insert(at,content);
 if(!tr.doc.type.validContent(tr.doc.content))return false;
 // Preserve a complete selection inside the moved group, including reverse
 // text selections. Otherwise choose its first divider, never guessed text.
 const delta=at-from;
 if(selection.from>=from&&selection.from<to&&selection.to<=to&&selection instanceof TextSelection)
  tr.setSelection(TextSelection.create(tr.doc,selection.anchor+delta,selection.head+delta));
 else if(selection.from>=from&&selection.from<to&&selection.to<=to&&selection instanceof NodeSelection)
  tr.setSelection(NodeSelection.create(tr.doc,selection.from+delta));
 else tr.setSelection(NodeSelection.create(tr.doc,at));
 view.dispatch(tr.scrollIntoView());
 return true;
}

/** Remove only blank pages inside the chosen interval. The initial page,
 * styled whitespace, nested structures and non-empty pages are protected.
 * A single Undo restores the exact original range, including its labels. */
export function removeEmptyWavePageRange(editor:Editor,first:number,last:number):number{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing)return 0;
 const {state,view}=editor,{doc}=state,pages=topLevelPageRanges(doc);
 if(!validWavePageRange(pages.length,first,last,"removeEmpty"))return 0;
 const removals=pages.slice(Math.max(1,first),last+1).filter(p=>isEmptyPageBody(doc.content.cut(p.bodyStart,p.end)));
 if(!removals.length)return 0;
 const tr=closeHistory(state.tr);
 for(let i=removals.length-1;i>=0;i--)tr.delete(removals[i].start,removals[i].end);
 if(!tr.doc.type.validContent(tr.doc.content))return 0;
 view.dispatch(tr.scrollIntoView());
 return removals.length;
}

/** Remember navigation only after the note has been durably saved. */
export function rememberNotePage(id:string,updatedAt:number,page:number,pageCount:number,caret?:number):void{
 notePageMemory.remember(id,updatedAt,page,pageCount,caret);
}
export function recalledNotePage(id:string,updatedAt:number,pageCount:number):number{
 return notePageMemory.recall(id,updatedAt,pageCount)?.page??0;
}
/** Restoring a page is navigation, not editing or a keyboard request. */
export function restoreRememberedNotePage(editor:Editor,id:string,updatedAt:number):boolean{
 if(editor.isDestroyed||editor.view.composing)return false;
 const {state,view}=editor,{doc}=state,pages=topLevelPageRanges(doc);
 const remembered=notePageMemory.recall(id,updatedAt,pages.length),index=remembered?.page??0;
 if(remembered&&remembered.updatedAt===updatedAt&&remembered.pageCount===pages.length&&remembered.caret!==undefined){
  const pos=remembered.caret,page=pages[index];
  if(page&&pos>=page.bodyStart&&pos<page.end&&pos<=doc.content.size){
   const resolved=doc.resolve(pos);
   // Never reactivate a range, a concealed answer or a folded-away caret.
   // Tape is non-inclusive: marks() at the first character can be empty.
   // The next text fragment still belongs to the concealed answer.
   let visible=resolved.parent.isTextblock&&safeWaveMarkBoundary(resolved)&&!resolved.marks().some(mark=>mark.type.name==="waveTape")&&
    !resolved.nodeAfter?.marks.some(mark=>mark.type.name==="waveTape");
   for(let depth=1;visible&&depth<=resolved.depth;depth++){
    const ancestor=resolved.node(depth);
    if(ancestor.type.name==="waveFold"&&ancestor.attrs.collapsed===true)visible=false;
   }
   if(visible){
    view.dispatch(state.tr.setSelection(TextSelection.create(doc,pos)).setMeta("addToHistory",false).scrollIntoView());
    return true;
   }
  }
 }
 return !!remembered&&navigateWavePage(editor,index,"start",false);
}

/** Split the active logical page at existing top-level block boundaries.
 * Never split a list, section, image, table or paragraph internally. Existing
 * page markers and neighbouring pages are untouched. One undo event. */
export function splitWavePageByBlocks(editor:Editor,limit:number):number{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing||!Number.isSafeInteger(limit)||limit<2||limit>100)return 0;
 const {state,view}=editor,{doc,selection,schema}=state;
 const pages=topLevelPageRanges(doc),index=singleSelectedPageIndex(pages,selection),divider=schema.nodes.wavePageBreak;
 if(index===undefined||!divider)return 0;
 const page=pages[index],positions:number[]=[];
 let count=0;
 doc.forEach((node,pos)=>{
  if(pos<page.bodyStart||pos>=page.end||node.type.name==="wavePageBreak")return;
  if(count>0&&count%limit===0)positions.push(pos);
  count++;
 });
 if(!positions.length||positions.length>100)return 0;
 const tr=closeHistory(state.tr);
 for(let i=positions.length-1;i>=0;i--){
  const pos=positions[i],resolved=tr.doc.resolve(pos);
  if(resolved.parent!==tr.doc||!tr.doc.canReplaceWith(resolved.index(),resolved.index(),divider))return 0;
  tr.insert(pos,divider.create());
 }
 if(!tr.doc.type.validContent(tr.doc.content))return 0;
 view.dispatch(tr.scrollIntoView());
 return positions.length;
}

/** Measured top-level block spans, in CSS pixels. Page breaks are placed
 * between blocks, never inside text, a list, a table or an attachment. */
export type MeasuredWaveBlock={pos:number;top:number;bottom:number};
export function planMeasuredWavePages(blocks:readonly MeasuredWaveBlock[],height:number):{positions:number[];oversized:number}|null{
 if(!Number.isFinite(height)||height<100||height>20000||blocks.length>10000)return null;
 const positions:number[]=[];
 let start=0,end=0,previousPos=-1,previousTop=-Infinity,oversized=0;
 for(let i=0;i<blocks.length;i++){
  const {pos,top,bottom}=blocks[i];
  if(!Number.isSafeInteger(pos)||pos<=previousPos||!Number.isFinite(top)||!Number.isFinite(bottom)||top<previousTop||bottom<top)return null;
  if(bottom-top>height)oversized++;
  if(i===0){start=top;end=bottom;}
  else if(Math.max(end,bottom)-start>height){
   positions.push(pos);start=top;end=bottom;
   if(positions.length>100)return null;
  }else end=Math.max(end,bottom);
  previousPos=pos;previousTop=top;
 }
 return {positions,oversized};
}
/** Plan repeated safe word-boundary cuts. Oversized indivisible runs may
 * occupy a taller page without preventing other portions from continuing.
 * No selection-dependent rewriting or splitting protected inline runs. */
function planLongParagraphCuts(editor:Editor,block:MeasuredWaveBlock,height:number,budget:number,initialDepth=1):{edits:MeasuredPageEdit[];oversized:number}|null{
 let node=editor.state.doc.nodeAt(block.pos),pos=block.pos,depth=initialDepth;
 // Only single-child quote/callout chains can be continued without
 // duplicating semantic items or independently positioned siblings.
 while(node&&["blockquote","waveCallout"].includes(node.type.name)&&node.childCount===1&&depth<8){
  node=node.firstChild;pos++;depth++;
 }
 if(!node||node.type.name!=="paragraph"||budget<1)return null;
 let measuredTop=block.top,measuredBottom=block.bottom;
 if(depth>initialDepth){
  const element=editor.view.nodeDOM(pos);
  if(!element||element.nodeType!==1)return null;
  const rect=(element as Element).getBoundingClientRect();
  if(![rect.top,rect.bottom,rect.width,rect.height].every(Number.isFinite)||rect.width<=0||rect.height<=0||
     rect.top<block.top||rect.bottom>block.bottom||rect.bottom<=rect.top)return null;
  measuredTop=rect.top;measuredBottom=rect.bottom;
 }
 // Reserve the wrapper's vertical overhead on each continued page.
 const available=height-(measuredTop-block.top)-(block.bottom-measuredBottom);
 if(!Number.isFinite(available)||available<100)return null;
 const text=node.textBetween(0,node.content.size,"","\n");
 if(!text||text.length!==node.content.size||text.length>100000)return null;
 const allowed=measuredParagraphBoundaryFilter(node);
 if(!allowed)return null;
 const at=(offset:number)=>editor.view.coordsAtPos(pos+1+offset,1);
 const result:MeasuredPageEdit[]=[];
 const offsets=measuredParagraphBoundaries(text,allowed);
 let offset=0,top=measuredTop,oversized=0,begin=0;
 try{
  while(measuredBottom-top>available){
   if(result.length>=budget)return null;
   const first=at(offset),line=Math.max(12,first.bottom-first.top);
   if(!Number.isFinite(line))return null;
   while(begin<offsets.length&&offsets[begin]<=offset)begin++;
   // The last safe fitting boundary is normally a word on the last line.
   let lo=begin,hi=offsets.length-1,best=-1;
   const limit=top+available-line;
   while(lo<=hi){
    const mid=(lo+hi)>>1,y=at(offsets[mid]).top;
    if(!Number.isFinite(y)||y<top)return null;
    if(y<=limit){best=mid;lo=mid+1;}else hi=mid-1;
   }
   let chosen=best,nextTop=chosen>=begin?at(offsets[chosen]).top:top;
   if(chosen<begin||nextTop<=top){
    // A protected run/long word cannot fit. Find the first safe boundary
    // strictly beyond this sheet, not an arbitrary character inside it.
    lo=begin;hi=offsets.length-1;chosen=-1;
    while(lo<=hi){
     const mid=(lo+hi)>>1,y=at(offsets[mid]).top;
     if(!Number.isFinite(y)||y<top)return null;
     if(y>top+available){chosen=mid;hi=mid-1;}else lo=mid+1;
    }
    if(chosen<0){oversized++;break;}
    nextTop=at(offsets[chosen]).top;
    oversized++;
   }
   const next=offsets[chosen];
   if(!Number.isFinite(nextTop)||nextTop<=top||next<=offset||next>=text.length)return null;
   result.push({pos:pos+1+next,depth});offset=next;top=nextTop;begin=chosen+1;
  }
  return result.length?{edits:result,oversized}:null;
 }catch{return null;}
}
type MeasuredPageEdit={pos:number;depth:number};
/** Explicit reflow may split a measured container at complete child
 * boundaries, including lists inside a single-child quote/callout chain.
 * No listItem, fold, task or atom is duplicated. An oversized indivisible
 * child stays whole on a separate page while the other children can move. */
function planLongContainerCuts(editor:Editor,block:MeasuredWaveBlock,height:number,budget:number,initialDepth=1):{edits:MeasuredPageEdit[];oversized:number}|null{
 const wrappers=["blockquote","waveCallout"],kinds=[...wrappers,"bulletList","orderedList"];
 let node=editor.state.doc.nodeAt(block.pos),pos=block.pos,depth=initialDepth;
 if(!node||!kinds.includes(node.type.name)||budget<1||depth>8)return null;
 while(node.childCount===1&&wrappers.includes(node.type.name)&&depth<8){
  const child:PMNode|null=node.firstChild;
  if(!child||!kinds.includes(child.type.name))break;
  node=child;pos++;depth++;
 }
 if(node.childCount<2||node.childCount>1000)return null;
 const measured:MeasuredWaveBlock[]=[];
 let invalid=false;
 node.forEach((child,offset)=>{
  if(child.type.name==="wavePageBreak"||(["bulletList","orderedList"].includes(node!.type.name)&&child.type.name!=="listItem")){invalid=true;return;}
  const childPos=pos+1+offset,element=editor.view.nodeDOM(childPos);
  if(!element||element.nodeType!==1){invalid=true;return;}
  const rect=(element as Element).getBoundingClientRect();
  if(!Number.isFinite(rect.width)||!Number.isFinite(rect.height)||rect.width<=0||rect.height<=0||
     rect.top<block.top||rect.bottom>block.bottom){invalid=true;return;}
  measured.push({pos:childPos,top:rect.top,bottom:rect.bottom});
 });
 if(invalid||measured.length!==node.childCount)return null;
 // Reserve the observed wrapper overhead on each continuation, rather
 // than claiming the full page is available to list items alone.
 const overhead=Math.max(0,measured[0].top-block.top)+Math.max(0,block.bottom-measured[measured.length-1].bottom);
 const available=height-overhead;
 const plan=planMeasuredWavePages(measured,available);
 if(!plan||!plan.positions.length||plan.positions.length>budget)return null;
 if(node.type.name==="orderedList"&&(!Number.isSafeInteger(node.attrs.start)||!Number.isSafeInteger(node.attrs.start+node.childCount)))return null;
 const edits=plan.positions.map(pos=>({pos,depth}));
 let oversized=plan.oversized;
 // Between-child cuts already isolate a too-tall child. If that child
 // is ordinary text (possibly inside further safe quote/callout shells),
 // continue it on additional pages rather than treating it as atomic.
 // A listItem retains its semantic identity, even when it is very tall.
 if(wrappers.includes(node.type.name)&&depth<8){
  for(const child of measured){
   if(child.bottom-child.top<=available)continue;
   const inner=planLongParagraphCuts(editor,child,available,budget-edits.length,depth+1);
   if(inner){edits.push(...inner.edits);oversized+=inner.oversized-1;continue;}
   const nested=planLongContainerCuts(editor,child,available,budget-edits.length,depth+1);
   if(nested){edits.push(...nested.edits);oversized+=nested.oversized-1;}
  }
 }
 return {edits,oversized};
}
/** A4-proportion reflow using rendered block and text bounds.
 * Oversized paragraphs and safe containers can span multiple pages.
 * Protected blocks stay whole. Live reflow is limited to the active page. */
export function splitWavePageByMeasuredHeight(editor:Editor,scope:"page"|"document"="page",automatic=false):{added:number;oversized:number}|null{
 if(!editor.isEditable||editor.isDestroyed)return null;
 const {state,view}=editor,{doc,selection,schema}=state;
 const pages=topLevelPageRanges(doc),index=singleSelectedPageIndex(pages,selection),divider=schema.nodes.wavePageBreak;
 if((scope==="page"&&index===undefined)||!divider||view.composing||(scope!=="page"&&scope!=="document")||
    (automatic&&(scope!=="page"||!selection.empty)))return null;
 const width=view.dom.clientWidth;
 if(!Number.isFinite(width)||width<100||width>10000)return null;
 const chosen=scope==="document"?pages:[pages[index!]];
 const blocksByPage=chosen.map(()=>[] as MeasuredWaveBlock[]);
 let invalid=false,cursor=0,count=0;
 doc.forEach((node,pos)=>{
  while(cursor+1<chosen.length&&pos>=chosen[cursor].end)cursor++;
  const range=chosen[cursor];
  if(!range||pos<range.bodyStart||pos>=range.end||node.type.name==="wavePageBreak")return;
  if(++count>10000){invalid=true;return;}
  const element=view.nodeDOM(pos);
  if(!element||element.nodeType!==1){invalid=true;return;}
  const rect=(element as Element).getBoundingClientRect();
  if(![rect.width,rect.height,rect.top,rect.bottom].every(Number.isFinite)||rect.width<=0||rect.height<=0||rect.bottom<=rect.top){invalid=true;return;}
  blocksByPage[cursor].push({pos,top:rect.top,bottom:rect.bottom});
 });
 if(invalid||view.state.doc!==doc)return null;
 const plan={positions:[] as number[],oversized:0},height=width*297/210;
 for(const blocks of blocksByPage){
  const next=planMeasuredWavePages(blocks,height);
  if(!next||plan.positions.length+next.positions.length>100)return null;
  plan.positions.push(...next.positions);plan.oversized+=next.oversized;
 }
 const edits:MeasuredPageEdit[]=plan.positions.map(pos=>({pos,depth:0}));
 // Use the same bounded inner planner for live overflow. Tall blocks
 // elsewhere on the active page must not depend on caret placement.
 for(const blocks of blocksByPage)for(const block of blocks){
  if(block.bottom-block.top<=height)continue;
  const cuts=planLongParagraphCuts(editor,block,height,100-edits.length);
  if(cuts){
   edits.push(...cuts.edits);
   plan.oversized+=cuts.oversized-1;
  }else{
   const inside=planLongContainerCuts(editor,block,height,100-edits.length);
   if(!inside)continue;
   edits.push(...inside.edits);
   plan.oversized+=inside.oversized-1;
  }
 }
 if(view.state.doc!==doc||editor.state.doc!==doc)return null;
 if(!edits.length)return {added:0,oversized:plan.oversized};
 const tr=closeHistory(state.tr);
 // Work from the end so all measured positions remain valid. The paragraph
 // split maps existing selections and preserves inline marks and attributes.
 edits.sort((a,b)=>b.pos-a.pos);
 for(const {pos,depth} of edits){
  let edge=pos;
  if(depth){
   const at=tr.doc.resolve(pos);
   if(at.depth!==depth)return null;
   const parent=at.parent,kind=parent.type.name;
   if(!["paragraph","orderedList","bulletList","blockquote","waveCallout"].includes(kind))return null;
   for(let d=1;d<depth;d++)if(!["blockquote","waveCallout"].includes(at.node(d).type.name))return null;
   if(kind!=="paragraph"&&(at.parentOffset<=0||at.parentOffset>=parent.content.size||at.textOffset!==0))return null;
   const typesAfter=Array.from({length:depth},()=>null as {type:typeof parent.type;attrs:typeof parent.attrs}|null);
   if(kind==="orderedList"){
    const start=parent.attrs.start+at.index();
    if(!Number.isSafeInteger(start))return null;
    typesAfter[depth-1]={type:parent.type,attrs:{...parent.attrs,start}};
   }
   if(!canSplit(tr.doc,pos,depth,typesAfter))return null;
   const start=at.before(1);
   tr.split(pos,depth,typesAfter);
   const left=tr.doc.nodeAt(start);
   if(!left)return null;
   edge=start+left.nodeSize;
  }
  const resolved=tr.doc.resolve(edge);
  if(resolved.parent!==tr.doc||!tr.doc.canReplaceWith(resolved.index(),resolved.index(),divider))return null;
  tr.insert(edge,divider.create(automatic?{autoLayout:true}:undefined));
 }
 if(!tr.doc.type.validContent(tr.doc.content))return null;
 if(state.storedMarks&&tr.selection.empty)tr.setStoredMarks(state.storedMarks);
 view.dispatch(tr.scrollIntoView());
 return {added:edits.length,oversized:plan.oversized};
}

/** Only actual text insertions trigger optional live page splitting.
 * Never trigger on historyUndo, deletion, paste, format commands or IME
 * intermediate composition. Manual reflow remains available. */
export function isLivePageInput(inputType:string,isComposing:boolean):boolean{
 return !isComposing&&["insertText","insertParagraph","insertLineBreak","insertFromComposition"].includes(inputType);
}

/** Retain the identity of each continuous protected inline run. A paragraph
 * with some Tape/code may still continue at an ordinary boundary OUTSIDE it.
 * Unknown inline atoms remain indivisible; never interpret their text as
 * document offsets. Adjacent protected fragments are conservatively joined. */
export function measuredParagraphBoundaryFilter(para:PMNode,explicit=false):((offset:number)=>boolean)|null{
 const spans:{from:number;to:number}[]=[];
 let unsupported=false;
 para.forEach((child,offset)=>{
  const unknown=!child.isText&&child.type.name!=="hardBreak";
  if(unknown&&!explicit){unsupported=true;return;}
  if(!unknown&&!child.marks.some(mark=>mark.type.name==="waveTape"||mark.type.name==="code"||mark.type.spec.code))return;
  const to=offset+child.nodeSize,last=spans[spans.length-1];
  if(last&&last.to===offset)last.to=to;
  else spans.push({from:offset,to});
 });
 if(unsupported)return null;
 return offset=>{
  if(!Number.isSafeInteger(offset)||offset<=0||offset>=para.content.size)return false;
  let lo=0,hi=spans.length-1;
  while(lo<=hi){
   const mid=(lo+hi)>>1,span=spans[mid];
   if(offset<=span.from)hi=mid-1;
   else if(offset>=span.to)lo=mid+1;
   else return false;
  }
  return true;
 };
}

/** Collect safe boundaries once for multi-page planning; do not rescan
 * the remaining text after every cut. */
function measuredParagraphBoundaries(text:string,allowed:(offset:number)=>boolean):number[]{
 if(!text||text.length>100000)return [];
 const firstText=text.search(/\S/u),lastText=text.trimEnd().length;
 if(firstText<0)return [];
 const boundaries=new Set<number>();
 for(const match of text.matchAll(/\s+/gu)){
  const offset=(match.index??0)+match[0].length;
  // Leading/trailing whitespace alone must not become a new page.
  // NBSP, figure space and narrow NBSP must retain their no-break meaning.
  // Do not detach a combining mark or joiner from the preceding character.
  if(offset>firstText&&offset<lastText&&!/[\u00A0\u2007\u202F]$/u.test(match[0])&&
     !/^[\p{M}\u200D\uFE0E\uFE0F]/u.test(text.slice(offset)))boundaries.add(offset);
 }
 // U+200B is an explicit Unicode line-break opportunity. Accept it
 // between letters only, preserving the actual invisible character and
 // still applying the same protected-span filter as ordinary spaces.
 for(const match of text.matchAll(/\p{L}\u200B(?=\p{L})/gu)){
  const offset=(match.index??0)+match[0].length;
  if(offset>firstText&&offset<lastText)boundaries.add(offset);
 }
 // East Asian scripts may wrap without spaces. Only allow adjacent CJK
 // letters or precomposed Hangul syllables, not decomposed Jamo, marks,
 // variation selectors, emoji or half of a UTF-16 surrogate pair.
 const cjk=/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\uAC00-\uD7A3]$/u;
 const letter=/^\p{L}$/u;
 let previous="",position=0;
 for(const character of text){
  if(position>firstText&&position<lastText&&cjk.test(previous)&&cjk.test(character)&&letter.test(previous)&&letter.test(character))boundaries.add(position);
  position+=character.length;previous=character;
 }
 return [...boundaries].filter(allowed).sort((a,b)=>a-b);
}
/** Find a safe word boundary on the last fitting line. */
export function measuredParagraphOffset(text:string,limitY:number,topAt:(offset:number)=>number,allowed:(offset:number)=>boolean=()=>true):number|null{
 if(!Number.isFinite(limitY))return null;
 const offsets=measuredParagraphBoundaries(text,allowed);
 let low=0,high=offsets.length-1,best:number|null=null;
 while(low<=high){
  const mid=(low+high)>>1,y=topAt(offsets[mid]);
  if(!Number.isFinite(y))return null;
  if(y<=limitY){best=offsets[mid];low=mid+1;}else high=mid-1;
 }
 return best;
}
/** A nested ordinary paragraph may continue inside quote/callout wrappers.
 * Refuse folds, list items and other semantic containers: duplicating their
 * wrappers could change a task state, heading or ordered-list meaning. */
function splitNestedWaveParagraph(editor:Editor,position:number,automatic:boolean,explicit=false):boolean{
 const {state,view}=editor,{doc,selection,schema}=state;
 const at=doc.resolve(position),depth=at.depth,divider=schema.nodes.wavePageBreak;
 if(!divider||depth<2||depth>8||!at.sameParent(selection.$from)||at.parent.type.name!=="paragraph"||
    at.parentOffset<=0||at.parentOffset>=at.parent.content.size)return false;
 for(let d=1;d<depth;d++)if(!["blockquote","waveCallout"].includes(at.node(d).type.name))return false;
 if(!measuredParagraphBoundaryFilter(at.parent,explicit)?.(at.parentOffset)||!canSplit(doc,position,depth))return false;
 const start=at.before(1),tr=closeHistory(state.tr).split(position,depth);
 const left=tr.doc.nodeAt(start);
 if(!left)return false;
 const edge=start+left.nodeSize,resolved=tr.doc.resolve(edge);
 if(resolved.parent!==tr.doc||!tr.doc.canReplaceWith(resolved.index(),resolved.index(),divider))return false;
 tr.insert(edge,divider.create(automatic?{autoLayout:true}:undefined));
 if(automatic){
  const cursor=tr.mapping.map(selection.from,1);
  if(!tr.doc.resolve(cursor).parent.inlineContent)return false;
  tr.setSelection(TextSelection.create(tr.doc,cursor));
  if(state.storedMarks)tr.setStoredMarks(state.storedMarks);
 }else{
  const next=Selection.findFrom(tr.doc.resolve(edge+tr.doc.nodeAt(edge)!.nodeSize),1,true);
  if(!next||!next.$from.parent.inlineContent)return false;
  tr.setSelection(next);
  if(state.storedMarks)tr.setStoredMarks(state.storedMarks);
 }
 if(!tr.doc.type.validContent(tr.doc.content))return false;
 view.dispatch(tr.scrollIntoView());return true;
}

export function splitOversizedWaveParagraph(editor:Editor,automatic=false):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing)return false;
 const {state,view}=editor,{selection,doc}=state;
 if(!selection.empty||selection.$from.depth<1||selection.$from.depth>8||selection.$from.parent.type.name!=="paragraph")return false;
 const depth=selection.$from.depth;
 for(let d=1;d<depth;d++)if(!["blockquote","waveCallout"].includes(selection.$from.node(d).type.name))return false;
 const para=selection.$from.parent,from=selection.$from.before(depth);
 // A soft line break occupies one ProseMirror position. Include it in
 // measured text without converting it to a literal newline in the document.
 const text=para.textBetween(0,para.content.size,"","\n");
 if(para.content.size!==text.length)return false;
 const allowed=measuredParagraphBoundaryFilter(para);
 if(!allowed)return false;
 const element=view.nodeDOM(from),width=view.dom.clientWidth;
 if(!element||element.nodeType!==1||!Number.isFinite(width)||width<100||width>10000)return false;
 const rect=(element as Element).getBoundingClientRect(),height=width*297/210;
 if(!Number.isFinite(rect.top)||!Number.isFinite(rect.bottom)||rect.bottom<=rect.top)return false;
 let sheetTop=rect.top;
 if(automatic){
  const ranges=topLevelPageRanges(doc),active=singleSelectedPageIndex(ranges,selection);
  if(active===undefined)return false;
  const firstPos=ranges[active].bodyStart;
  if(firstPos!==from){
   const firstElement=view.nodeDOM(firstPos);
   if(!firstElement||firstElement.nodeType!==1)return false;
   const firstRect=(firstElement as Element).getBoundingClientRect();
   if(!Number.isFinite(firstRect.top)||firstRect.top>rect.top||firstRect.width<=0||firstRect.height<=0)return false;
   sheetTop=firstRect.top;
  }
 }
 if(rect.bottom-sheetTop<=height||rect.top>=sheetTop+height)return false;
 try{
  // Reserve one line at the lower edge, using actual caret bounds rather
  // than guessing character width. Choose a boundary in the same paragraph.
  const first=view.coordsAtPos(from+1),lineHeight=Math.max(12,first.bottom-first.top);
  const offset=measuredParagraphOffset(text,sheetTop+height-lineHeight,n=>view.coordsAtPos(from+1+n,1).top,allowed);
  if(offset===null||editor.state.doc!==doc)return false;
  return depth===1?splitPageAtCaret(editor,from+1+offset,automatic):splitNestedWaveParagraph(editor,from+1+offset,automatic);
 }catch{return false;}
}

/** Split a top-level list or quote only between complete direct children.
 * Preserve nested content and numbering; never cut a task, image or fold.
 * All changes and cursor restoration belong to one undoable transaction. */
function splitOversizedTopLevelWaveContainer(editor:Editor,automatic=false):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing)return false;
 const {state,view}=editor,{doc,selection,schema}=state;
 if(!selection.empty||selection.$from.depth<2)return false;
 const container=selection.$from.node(1),from=selection.$from.before(1),kind=container.type.name;
 if(!["bulletList","orderedList","blockquote","waveCallout"].includes(kind)||container.childCount<2||container.childCount>1000)return false;
 const divider=schema.nodes.wavePageBreak,width=view.dom.clientWidth;
 if(!divider||!Number.isFinite(width)||width<100||width>10000)return false;
 const dom=view.nodeDOM(from);
 if(!dom||dom.nodeType!==1)return false;
 const rect=(dom as Element).getBoundingClientRect(),height=width*297/210;
 if(!Number.isFinite(rect.top)||!Number.isFinite(rect.bottom)||rect.bottom<=rect.top)return false;
 let sheetTop=rect.top;
 if(automatic){
  const pages=topLevelPageRanges(doc),index=singleSelectedPageIndex(pages,selection);
  if(index===undefined)return false;
  const first=pages[index].bodyStart;
  if(first!==from){
   const element=view.nodeDOM(first);
   if(!element||element.nodeType!==1)return false;
   const bounds=(element as Element).getBoundingClientRect();
   if(!Number.isFinite(bounds.top)||bounds.top>rect.top||bounds.width<=0||bounds.height<=0)return false;
   sheetTop=bounds.top;
  }
 }
 const limit=sheetTop+height;
 if(rect.bottom<=limit||rect.top>=limit)return false;
 const measured:{bottom:number;end:number;items:number}[]=[];
 let cut=0,items=0,invalid=false,lastTop=-Infinity,lastBottom=-Infinity;
 container.forEach((child,offset,index)=>{
  if(child.type.name==="wavePageBreak"||((kind==="orderedList"||kind==="bulletList")&&child.type.name!=="listItem")){invalid=true;return;}
  const element=view.nodeDOM(from+1+offset);
  if(!element||element.nodeType!==1){invalid=true;return;}
  const bounds=(element as Element).getBoundingClientRect();
  if(!Number.isFinite(bounds.top)||!Number.isFinite(bounds.bottom)||bounds.top<lastTop||bounds.bottom<bounds.top||bounds.width<=0||bounds.height<=0){invalid=true;return;}
  lastTop=bounds.top;lastBottom=Math.max(lastBottom,bounds.bottom);
  measured.push({bottom:lastBottom,end:offset+child.nodeSize,items:index+1});
 });
 if(invalid||measured.length!==container.childCount)return false;
 // The split duplicates the container's trailing padding/border. Reserve
 // the measured overhead, not just the last visible child rectangle.
 const trailing=Math.max(0,rect.bottom-lastBottom);
 for(const child of measured){
  if(child.bottom+trailing>limit)break;
  cut=child.end;items=child.items;
 }
 if(!cut||items>=container.childCount||editor.state.doc!==doc)return false;
 const leftContent=container.content.cut(0,cut),rightContent=container.content.cut(cut);
 if(!container.type.validContent(leftContent)||!container.type.validContent(rightContent))return false;
 let rightAttrs=container.attrs;
 if(kind==="orderedList"){
  const start=container.attrs.start;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(start+items))return false;
  rightAttrs={...container.attrs,start:start+items};
 }
 const left=container.copy(leftContent),right=container.type.create(rightAttrs,rightContent,container.marks);
 const boundary=divider.create(automatic?{autoLayout:true}:undefined);
 const content=Fragment.fromArray([left,boundary,right]),index=selection.$from.index(0);
 if(!doc.canReplace(index,index+1,content))return false;
 const originalOffset=selection.from-from-1;
 const tr=closeHistory(state.tr).replaceWith(from,from+container.nodeSize,content);
 const rightStart=from+left.nodeSize+boundary.nodeSize;
 if(automatic){
  const cursor=originalOffset<cut?from+1+originalOffset:rightStart+1+originalOffset-cut;
  const resolved=tr.doc.resolve(cursor);
  if(!resolved.parent.inlineContent)return false;
  tr.setSelection(TextSelection.create(tr.doc,cursor));
  if(state.storedMarks)tr.setStoredMarks(state.storedMarks);
 }else{
  const next=Selection.findFrom(tr.doc.resolve(rightStart+1),1);
  if(!next||next.from>=rightStart+right.nodeSize)return false;
  tr.setSelection(next);
 }
 view.dispatch(tr.scrollIntoView());return true;
}

/** Nested lists and quote/callout containers can split between complete
 * children, with only quote/callout ancestors duplicated. Never split a
 * listItem, task, Fold or other semantic wrapper. */
function splitNestedMeasuredContainer(editor:Editor,automatic:boolean,refill?:{right:PageRange;boundary:PMNode;sheetTop:number;height:number}):boolean{
 const {state,view}=editor,{doc,selection,schema}=state;
 if(!editor.isEditable||editor.isDestroyed||view.composing||!selection.empty||!schema.nodes.wavePageBreak)return false;
 const wrappers=["blockquote","waveCallout"],kinds=[...wrappers,"bulletList","orderedList"];
 const rootFrom=refill?refill.right.bodyStart:selection.$from.depth?selection.$from.before(1):-1;
 if(rootFrom<0)return false;
 const root=doc.nodeAt(rootFrom),width=view.dom.clientWidth;
 if(!root||!wrappers.includes(root.type.name)||!Number.isFinite(width)||width<100||width>10000)return false;
 const rootEl=view.nodeDOM(rootFrom);
 if(!rootEl||rootEl.nodeType!==1)return false;
 const bounds=(rootEl as Element).getBoundingClientRect();
 const height=refill?.height??width*297/210;
 let sheetTop=refill?.sheetTop??bounds.top;
 if(!refill&&automatic){
  const pages=topLevelPageRanges(doc),index=singleSelectedPageIndex(pages,selection);
  if(index===undefined)return false;
  const first=view.nodeDOM(pages[index].bodyStart);
  if(!first||first.nodeType!==1)return false;
  const rect=(first as Element).getBoundingClientRect();
  if(rect.width<=0||rect.height<=0)return false;
  sheetTop=rect.top;
 }
 const limit=sheetTop+height;
 if(!Number.isFinite(limit)||!Number.isFinite(bounds.top)||!Number.isFinite(bounds.bottom)||bounds.bottom<=limit||bounds.top>=limit||bounds.top<sheetTop)return false;
 const candidates:{node:PMNode;pos:number;depth:number}[]=[];
 if(refill){
  let node=root,pos=rootFrom,depth=1;
  while(wrappers.includes(node.type.name)&&node.firstChild&&depth<8){
   node=node.firstChild;pos++;depth++;
   if(!kinds.includes(node.type.name))break;
   candidates.push({node,pos,depth});
  }
 }else{
  const at=selection.$from;
  for(let depth=2;depth<=Math.min(at.depth,8);depth++){
   if(!wrappers.includes(at.node(depth-1).type.name))break;
   const node=at.node(depth);
   if(!kinds.includes(node.type.name))break;
   candidates.push({node,pos:at.before(depth),depth});
  }
 }
 for(const {node,pos,depth} of candidates){
  if(node.childCount<2||node.childCount>1000)continue;
  const measured:{bottom:number;end:number;items:number}[]=[];
  let cut=0,items=0,invalid=false,lastTop=-Infinity,lastBottom=-Infinity;
  node.forEach((child,offset,index)=>{
   if(child.type.name==="wavePageBreak"||(["orderedList","bulletList"].includes(node.type.name)&&child.type.name!=="listItem")){invalid=true;return;}
   const el=view.nodeDOM(pos+1+offset);
   if(!el||el.nodeType!==1){invalid=true;return;}
   const rect=(el as Element).getBoundingClientRect();
   if(!Number.isFinite(rect.top)||!Number.isFinite(rect.bottom)||rect.top<lastTop||rect.top<sheetTop||rect.bottom<rect.top||rect.width<=0||rect.height<=0){invalid=true;return;}
   lastTop=rect.top;lastBottom=Math.max(lastBottom,rect.bottom);
   measured.push({bottom:lastBottom,end:offset+child.nodeSize,items:index+1});
  });
  if(invalid||measured.length!==node.childCount)continue;
  // A split copies each wrapper. Measure its own trailing space relative
  // to its last child, not the height of following siblings which move
  // to the next page. Reject unmeasurable ancestors atomically.
  let trailing=0;
  const atNode=doc.resolve(pos);
  const shells=[{node,pos},...Array.from({length:atNode.depth},(_,i)=>({node:atNode.node(i+1),pos:atNode.before(i+1)}))];
  for(const shell of shells){
   const last=shell.node.lastChild;
   if(!last){invalid=true;break;}
   const outerEl=view.nodeDOM(shell.pos),lastEl=view.nodeDOM(shell.pos+1+shell.node.content.size-last.nodeSize);
   if(!outerEl||outerEl.nodeType!==1||!lastEl||lastEl.nodeType!==1){invalid=true;break;}
   const outer=(outerEl as Element).getBoundingClientRect(),inner=(lastEl as Element).getBoundingClientRect();
   if(![outer.top,outer.bottom,inner.top,inner.bottom].every(Number.isFinite)||
      outer.bottom<=outer.top||inner.bottom<=inner.top){invalid=true;break;}
   trailing+=Math.max(0,outer.bottom-inner.bottom);
  }
  if(invalid)continue;
  for(const child of measured){
   if(child.bottom+trailing>limit)break;
   cut=child.end;items=child.items;
  }
  if(!cut||items>=node.childCount||view.state.doc!==doc||editor.state.doc!==doc)continue;
  const position=pos+1+cut;
  const typesAfter=Array.from({length:depth},()=>null as {type:typeof node.type;attrs:typeof node.attrs}|null);
  if(node.type.name==="orderedList"){
   const start=node.attrs.start;
   if(!Number.isSafeInteger(start)||!Number.isSafeInteger(start+items))continue;
   typesAfter[depth-1]={type:node.type,attrs:{...node.attrs,start:start+items}};
  }
  try{
   if(!canSplit(doc,position,depth,typesAfter))continue;
   const tr=closeHistory(state.tr).split(position,depth,typesAfter);
   const left=tr.doc.nodeAt(rootFrom);
   if(!left)continue;
   let edge=rootFrom+left.nodeSize;
   const boundary=refill?.boundary??schema.nodes.wavePageBreak.create(automatic?{autoLayout:true}:undefined);
   if(refill){
    tr.delete(refill.right.start,refill.right.start+boundary.nodeSize);
    edge=tr.mapping.maps[tr.mapping.maps.length-1].map(edge,-1);
   }
   const at=tr.doc.resolve(edge);
   if(at.parent!==tr.doc||!tr.doc.canReplaceWith(at.index(),at.index(),boundary.type))continue;
   tr.insert(edge,boundary);
   if(automatic||refill){
    const cursor=tr.mapping.map(selection.from,1);
    if(!tr.doc.resolve(cursor).parent.inlineContent)continue;
    tr.setSelection(TextSelection.create(tr.doc,cursor));
    if(state.storedMarks)tr.setStoredMarks(state.storedMarks);
   }else{
    const next=Selection.findFrom(tr.doc.resolve(edge+boundary.nodeSize),1,true);
    if(!next||!next.$from.parent.inlineContent)continue;
    tr.setSelection(next);
   }
   if(!tr.doc.type.validContent(tr.doc.content))continue;
   view.dispatch(tr.scrollIntoView());return true;
  }catch{continue;}
 }
 return false;
}
export function splitOversizedWaveContainer(editor:Editor,automatic=false):boolean{
 return splitOversizedTopLevelWaveContainer(editor,automatic)||splitNestedMeasuredContainer(editor,automatic);
}

/** Refill an automatic page with whole children of the next list/quote.
 * Keep separate containers, preserve numbering and the existing boundary. */
function refillAutoPageContainer(editor:Editor,right:PageRange,boundary:PMNode,sheetTop:number,height:number):boolean{
 const {state,view}=editor,{doc,selection}=state;
 const from=right.bodyStart,container=doc.nodeAt(from),kind=container?.type.name;
 if(!container||!kind||!["orderedList","bulletList","blockquote","waveCallout"].includes(kind)||container.childCount<2||container.childCount>1000)return false;
 if(!Number.isFinite(sheetTop)||!Number.isFinite(height)||height<=0)return false;
 const wrapper=view.nodeDOM(from);
 if(!wrapper||wrapper.nodeType!==1)return false;
 const outer=(wrapper as Element).getBoundingClientRect();
 if(!Number.isFinite(outer.bottom)||!Number.isFinite(outer.top)||outer.bottom<=outer.top)return false;
 const measured:{bottom:number;end:number;items:number}[]=[];
 let cut=0,items=0,invalid=false,lastTop=-Infinity,bottom=-Infinity;
 container.forEach((child,offset,index)=>{
  if(child.type.name==="wavePageBreak"||((kind==="orderedList"||kind==="bulletList")&&child.type.name!=="listItem")){invalid=true;return;}
  const el=view.nodeDOM(from+1+offset);
  if(!el||el.nodeType!==1){invalid=true;return;}
  const rect=(el as Element).getBoundingClientRect();
  if(!Number.isFinite(rect.top)||!Number.isFinite(rect.bottom)||rect.top<lastTop||rect.bottom<rect.top||rect.width<=0||rect.height<=0){invalid=true;return;}
  lastTop=rect.top;bottom=Math.max(bottom,rect.bottom);
  measured.push({bottom,end:offset+child.nodeSize,items:index+1});
 });
 if(invalid||measured.length!==container.childCount)return false;
 const trailing=Math.max(0,outer.bottom-bottom);
 for(const child of measured){
  if(child.bottom+trailing>sheetTop+height)break;
  cut=child.end;items=child.items;
 }
 if(!cut||items>=container.childCount||view.state.doc!==doc)return false;
 const a=container.content.cut(0,cut),b=container.content.cut(cut);
 if(!container.type.validContent(a)||!container.type.validContent(b))return false;
 let attrs=container.attrs;
 if(kind==="orderedList"){
  if(!Number.isSafeInteger(attrs.start)||!Number.isSafeInteger(attrs.start+items))return false;
  attrs={...attrs,start:attrs.start+items};
 }
 const first=container.copy(a),rest=container.type.create(attrs,b,container.marks);
 const prefix=doc.slice(right.start+boundary.nodeSize,from).content;
 const content=prefix.append(Fragment.fromArray([first,boundary,rest])),index=doc.resolve(right.start).index();
 if(!doc.canReplace(index,index+prefix.childCount+2,content))return false;
 const tr=closeHistory(state.tr).replaceWith(right.start,from+container.nodeSize,content);
 if(selection.from>=from+1&&selection.from<from+container.nodeSize-1){
  const offset=selection.from-from-1;
  const firstStart=right.start+prefix.size;
  const cursor=offset<cut?firstStart+1+offset:firstStart+first.nodeSize+boundary.nodeSize+1+offset-cut;
  if(!tr.doc.resolve(cursor).parent.inlineContent)return false;
  tr.setSelection(TextSelection.create(tr.doc,cursor));
 }else if(selection.from>=right.start+boundary.nodeSize&&selection.from<from){
  const cursor=selection.from-boundary.nodeSize;
  if(!tr.doc.resolve(cursor).parent.inlineContent)return false;
  tr.setSelection(TextSelection.create(tr.doc,cursor));
 }
 if(!tr.doc.type.validContent(tr.doc.content))return false;
 if(state.storedMarks&&tr.selection.empty)tr.setStoredMarks(state.storedMarks);
 view.dispatch(tr.scrollIntoView());return true;
}

/** Refill free space with the first words of the next ordinary paragraph.
 * No protected inline atoms, Tape or code are split. Preserve node attributes,
 * typing marks and the automatic boundary in one undoable transaction. */
function refillAutoPageParagraph(editor:Editor,right:PageRange,boundary:PMNode,sheetTop:number,height:number):boolean{
 const {state,view}=editor,{doc,selection}=state;
 const rootFrom=right.bodyStart;
 let from=rootFrom,para=doc.nodeAt(from),depth=1;
 // Only descend through the first child of safe quote/callout wrappers.
 // Earlier siblings, tasks, folds and list numbering are never duplicated.
 while(para&&["blockquote","waveCallout"].includes(para.type.name)&&depth<8){
  from++;depth++;para=para.firstChild;
 }
 if(para?.type.name!=="paragraph"||!Number.isFinite(sheetTop)||!Number.isFinite(height)||height<=0)return false;
 const text=para.textBetween(0,para.content.size,"","\n");
 if(text.length!==para.content.size)return false;
 const allowed=measuredParagraphBoundaryFilter(para);
 if(!allowed)return false;
 const element=view.nodeDOM(from);
 if(!element||element.nodeType!==1)return false;
 const rect=(element as Element).getBoundingClientRect();
 if(!Number.isFinite(rect.top)||!Number.isFinite(rect.bottom)||rect.top<sheetTop||rect.top>=sheetTop+height||rect.bottom<=sheetTop+height)return false;
 try{
  const first=view.coordsAtPos(from+1),lineHeight=Math.max(12,first.bottom-first.top);
  const offset=measuredParagraphOffset(text,sheetTop+height-lineHeight,n=>view.coordsAtPos(from+1+n,1).top,allowed);
  if(offset===null||view.state.doc!==doc||editor.state.doc!==doc)return false;
  if(depth>1||rootFrom!==right.start+boundary.nodeSize){
   const position=from+1+offset;
   if(!canSplit(doc,position,depth))return false;
   const tr=closeHistory(state.tr).split(position,depth);
   const left=tr.doc.nodeAt(rootFrom);
   if(!left)return false;
   const edge=rootFrom+left.nodeSize;
   tr.delete(right.start,right.start+boundary.nodeSize);
   const target=tr.mapping.maps[tr.mapping.maps.length-1].map(edge,-1);
   const resolved=tr.doc.resolve(target);
   if(resolved.parent!==tr.doc||!tr.doc.canReplaceWith(resolved.index(),resolved.index(),boundary.type))return false;
   tr.insert(target,boundary);
   const cursor=tr.mapping.map(selection.from,1);
   if(!tr.doc.resolve(cursor).parent.inlineContent||!tr.doc.type.validContent(tr.doc.content))return false;
   tr.setSelection(TextSelection.create(tr.doc,cursor));
   if(state.storedMarks)tr.setStoredMarks(state.storedMarks);
   view.dispatch(tr.scrollIntoView());return true;
  }
  const a=para.copy(para.content.cut(0,offset)),b=para.copy(para.content.cut(offset));
  if(!a.type.validContent(a.content)||!b.type.validContent(b.content))return false;
  const fragment=Fragment.fromArray([a,boundary,b]),index=doc.resolve(right.start).index();
  if(!doc.canReplace(index,index+2,fragment))return false;
  const tr=closeHistory(state.tr).replaceWith(right.start,from+para.nodeSize,fragment);
  if(selection.from>=from+1&&selection.from<=from+para.nodeSize-1){
   const original=selection.from-from-1;
   const cursor=original<offset?right.start+1+original:right.start+a.nodeSize+boundary.nodeSize+1+original-offset;
   if(!tr.doc.resolve(cursor).parent.inlineContent)return false;
   tr.setSelection(TextSelection.create(tr.doc,cursor));
  }
  if(state.storedMarks&&tr.selection.empty)tr.setStoredMarks(state.storedMarks);
  view.dispatch(tr.scrollIntoView());return true;
 }catch{return false;}
}

/** Reclaim free space across a generated, unnamed boundary. Remove it when
 * both pages fit, otherwise advance it over the fitting whole-block prefix.
 * The visible divider is included in the conservative measured height. */
export function mergeFittingAutoPage(editor:Editor):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing)return false;
 const {state,view}=editor,{doc,selection}=state;
 if(!selection.empty)return false;
 const pages=topLevelPageRanges(doc),index=singleSelectedPageIndex(pages,selection),width=view.dom.clientWidth;
 if(index===undefined||!Number.isFinite(width)||width<100||width>10000)return false;
 for(const next of [index,index+1]){
  if(next<1||next>=pages.length)continue;
  const left=pages[next-1],right=pages[next],boundary=doc.nodeAt(right.start);
  if(boundary?.type.name!=="wavePageBreak"||boundary.attrs.autoLayout!==true||boundary.attrs.label)continue;
  let min=Infinity,max=-Infinity,invalid=false,count=0,fitEnd=right.bodyStart,overflow=false;
  doc.forEach((node,pos)=>{
   if(pos<left.bodyStart||pos>=right.end||node.type.name==="wavePageBreak")return;
   if(++count>10000){invalid=true;return;}
   const element=view.nodeDOM(pos);
   if(!element||element.nodeType!==1){invalid=true;return;}
   const rect=(element as Element).getBoundingClientRect();
   if(!Number.isFinite(rect.top)||!Number.isFinite(rect.bottom)||rect.bottom<rect.top||rect.width<=0||rect.height<=0){invalid=true;return;}
   min=Math.min(min,rect.top);max=Math.max(max,rect.bottom);
   if(max-min>width*297/210)overflow=true;
   if(!overflow&&pos>=right.bodyStart)fitEnd=pos+node.nodeSize;
  });
  if(invalid||!count||view.state.doc!==doc)continue;
  if(overflow&&fitEnd<right.end){
   // Also use the remaining space after a fitting whole-block prefix.
   // All helpers move the original divider in one history transaction.
   const remaining={...right,bodyStart:fitEnd};
   if(refillAutoPageParagraph(editor,remaining,boundary,min,width*297/210)||refillAutoPageContainer(editor,remaining,boundary,min,width*297/210)||splitNestedMeasuredContainer(editor,true,{right:remaining,boundary,sheetTop:min,height:width*297/210}))return true;
   if(fitEnd<=right.bodyStart)continue;
  }
  if(overflow&&fitEnd>=right.end)continue;
  const tr=closeHistory(state.tr).delete(right.start,right.start+boundary.nodeSize);
  if(overflow){
   const target=tr.mapping.map(fitEnd,-1),at=tr.doc.resolve(target);
   if(at.parent!==tr.doc||!tr.doc.canReplaceWith(at.index(),at.index(),boundary.type))return false;
   tr.insert(target,boundary);
  }
  if(!tr.doc.type.validContent(tr.doc.content))return false;
  if(state.storedMarks&&tr.selection.empty)tr.setStoredMarks(state.storedMarks);
  view.dispatch(tr.scrollIntoView());return true;
 }
 return false;
}
export function isLivePageDeletion(inputType:string,isComposing:boolean):boolean{
 return !isComposing&&["deleteContentBackward","deleteContentForward","deleteWordBackward","deleteWordForward","deleteByCut"].includes(inputType);
}
