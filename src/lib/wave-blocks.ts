import {safeWaveMarkBoundary} from "./wave-format-selection";
import { Node, Mark, mergeAttributes } from "@tiptap/core";
import { Plugin,TextSelection } from "@tiptap/pm/state";
import {closeHistory} from "@tiptap/pm/history";
import type {Editor} from "@tiptap/react";
import type {Node as PMNode} from "@tiptap/pm/model";
import {appendLiveFoldChild,setLiveFoldAttributes,selectLiveFold} from "./wave-section-batch";

export type CalloutKind = "important" | "tip" | "warning" | "info";
const KINDS:CalloutKind[]=["important","tip","warning","info"];
export const isCalloutKind=(value:unknown):value is CalloutKind=>typeof value==="string"&&KINDS.includes(value as CalloutKind);

export const WaveCallout=Node.create({
 name:"waveCallout", group:"block", content:"block+", defining:true,
 addAttributes(){return {
  kind:{default:"important",parseHTML:el=>isCalloutKind(el.getAttribute("data-kind"))?el.getAttribute("data-kind"):"important",
   renderHTML:attrs=>({"data-kind":isCalloutKind(attrs.kind)?attrs.kind:"important"})},
 };},
 parseHTML(){return [{tag:'aside[data-wave-callout]'}];},
 renderHTML({HTMLAttributes}){return ["aside",mergeAttributes(HTMLAttributes,{"data-wave-callout":"true","class":"wave-callout"}),0];},
});

/** A genuine document section, not text hidden by deleting its content.
 * The folded flag and heading survive save/reopen/backups.
 */
export const WaveFold=Node.create({
 name:"waveFold", group:"block", content:"block+", defining:true, isolating:true,
 addAttributes(){return {
  title:{default:"Раздел",parseHTML:el=>el.getAttribute("data-title")||"Раздел",
   renderHTML:attrs=>({"data-title":String(attrs.title||"Раздел")})},
  collapsed:{default:false,parseHTML:el=>el.getAttribute("data-collapsed")==="true",
   renderHTML:attrs=>({"data-collapsed":attrs.collapsed?"true":"false"})},
 };},
 parseHTML(){return [{tag:'section[data-wave-fold]'}];},
 renderHTML({HTMLAttributes}){
  return ["section",mergeAttributes(HTMLAttributes,{"data-wave-fold":"true","class":"wave-fold"}),
    ["div",{"class":"wave-fold-body"},0]];
 },
 addNodeView(){
  return ({node,editor,getPos})=>{
   let current=node;
   const root=document.createElement("section");
   root.className="wave-fold";
   const heading=document.createElement("div");
   heading.className="wave-fold-heading";
   heading.contentEditable="false";
   const toggle=document.createElement("button");
   toggle.type="button";
   toggle.className="wave-fold-toggle";
   toggle.setAttribute("aria-label","Свернуть или развернуть раздел");
   const title=document.createElement("span");
   title.className="wave-fold-title";
   title.setAttribute("role","button");
   title.setAttribute("tabindex","0");
   title.setAttribute("aria-label","Выбрать раздел");
   const rename=document.createElement("button");
   rename.type="button";
   rename.className="wave-fold-rename";
   rename.setAttribute("aria-label","Переименовать раздел");
   rename.textContent="✎";
   const child=document.createElement("button");
   child.type="button";
   child.className="wave-fold-nest";
   child.setAttribute("aria-label","Добавить вложенный раздел");
   child.textContent="+";
   const input=document.createElement("input");
   input.type="text";
   input.className="wave-fold-title-input";
   input.maxLength=100;
   input.setAttribute("aria-label","Название раздела");
   input.hidden=true;
   const body=document.createElement("div");
   body.className="wave-fold-body";
   heading.append(toggle,title,rename,child,input);
   root.append(heading,body);
   const position=()=>typeof getPos==="function"?getPos():undefined;
   const updateAttrs=(patch:{title?:string;collapsed?:boolean})=>{
    const pos=position();
    if(typeof pos!=="number")return;
    setLiveFoldAttributes(editor,pos,current,patch);
   };
   const paint=()=>{
     const collapsed=!!current.attrs.collapsed;
     const name=String(current.attrs.title||"Раздел").slice(0,100);
     toggle.textContent=collapsed?"▸":"▾";
     toggle.setAttribute("aria-expanded",collapsed?"false":"true");
     title.textContent=name;
     if(input.hidden)input.value=name;
     root.dataset.collapsed=String(collapsed);
     root.dataset.title=name;
     body.hidden=collapsed;
     rename.hidden=!editor.isEditable;
     child.hidden=!editor.isEditable;
   };
   const finishRename=(accept:boolean)=>{
     if(input.hidden)return;
     const value=input.value.trim().slice(0,100);
     input.hidden=true;
     title.hidden=false;
     if(accept&&value&&value!==current.attrs.title)updateAttrs({title:value});
     paint();
   };
   heading.addEventListener("pointerdown",e=>{
     if(!(e.target instanceof HTMLInputElement))e.preventDefault();
   });
   const selectHeader=()=>{
     const pos=position();
     if(typeof pos==="number")selectLiveFold(editor,pos,current);
   };
   title.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();selectHeader();});
   title.addEventListener("keydown",e=>{
     if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();selectHeader();}
   });
   toggle.addEventListener("click",e=>{
     e.preventDefault();e.stopPropagation();
     updateAttrs({collapsed:!current.attrs.collapsed});
   });
   rename.addEventListener("click",e=>{
     e.preventDefault();e.stopPropagation();
     if(!editor.isEditable)return;
     title.hidden=true;
     input.hidden=false;
     input.value=String(current.attrs.title||"Раздел");
     input.focus();input.select();
   });
   input.addEventListener("keydown",e=>{
     e.stopPropagation();
     if(e.key==="Enter"){e.preventDefault();finishRename(true);}
     if(e.key==="Escape"){e.preventDefault();finishRename(false);}
   });
   input.addEventListener("blur",()=>finishRename(true));
   child.addEventListener("click",e=>{
     e.preventDefault();e.stopPropagation();
     const pos=position();
     if(typeof pos!=="number"||!editor.isEditable||editor.isDestroyed)return;
     appendLiveFoldChild(editor,pos,current);
   });
   paint();
   return {
    dom:root,contentDOM:body,
    update(next){if(next.type!==current.type)return false;current=next;paint();return true;},
    stopEvent(event){return heading.contains(event.target as globalThis.Node);},
   };
  };
 },
});

/** Hide temporarily revealed Tape marks without editing saved note data. */
export function closeRevealedTape(editor:{isDestroyed:boolean;view:{dom:HTMLElement}}):number{
 if(editor.isDestroyed)return 0;
 const opened=editor.view.dom.querySelectorAll("[data-wave-tape].wave-tape-open");
 for(const mark of opened)mark.classList.remove("wave-tape-open");
 return opened.length;
}

/** Find the continuous answer in one textblock. Bold, links and other
 * marks may split its DOM into multiple spans; a gap or atom ends the answer. */
export function tapeAnswerRange(doc:PMNode,pos:number):{from:number;to:number;block:number}|null{
 if(!Number.isSafeInteger(pos)||pos<1||pos>=doc.content.size)return null;
 const at=doc.resolve(pos);
 if(!at.parent.isTextblock||at.depth<1)return null;
 for(let depth=1;depth<=at.depth;depth++){
  const ancestor=at.node(depth);
  if(ancestor.type.name==="waveFold"&&ancestor.attrs.collapsed===true)return null;
 }
 const ranges:{from:number;to:number;block:number}[]=[];
 at.parent.forEach((node,offset)=>{
  if(!node.isText||!node.marks.some(mark=>mark.type.name==="waveTape"))return;
  const from=at.start()+offset,to=from+node.nodeSize,last=ranges[ranges.length-1];
  if(last&&last.to===from)last.to=to;
  else ranges.push({from,to,block:at.before()});
 });
 return ranges.find(range=>pos>=range.from&&pos<range.to)??null;
}

/** Resolve all DOM spans belonging to the same current answer. A stale
 * DOM node or mapping failure must never reveal even a single span. */
export function tapeRevealGroup(view:{state:{doc:PMNode};posAtDOM:(node:globalThis.Node,offset:number)=>number;nodeDOM:(pos:number)=>globalThis.Node|null},tape:Element):Element[]|null{
 try{
  const range=tapeAnswerRange(view.state.doc,view.posAtDOM(tape,0));
  const block=range?view.nodeDOM(range.block):null;
  if(!range||block?.nodeType!==1)return null;
  const parts=(block as Element).querySelectorAll("[data-wave-tape]");
  if(parts.length>1000)return null;
  const matched=Array.from(parts).map(part=>({
   part,from:view.posAtDOM(part,0),to:view.posAtDOM(part,part.childNodes.length)
  })).filter(({from,to})=>from>=range.from&&to<=range.to&&to>from)
    .sort((a,b)=>a.from-b.from||a.to-b.to);
  let cursor=range.from;
  for(const part of matched){
   if(part.from!==cursor)return null;
   cursor=part.to;
  }
  return cursor===range.to&&matched.some(item=>item.part===tape)?matched.map(item=>item.part):null;
 }catch{return null;}
}

/** Treat a partially revealed answer as open. The next activation
 * closes the whole answer rather than exposing its remaining fragments. */
export function toggleTapeRevealGroup(group:readonly Element[]):boolean{
 if(!group.length)return false;
 const open=!group.some(part=>part.classList.contains("wave-tape-open"));
 for(const part of group)part.classList.toggle("wave-tape-open",open);
 return open;
}

/** Tape is a revision-safe mark around real text. Clicking reveals only on
 * screen, without mutating or stripping the underlying note content.
 */
export const WaveTape=Mark.create({
 name:"waveTape", inclusive:false,
 parseHTML(){return [{tag:'span[data-wave-tape]'}];},
 renderHTML({HTMLAttributes}){return ["span",mergeAttributes(HTMLAttributes,{"data-wave-tape":"true","class":"wave-tape"}),0];},
 addProseMirrorPlugins(){
  return [new Plugin({
   view(view){
    // Revealed answers are temporary. Hide them on app backgrounding,
    // without changing document content, selection or history.
    const owner=view.dom.ownerDocument;
    const hide=()=>{
     if(owner.hidden)closeRevealedTape({isDestroyed:false,view});
    };
    owner.addEventListener("visibilitychange",hide);
    return {update(current,previous){
     if(current.state.doc===previous.doc)return;
     // Reused DOM spans must not carry temporary visibility into a new revision.
     closeRevealedTape({isDestroyed:false,view:current});
    },destroy(){owner.removeEventListener("visibilitychange",hide);}};
   },
   props:{
    handleClick(view,_pos,event){
     const target=event.target instanceof Element?event.target:null;
     const tape=target?.closest("[data-wave-tape]");
     if(!tape||!view.dom.contains(tape))return false;
     event.preventDefault();
     // A hidden answer in a collapsed section must not be revealed by
     // a stale/synthetic click. Keep the saved mark untouched.
     if(tape.closest('[data-collapsed="true"]'))return true;
     if(view.dom.ownerDocument.hidden)return true;
     const group=tapeRevealGroup(view,tape);
     if(!group)return true;
     toggleTapeRevealGroup(group);
     return true;
    },
   }
  })];
 },
});

/** Permanently remove the Tape mark only on explicitly selected text or
 * the complete answer containing the caret. Temporary reveal is unchanged.
 * Never touch a hidden Fold or a range crossing paragraph boundaries. */
export function removeSelectedTape(editor:Editor):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing)return false;
 const {state}=editor,{selection}=state,type=state.schema.marks.waveTape;
 if(!type||!(selection instanceof TextSelection))return false;
 const {$from,$to}=selection;
 if(!$from.sameParent($to)||!$from.parent.isTextblock||$from.parent.type.spec.code||
    !safeWaveMarkBoundary($from)||!safeWaveMarkBoundary($to))return false;
 for(let depth=1;depth<=$from.depth;depth++){
  const node=$from.node(depth);
  if(node.type.name==="waveFold"&&node.attrs.collapsed===true)return false;
 }
 const range=selection.empty?tapeAnswerRange(state.doc,selection.from):{from:selection.from,to:selection.to};
 if(!range||!state.doc.rangeHasMark(range.from,range.to,type))return false;
 const tr=closeHistory(state.tr).removeMark(range.from,range.to,type);
 if(!tr.docChanged)return false;
 editor.view.dispatch(tr.scrollIntoView());
 return true;
}

/** Apply Tape to actual visible text only, preserving other marks and
 * rejecting a selection crossing hidden sections or unsupported textblocks. */
export function hideSelectedTape(editor:Editor):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing)return false;
 const {state}=editor,{selection}=state,type=state.schema.marks.waveTape;
 if(!type||!(selection instanceof TextSelection)||selection.empty)return false;
 for(const at of [selection.$from,selection.$to]){
  if(!at.parent.isTextblock||at.parent.type.spec.code||!safeWaveMarkBoundary(at))return false;
  for(let depth=1;depth<=at.depth;depth++){
   const node=at.node(depth);
   if(node.type.name==="waveFold"&&node.attrs.collapsed===true)return false;
  }
 }
 let valid=true;
 const spans:{from:number;to:number}[]=[];
 state.doc.nodesBetween(selection.from,selection.to,(node,pos,parent)=>{
  if(!valid)return false;
  if(node.type.name==="waveFold"&&node.attrs.collapsed===true){valid=false;return false;}
  if(node.isTextblock&&(node.type.spec.code||!node.type.allowsMarkType(type))){valid=false;return false;}
  if(node.isText){
   // Reject incompatible marks rather than losing formatting or masking
   // only part of the selected answer.
   if(!parent?.type.allowsMarkType(type)||node.marks.some(mark=>mark.type!==type&&
      (mark.type.excludes(type)||type.excludes(mark.type)))){valid=false;return false;}
   const from=Math.max(pos,selection.from),to=Math.min(pos+node.nodeSize,selection.to);
   if(from<to)spans.push({from,to});
  }else if(node.isInline&&node.isAtom&&node.type.name!=="hardBreak"){
   valid=false;return false;
  }
 });
 if(!valid||!spans.length)return false;
 const tr=closeHistory(state.tr);
 for(const span of spans)tr.addMark(span.from,span.to,type.create());
 if(tr.docChanged&&!tr.doc.eq(state.doc))editor.view.dispatch(tr.scrollIntoView());
 return true;
}
