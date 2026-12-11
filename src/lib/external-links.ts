/**
 * Strict allowlist shared by pasted links, editor taps and Android.
 * A tel:/mailto: link opens the dialer/composer, not a call or sent email.
 */
export function normalizedSafeNoteLink(input:string):string{
 if(typeof input!=="string"||!input||input.length>2048||
    /[\u0000-\u0020\u007f-\u009f\u00a0\u1680\u2000-\u200f\u2028-\u202f\u205f\u2060-\u206f\u3000\ufeff]/.test(input)||input.includes("\\"))return "";
 // A raw percent escape could decode to a header delimiter or another
 // recipient in the mail client. Accept only unambiguous plain addresses.
 const email=/^mailto:([A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})$/i.exec(input);
 if(email)return email[1].length<=254?"mailto:"+email[1]:"";
 const phone=/^tel:(\+?[0-9().-]+)$/i.exec(input);
 if(phone){
  const digits=phone[1].replace(/\D/g,"");
  return digits.length>=7&&digits.length<=20
   ?"tel:"+phone[1].replace(/[().-]/g,""):"";
 }
 // Require an explicit hierarchical web URL. WHATWG URL otherwise
 // accepts ambiguous forms such as https:host and https:///host.
 if(!/^https?:\/\/[^/]/i.test(input))return "";
 try{
  const url=new URL(input);
  return (url.protocol==="https:"||url.protocol==="http:")&&
   Boolean(url.hostname)&&!url.username&&!url.password&&url.href.length<=2048
    ?url.href:"";
 }catch{return "";}
}
export function isSafeExternalUrl(input:string):boolean{
 return /^https?:\/\//i.test(normalizedSafeNoteLink(input));
}
import {Capacitor,registerPlugin} from "@capacitor/core";
/** Web navigation must occur in the original click, before any async
 * import can consume the browser's transient activation. Android still
 * delegates to the validated native external-link plugin. */
export async function openExternalUrl(input:string):Promise<void>{
 const url=normalizedSafeNoteLink(input);
 if(!url)throw Error("Неподдерживаемая ссылка");
 if(Capacitor.getPlatform()==="android"&&Capacitor.isNativePlatform()){
  const external=registerPlugin<{open(options:{url:string}):Promise<void>}>("ExternalNoteLink");
  await external.open({url});
  return;
 }
 if(url.startsWith("mailto:")||url.startsWith("tel:"))
  window.location.href=url;
 else window.open(url,"_blank","noopener,noreferrer");
}

import type {Editor} from "@tiptap/react";
import type {Node as PMNode,Mark} from "@tiptap/pm/model";
import {closeHistory} from "@tiptap/pm/history";
import {TextSelection} from "@tiptap/pm/state";
import {safeWaveMarkBoundary} from "./wave-format-selection";
export type NoteLinkSelection={doc:PMNode;from:number;to:number;href:string};
export function captureNoteLinkSelection(editor:Editor):NoteLinkSelection|null{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing)return null;
 const {doc,selection}=editor.state;
 if(!(selection instanceof TextSelection))return null;
 let {from,to}=selection;
 if(selection.empty){
  const caret=selection.$from,parent=caret.parent;
  if(!parent.isTextblock||parent.type.spec.code)return null;
  // Adjacent text nodes can carry different formatting but the same
  // link. Find its complete contiguous range, not just the current word.
  const ranges:{from:number;to:number;mark:Mark}[]=[];
  parent.forEach((node,offset)=>{
   const mark=node.isText?node.marks.find(item=>item.type.name==="link"):undefined;
   if(!mark)return;
   const start=caret.start()+offset,end=start+node.nodeSize,last=ranges[ranges.length-1];
   const address=normalizedSafeNoteLink(String(mark.attrs.href??""));
   const previous=last?normalizedSafeNoteLink(String(last.mark.attrs.href??"")):"";
   if(last&&last.to===start&&(last.mark.eq(mark)||Boolean(address&&address===previous)))last.to=end;
   else ranges.push({from:start,to:end,mark});
  });
  const matches=ranges.filter(range=>from>=range.from&&from<=range.to);
  // A caret exactly between different links is ambiguous.
  if(matches.length!==1)return null;
  from=matches[0].from;to=matches[0].to;
 }
 return validatedNoteLinkRange(doc,from,to);
}
function validatedNoteLinkRange(doc:PMNode,from:number,to:number):NoteLinkSelection|null{
 if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from<1||to<=from||to>doc.content.size)return null;
 const $from=doc.resolve(from),$to=doc.resolve(to);
 if(!$from.sameParent($to)||!$from.parent.isTextblock||$from.parent.type.spec.code||
    !safeWaveMarkBoundary($from)||!safeWaveMarkBoundary($to))return null;
 for(let depth=1;depth<=$from.depth;depth++){
  const node=$from.node(depth);
  if(node.type.name==="waveFold"&&node.attrs.collapsed===true)return null;
 }
 let valid=true,href:string|undefined,mixed=false;
 $from.parent.nodesBetween($from.parentOffset,$to.parentOffset,node=>{
  if(!node.isText||node.marks.some(mark=>mark.type.name==="waveTape"||mark.type.name==="code"||mark.type.spec.code)){valid=false;return;}
  const raw=String(node.marks.find(mark=>mark.type.name==="link")?.attrs.href??"");
  const next=normalizedSafeNoteLink(raw)||raw;
  if(href===undefined)href=next;else if(href!==next)mixed=true;
 });
 return valid?{doc,from,to,href:mixed?"":normalizedSafeNoteLink(href??"")}:null;
}
/** Resolve only the saved address of the original, still-valid range.
 * The draft input is never opened before the user applies it. */
export function savedNoteLinkForOpen(editor:Editor,target:NoteLinkSelection):string{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing||editor.state.doc!==target.doc)return "";
 return validatedNoteLinkRange(editor.state.doc,target.from,target.to)?.href??"";
}
export function editSelectedNoteLink(editor:Editor,target:NoteLinkSelection,value:string):boolean{
 if(!editor.isEditable||editor.isDestroyed||editor.view.composing||editor.state.doc!==target.doc)return false;
 const {state,view}=editor,type=state.schema.marks.link;
 if(!type||!validatedNoteLinkRange(state.doc,target.from,target.to))return false;
 const href=value===""?"":normalizedSafeNoteLink(value.trim());
 if(value!==""&&!href)return false;
 // A normalized-equivalent address is a no-op. Do not rewrite the
 // existing link's attributes (target, rel, class, etc.) or add Undo.
 // Edit only the spans whose address actually changes. In mixed
 // selections, existing equivalent links retain their own attributes.
 const edits:{from:number;to:number}[]=[];
 let compatible=true;
 state.doc.nodesBetween(target.from,target.to,(node,pos,parent)=>{
  if(!node.isText)return;
  const mark=node.marks.find(item=>item.type===type);
  if(href?(!mark||normalizedSafeNoteLink(String(mark.attrs.href??""))!==href):Boolean(mark)){
   // A link that excludes another mark can silently remove formatting.
   // Reject the whole edit before touching any text, not just one span.
   if(href&&(!parent?.type.allowsMarkType(type)||node.marks.some(item=>item.type!==type&&(item.type.excludes(type)||type.excludes(item.type))))){compatible=false;return;}
   const from=Math.max(pos,target.from),to=Math.min(pos+node.nodeSize,target.to);
   if(from<to)edits.push({from,to});
  }
 });
 if(!compatible||!edits.length)return false;
 const tr=closeHistory(state.tr);
 for(const edit of edits){
  tr.removeMark(edit.from,edit.to,type);
  if(href)tr.addMark(edit.from,edit.to,type.create({href}));
 }
 if(!tr.docChanged||tr.doc.eq(state.doc))return false;
 tr.setMeta("preventAutolink",true);
 view.dispatch(tr);
 return true;
}
