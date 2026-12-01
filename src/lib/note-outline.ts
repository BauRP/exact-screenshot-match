import type {Node as PMNode} from "@tiptap/pm/model";
import {topLevelPageRanges} from "./wave-page-actions";
export type OutlineItem={pos:number;depth:number;title:string;type:"heading"|"fold"|"page"};
/** Tape answers are private. An outline heading must only expose its
 * visible text, never the raw ProseMirror textContent of a concealed mark. */
export function visibleHeadingText(node:PMNode):string{
 let text="";
 node.descendants(child=>{
  if(child.isText&&!child.marks.some(mark=>mark.type.name==="waveTape"))
   text+=child.text||"";
 });
 return text.replace(/\s+/g," ").trim();
}
/** Navigation is derived from actual document content, without modifying it. */
/** Determine structural nesting rather than giving every fold the same depth. */
export function sectionDepth(doc:PMNode,pos:number):number{
 const resolved=doc.resolve(Math.max(0,Math.min(pos,doc.content.size)));
 let count=0;
 for(let d=0;d<=resolved.depth;d++)if(resolved.node(d).type.name==="waveFold")count++;
 return count;
}
export function collectNoteOutline(doc:PMNode):OutlineItem[]{
 const items:OutlineItem[]=[];
 let page=1;
 doc.descendants((node,pos,parent)=>{
  if(node.type.name==="wavePageBreak"&&parent===doc){
   page+=1;
   items.push({pos,depth:1,title:(normalizePageLabel(String(node.attrs.label||""))||"Страница "+page),type:"page"});
  }else if(node.type.name==="heading"){
   const title=visibleHeadingText(node);
   if(title)items.push({pos,depth:Math.max(1,Math.min(6,Number(node.attrs.level)||2)),title:title.slice(0,140),type:"heading"});
  }else if(node.type.name==="waveFold"){
   items.push({pos,depth:Math.min(6,2+sectionDepth(doc,pos)),title:String(node.attrs.title||"Раздел").slice(0,140),type:"fold"});
  }
 });
 return items;
}

/** Offline outline filtering: sections, headings and explicit pages only.
 * Uses the already Tape-concealed labels created by collectNoteOutline. */
export type OutlineFilter="all"|OutlineItem["type"];
function normalizeOutlineTerm(value:string):string{
 return value.normalize("NFKC").toLocaleLowerCase().replace(/ё/g,"е")
  .replace(/\s+/g," ").trim();
}
export function filterNoteOutline(items:readonly OutlineItem[],query:string,filter:OutlineFilter="all"):OutlineItem[]{
 const needle=normalizeOutlineTerm(query).slice(0,100);
 const words=needle?needle.split(" "):[];
 return items.filter(item=>{
  if(filter!=="all"&&item.type!==filter)return false;
  const title=normalizeOutlineTerm(item.title);
  // Search can span distant words in a heading ("Проект 2026 Android")
  // and can be entered in either order. Never inspect the hidden Tape text.
  return words.every(word=>title.includes(word));
 });
}

/** Explicit page boundaries are ProseMirror positions, never guessed pixels. */
export function notePagePositions(doc:PMNode):number[]{
 const positions=[0];
 // Page actions operate on top-level pages only. Nested dividers are content
 // of their containing section and must not create phantom navigation pages.
 doc.forEach((node,pos)=>{if(node.type.name==="wavePageBreak")positions.push(pos+node.nodeSize);});
 return positions;
}
export function noteCurrentPage(doc:PMNode,selectionPos:number):number{
 const pages=topLevelPageRanges(doc);
 let page=1;
 for(let i=1;i<pages.length;i++){
  // Use the same actual divider boundary as the editing commands.
  if(selectionPos>=pages[i].start)page=i+1;
 }
 return page;
}

/** Rename the page containing the caret by editing only its boundary node. */
export function normalizePageLabel(label:string):string{
 const clipped=label.trim().slice(0,80);
 return clipped.replace(/[\uD800-\uDBFF]$/u,"");
}
export function renameCurrentPage(doc:PMNode,selectionPos:number,label:string):{pos:number;label:string}|undefined{
 const pages=topLevelPageRanges(doc);
 const current=noteCurrentPage(doc,selectionPos);
 if(current<=1)return undefined; // First page has no break node.
 const pos=pages[current-1].start;
 if(doc.nodeAt(pos)?.type.name!=="wavePageBreak")return undefined;
 return {pos,label:normalizePageLabel(label)};
}

/** The only page divider we remove is the one directly before the active page.
 * Deleting a divider MERGES pages; it must never delete paragraphs or images. */
export function currentPageBreakPos(doc:PMNode,selectionPos:number):number|undefined{
 const page=noteCurrentPage(doc,selectionPos);
 if(page<=1)return undefined;
 const position=topLevelPageRanges(doc)[page-1].start;
 return doc.nodeAt(position)?.type.name==="wavePageBreak"?position:undefined;
}
export function pageDisplayNames(doc:PMNode):string[]{
 const names=["Страница 1"];
 let page=1;
 doc.forEach(node=>{
  if(node.type.name!=="wavePageBreak")return;
  page++;
  names.push(normalizePageLabel(String(node.attrs.label||""))||"Страница "+page);
 });
 return names;
}

/** Limit the existing Tape-safe outline to a single logical page. A divider
 * is part of the page it introduces, not of its predecessor. */
export function outlineOnPage(items:readonly OutlineItem[],doc:PMNode,pageNumber:number):OutlineItem[]{
 if(!Number.isSafeInteger(pageNumber)||pageNumber<1)return [];
 const page=topLevelPageRanges(doc)[pageNumber-1];
 return page?items.filter(item=>item.pos>=page.start&&item.pos<page.end):[];
}

/** Resolve the current outline location using actual document structure. */
export function currentOutlinePosition(doc:PMNode,pos:number):number|undefined{
 if(!Number.isSafeInteger(pos)||pos<0||pos>doc.content.size)return undefined;
 const at=doc.resolve(pos),next=at.nodeAfter;
 if(next&&(next.type.name==="heading"||next.type.name==="waveFold"||
    (next.type.name==="wavePageBreak"&&at.depth===0)))return pos;
 for(let depth=at.depth;depth>0;depth--){
  const node=at.node(depth);
  if(node.type.name==="heading"||node.type.name==="waveFold")return at.before(depth);
 }
 return currentPageBreakPos(doc,pos);
}

/** Search page titles and displayed page numbers without exposing any body
 * text, including concealed Tape answers. Return original page indices. */
export function findNamedPages(doc:PMNode,query:string):{index:number;name:string}[]{
 const words=normalizeOutlineTerm(query).slice(0,100).split(" ").filter(Boolean);
 return pageDisplayNames(doc).map((name,index)=>({index,name})).filter(({index,name})=>{
  const haystack=normalizeOutlineTerm(String(index+1)+" "+name);
  return words.every(word=>haystack.includes(word));
 });
}
