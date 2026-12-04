import {useRef,useState,useEffect,type PointerEvent} from "react";
import {createPortal} from "react-dom";
import type {Editor} from "@tiptap/react";
import {captureWaveBlockDrag,moveDraggedWaveBlocks,waveBlockDropTarget,type WaveBlockDragSource,type WaveBlockDropTarget} from "@/lib/wave-block-motion";

function scrollParent(element:HTMLElement):HTMLElement|null{
 for(let node=element.parentElement;node;node=node.parentElement){
  if(/^(auto|scroll)$/.test(getComputedStyle(node).overflowY)&&node.scrollHeight>node.clientHeight)return node;
 }
 return null;
}
type Gesture={id:number;source:WaveBlockDragSource;x:number;y:number;latestX:number;latestY:number;scroll:HTMLElement|null};
/** Explicit handle never hijacks ordinary text selection or scrolling.
 * Pointer capture works for touch, pen and mouse without native HTML DnD. */
export function WaveBlockDrag({editor}:{editor:Editor}){
 const gesture=useRef<Gesture|null>(null),frame=useRef<number|null>(null);
 const [active,setActive]=useState(false),[target,setTarget]=useState<WaveBlockDropTarget|null>(null);
 const stopFrame=()=>{if(frame.current!==null){cancelAnimationFrame(frame.current);frame.current=null;}};
 const clear=()=>{gesture.current=null;stopFrame();setTarget(null);setActive(false);};
 useEffect(()=>{
  const cancel=(event:KeyboardEvent)=>{if(event.key==="Escape"&&gesture.current){event.preventDefault();clear();}};
  const blur=()=>clear();
  window.addEventListener("keydown",cancel);window.addEventListener("blur",blur);
  return ()=>{gesture.current=null;stopFrame();window.removeEventListener("keydown",cancel);window.removeEventListener("blur",blur);};
 },[editor]);
 const targetAt=(current:Gesture,x:number,y:number)=>{
  if(current.scroll){
   const rect=current.scroll.getBoundingClientRect();
   if(x<rect.left||x>rect.right||y<rect.top||y>rect.bottom)return null;
  }
  return waveBlockDropTarget(editor,current.source,x,y);
 };
 const tick=()=>{
  frame.current=null;
  const current=gesture.current;
  if(!current||editor.isDestroyed)return;
  const scroller=current.scroll,x=current.latestX,y=current.latestY;
  if(scroller&&Math.hypot(x-current.x,y-current.y)>=6){
   const rect=scroller.getBoundingClientRect(),zone=Math.min(44,rect.height/4);
   if(zone>0&&x>=rect.left&&x<=rect.right&&y>=rect.top&&y<=rect.bottom){
    const delta=y<rect.top+zone?-Math.ceil(15*(rect.top+zone-y)/zone):
     y>rect.bottom-zone?Math.ceil(15*(y-rect.bottom+zone)/zone):0;
    if(delta){const before=scroller.scrollTop;scroller.scrollTop+=delta;
     if(scroller.scrollTop!==before)setTarget(targetAt(current,x,y));}
   }
  }
  frame.current=requestAnimationFrame(tick);
 };
 const start=(event:PointerEvent<HTMLButtonElement>)=>{
  if(!event.isPrimary||event.button!==0||gesture.current)return;
  const source=captureWaveBlockDrag(editor);
  if(!source)return;
  event.preventDefault();
  try{event.currentTarget.setPointerCapture(event.pointerId);}catch{return;}
  gesture.current={id:event.pointerId,source,x:event.clientX,y:event.clientY,latestX:event.clientX,latestY:event.clientY,scroll:scrollParent(editor.view.dom)};
  setActive(true);setTarget(null);
  frame.current=requestAnimationFrame(tick);
 };
 const move=(event:PointerEvent<HTMLButtonElement>)=>{
  const current=gesture.current;if(!current||current.id!==event.pointerId)return;
  event.preventDefault();current.latestX=event.clientX;current.latestY=event.clientY;
  if(Math.hypot(event.clientX-current.x,event.clientY-current.y)<6){setTarget(null);return;}
  setTarget(targetAt(current,event.clientX,event.clientY));
 };
 const finish=(event:PointerEvent<HTMLButtonElement>,commit:boolean)=>{
  const current=gesture.current;if(!current||current.id!==event.pointerId)return;
  const drop=commit&&Math.hypot(event.clientX-current.x,event.clientY-current.y)>=6?
   targetAt(current,event.clientX,event.clientY):null;
  clear();
  if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
  if(drop)moveDraggedWaveBlocks(editor,current.source,drop.slot);
 };
 return <>
  <button type="button" aria-label="Перетащить выбранный блок или группу" aria-pressed={active}
    title="Выберите блок или группу, удерживайте кнопку и перетащите к другому блоку этой страницы или раздела"
    className={"rounded-md border px-2 py-1 text-xs select-none "+(active?"bg-primary text-primary-foreground cursor-grabbing":"cursor-grab")}
    style={{touchAction:"none"}} onMouseDown={event=>event.preventDefault()}
    onPointerDown={start} onPointerMove={move} onPointerUp={event=>finish(event,true)}
    onPointerCancel={event=>finish(event,false)} onLostPointerCapture={event=>{if(gesture.current?.id===event.pointerId)clear();}}>
    ↕ Перетащить
  </button>
  {active&&<span role="status" className="text-xs text-muted-foreground">Перетащите к нужному блоку</span>}
  {active&&target&&typeof document!=="undefined"&&createPortal(
   <div aria-hidden="true" className="pointer-events-none fixed z-[100] h-1 rounded-full bg-primary shadow-sm"
    style={{left:target.left,top:target.top-2,width:target.width,transition:"top 90ms ease-out,left 90ms ease-out,width 90ms ease-out"}}/>,document.body)}
 </>;
}
