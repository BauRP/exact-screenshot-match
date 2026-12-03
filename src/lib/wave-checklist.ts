import { Node, mergeAttributes } from "@tiptap/core";
import {continueSelectedChecklistItem,continueSelectedListItem,insertUncheckedChecklistAfter,toggleWaveChecklistAtPosition,toggleSelectedChecklistItems} from "./wave-checklist-actions";
export type CheckShape="square"|"circle"|"diamond"|"check";
const valid=(shape:string):shape is CheckShape=>["square","circle","diamond","check"].includes(shape);
/** The checkbox is real saved document data. The DOM marker is only its UI.
 * No external network, no separate HTML listener on the document.
 */
export const WaveChecklistItem=Node.create({
 name:"waveChecklistItem",
 priority:1100,
 addKeyboardShortcuts(){
  return {"Mod-Shift-Enter":()=>insertUncheckedChecklistAfter(this.editor),
   "Mod-Enter":()=>toggleSelectedChecklistItems(this.editor),Enter:()=>{
    const {$from}=this.editor.state.selection;
    if(this.editor.view.composing)return false;
    // Ordinary list Enter uses the same mark-preserving continuation as
    // the touch toolbar; unsupported selections keep the native fallback.
    if($from.parent.type.name!=="waveChecklistItem")return continueSelectedListItem(this.editor);
    // Use the same single-transaction command for the keyboard and the
   // touch toolbar. It rejects selections crossing different task rows and
   // converts a truly empty task into a paragraph without rebuilding HTML.
   return continueSelectedChecklistItem(this.editor);
  }};
 },
 group:"block",
 content:"inline*",
 defining:true,
 draggable:true,
 addAttributes(){return {
  done:{default:false,parseHTML:el=>el.getAttribute("data-done")==="true",renderHTML:attrs=>({"data-done":attrs.done?"true":"false"})},
  shape:{default:"square",parseHTML:el=>valid(el.getAttribute("data-shape")||"")?el.getAttribute("data-shape"):"square",renderHTML:attrs=>({"data-shape":valid(attrs.shape)?attrs.shape:"square"})},
 };},
 parseHTML(){return [{tag:'div[data-type="wave-check-item"]'}];},
 renderHTML({HTMLAttributes}){return ["div",mergeAttributes(HTMLAttributes,{"data-type":"wave-check-item"}),0];},
 addNodeView(){
  return ({node,editor,getPos})=>{
   let current=node;
   const root=document.createElement("div");root.className="wave-check-row";
   const button=document.createElement("button");button.type="button";
   button.className="wave-check-mark";button.contentEditable="false";
   button.setAttribute("aria-label","Отметить задачу выполненной");
   const content=document.createElement("div");content.className="wave-check-content";
   root.append(button,content);
   const paint=()=>{
    // NodeViews do not automatically receive rendered HTML attributes.
    // Mirror the saved direction on the live row, including after Undo.
    root.dir=current.attrs.textDirection==="rtl"?"rtl":"ltr";
    root.dataset.done=current.attrs.done?"true":"false";
    root.dataset.shape=valid(current.attrs.shape)?current.attrs.shape:"square";
    button.setAttribute("aria-pressed",current.attrs.done?"true":"false");
    button.setAttribute("aria-label",current.attrs.done?"Снять отметку о выполнении":"Отметить задачу выполненной");
    button.textContent=current.attrs.done?"✓":({square:"□",circle:"○",diamond:"◇",check:"✓"}[root.dataset.shape||"square"]||"□");
   };
   paint();
   button.addEventListener("pointerdown",e=>e.preventDefault());
   button.addEventListener("click",e=>{
     e.preventDefault();e.stopPropagation();
     const pos=typeof getPos==="function"?getPos():undefined;
     if(typeof pos!=="number"||!editor.isEditable||editor.isDestroyed)return;
     if(!Number.isSafeInteger(pos)||pos<0||pos>=editor.state.doc.content.size||editor.state.doc.nodeAt(pos)!==current)return;
     toggleWaveChecklistAtPosition(editor,pos);
   });
   return {
    dom:root,contentDOM:content,
    update(next){if(next.type!==current.type)return false;current=next;paint();return true;},
    stopEvent(event){return button.contains(event.target as globalThis.Node);},
   };
  };
 },
});
