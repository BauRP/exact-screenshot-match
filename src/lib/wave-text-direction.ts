import {Extension} from "@tiptap/core";
/** Persist paragraph direction as real HTML attributes for offline documents. */
export const WaveTextDirection=Extension.create({
 name:"waveTextDirection",
 addGlobalAttributes(){
  return [{types:["paragraph","heading","waveChecklistItem"],attributes:{
   textDirection:{
    default:"ltr",
    parseHTML:element=>{
     // Imported HTML often defines direction on a containing div rather
     // than every paragraph. Respect the nearest valid explicit ancestor.
     // CSS direction overrides the HTML presentational hint, matching
     // the clipboard resolver and the browser's actual rendering.
     const explicit=(node:HTMLElement)=>explicitWaveDirection(node.getAttribute("dir"),node.style?.direction);
     let dir=explicit(element);
     if(!dir){
      let parent=element.parentElement;
      for(let depth=0;parent&&depth<64;depth++,parent=parent.parentElement){
       dir=explicit(parent);
       if(dir)break;
      }
     }
     if(dir==="auto"){
      if(isHiddenDirectionRoot(element))return "ltr";
      const visible=element.cloneNode(true) as HTMLElement;
      // Hidden sections and non-document nodes do not supply visible letters.
      visible.querySelectorAll("[data-wave-tape],section[data-wave-fold][data-collapsed='true'],[hidden],bdi,script,style,template,noscript").forEach(node=>node.remove());
      removeIndependentCssDirection(visible);
      return directionForText(visible.textContent??"");
     }
     return dir==="rtl"?"rtl":"ltr";
    },
    renderHTML:attrs=>attrs.textDirection==="rtl"?{dir:"rtl"}:{dir:"ltr"},
   },
  }}];
 },
});

/** Shared direction precedence for HTML import and browser clipboard. */
export function explicitWaveDirection(attribute:string|null|undefined,css:string|undefined):"ltr"|"rtl"|"auto"|undefined{
 const style=css?.trim().toLowerCase();
 if(style==="ltr"||style==="rtl")return style;
 const dir=attribute?.trim().toLowerCase();
 return dir==="ltr"||dir==="rtl"||dir==="auto"?dir:undefined;
}

/** A hidden root cannot supply the first visible strong letter. This is
 * independent of the descendant isolation performed on a detached clone. */
export function isHiddenDirectionRoot(element:HTMLElement):boolean{
 const display=element.style?.display?.trim().toLowerCase();
 const visibility=element.style?.visibility?.trim().toLowerCase();
 return display==="none"||visibility==="hidden"||visibility==="collapse"||element.hasAttribute?.("hidden")===true;
}

/** An explicitly directed CSS run is independent of the surrounding
 * automatic direction, just like a run with a dir attribute. The caller
 * passes a detached clone, never the saved or visible document. */
export function removeIndependentCssDirection(root:HTMLElement):void{
 // An invalid dir attribute is inherited, not a separately directed run.
 root.querySelectorAll<HTMLElement>("[dir]").forEach(node=>{
  if(explicitWaveDirection(node.getAttribute("dir"),node.style?.direction))node.remove();
 });
 root.querySelectorAll<HTMLElement>("[style]").forEach(node=>{
  const dir=node.style?.direction?.trim().toLowerCase();
  const display=node.style?.display?.trim().toLowerCase();
  const visibility=node.style?.visibility?.trim().toLowerCase();
  if(dir==="ltr"||dir==="rtl"||display==="none"||visibility==="hidden"||visibility==="collapse")node.remove();
 });
}

// Browser-independent first-strong *letter* heuristic for pasted text.
// Numbers and punctuation are neutral, even Arabic-Indic digits. Otherwise
// “١٢٣ Hello” would incorrectly turn an English paragraph RTL.
const STRONG_LETTER=/\p{L}/u;
// Include supplementary-plane RTL letters: Adlam, Hanifi Rohingya, Yezidi,
 // Old Hungarian, Old Sogdian, Sogdian, Old Uyghur, Elymaic and Arabic
 // mathematical alphabetics. Do not classify
 // numerals or combining marks as a paragraph's first strong letter.
const RTL_LETTER=/[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF\u{10A00}-\u{10A7F}\u{10A80}-\u{10A9F}\u{10AC0}-\u{10AFF}\u{10B00}-\u{10B7F}\u{10C80}-\u{10CFF}\u{10D00}-\u{10D3F}\u{10E80}-\u{10EBF}\u{10F00}-\u{10F7F}\u{10FE0}-\u{10FFF}\u{1E900}-\u{1E95F}\u{1EE00}-\u{1EEFF}]/u;
export function directionForText(text:string):"ltr"|"rtl"{
 for(const character of text){
  if(!STRONG_LETTER.test(character))continue;
  return RTL_LETTER.test(character)?"rtl":"ltr";
 }
 return "ltr";
}

  // Whole note and selected RTL actions share a single ProseMirror transaction
  // instead of rebuilding HTML or losing text marks.
/** A single undoable operation can change the selected paragraphs, headings
 * and task rows, even inside nested sections. Never edit the text itself or
 * discard bold/italic marks, attachment IDs, and saved page dividers. */
import type {Editor} from "@tiptap/react";
import type {Node as PMNode} from "@tiptap/pm/model";
import {topLevelPageRanges} from "./wave-page-actions";
import {closeHistory} from "@tiptap/pm/history";
import {selectedFoldSection} from "./wave-section-batch";
/** Decide automatic text direction from VISIBLE content only. Secret Tape
 * answers stay saved and concealed, but cannot change a heading's direction. */
export function visibleTextForDirection(node:PMNode):string{
 let text="";
 node.descendants(child=>{
  if(child.type.name==="waveFold"&&child.attrs.collapsed===true)return false;
  if(child.isText&&!child.marks.some(mark=>mark.type.name==="waveTape"))
   text+=child.text??"";
 });
 return text;
}
export type WaveDirectionMode="ltr"|"rtl"|"auto";
export type WaveDirectionScope="selection"|"document"|"page"|"section";
export function setWaveTextDirection(editor:Editor,mode:WaveDirectionMode,scope:WaveDirectionScope="selection"):number{
 if(!editor.isEditable||editor.isDestroyed||!["ltr","rtl","auto"].includes(mode)||!["selection","document","page","section"].includes(scope))return 0;
 const {doc,selection}=editor.state;
 if(editor.view.composing)return 0;
 const from=selection.from,to=selection.to;
 // Explicit document/page/section operations retain their original scope.
 // A selection-only action must not modify a concealed subtree between
 // visible endpoints or react to a delayed caret in a collapsed section.
 if(scope==="selection"){
  for(const at of [selection.$from,selection.$to]){
   for(let depth=1;depth<=at.depth;depth++){
    const ancestor=at.node(depth);
    if(ancestor.type.name==="waveFold"&&ancestor.attrs.collapsed===true)return 0;
   }
  }
  let concealed=false;
  if(from<to)doc.nodesBetween(from,to,node=>{
   if(concealed)return false;
   if(node.type.name==="waveFold"&&node.attrs.collapsed===true){concealed=true;return false;}
  });
  if(concealed)return 0;
 }
 const changes:{pos:number;attrs:Record<string,unknown>}[]=[];
 const inspect=(node:PMNode,pos:number)=>{
  if(!node.isTextblock||!("textDirection" in node.attrs))return;
  const visible=mode==="auto"?visibleTextForDirection(node):"";
  // Fully hidden Tape and blank blocks retain their saved manual direction
  // until a user explicitly chooses left-to-right or right-to-left.
  if(mode==="auto"&&!STRONG_LETTER.test(visible))return;
  const next=mode==="auto"?directionForText(visible):mode;
  if(node.attrs.textDirection!==next)
   changes.push({pos,attrs:{...node.attrs,textDirection:next}});
 };
 if(scope==="document"){
  doc.descendants((node,pos)=>{inspect(node,pos);});
 }else if(scope==="section"){
  // Update only the innermost enclosing section; a selection spanning
  // unrelated sections cannot silently edit just its first half.
  const section=selectedFoldSection(editor);
  if(!section)return 0;
  section.node.descendants((node,offset)=>{
   if(node.isTextblock)inspect(node,section.pos+1+offset);
  });
 }else if(scope==="page"){
  const pages=topLevelPageRanges(doc);
  const indexAt=(pos:number)=>{
   let index=0;
   for(let i=1;i<pages.length;i++)if(pos>=pages[i].start)index=i;
   return index;
  };
  const index=indexAt(from);
  if(indexAt(selection.empty?to:Math.max(from,to-1))!==index)return 0;
  const page=pages[index];
  doc.nodesBetween(page.bodyStart,page.end,(node,pos)=>{
   if(node.isTextblock)inspect(node,pos);
  });
 }else if(selection.empty){
  // With one caret there is exactly one editable textblock. Do not walk
  // thousands of unrelated paragraphs just to change its direction.
  const $caret=selection.$from;
  for(let depth=$caret.depth;depth>0;depth--){
   if(!$caret.node(depth).isTextblock)continue;
   inspect($caret.node(depth),$caret.before(depth));
   break;
  }
 }else{
  // A text or node selection changes only intersecting blocks. This still
  // handles selected paragraphs nested inside folded sections.
  doc.nodesBetween(from,to,(node,pos)=>{
   // A range ending at the first caret position of the next paragraph
   // selects the preceding content, even when the next paragraph is empty.
   if(node.isTextblock&&pos<to&&pos+node.nodeSize>from&&pos+1!==to)inspect(node,pos);
  });
 }
 if(!changes.length)return 0;
 // Keep direction changes separate from recent typing in Undo history.
 let transaction=closeHistory(editor.state.tr);
 for(const change of changes)transaction=transaction.setNodeMarkup(change.pos,undefined,change.attrs);
 if(selection.empty&&editor.state.storedMarks)transaction.setStoredMarks(editor.state.storedMarks);
 editor.view.dispatch(transaction.scrollIntoView());
 return changes.length;
}
