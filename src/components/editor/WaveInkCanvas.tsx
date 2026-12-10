import {memo,useEffect,useMemo,useRef,useState} from "react";
import type {PointerEvent as ReactPointerEvent,ReactNode,CSSProperties} from "react";
import {commonInkStyle,inkPointerPosition,appendInkPoint,arrowInkPoints,ellipseInkPoints,inkStrokeAt,inkStrokeIndicesAlong,parseInk,serializeInk,isValidInkEncoding,prepareInkTransform,prepareInkStyle,prepareInkLayerMove,prepareInkScale,type InkLayerMove,prepareInkGroupTranslation,moveInkGroupAt,prepareInkGroupLayerMove,prepareInkGroupScale,prepareInkGroupDuplicate,prepareInkGroupRemoval,prepareInkGroupStyle,moveInkStrokeAt,translateInkStrokes,duplicateInkStrokeAt,type InkTransform,type InkPoint,type InkStroke} from "@/lib/wave-ink";
import {invertInkSelection,toggleInkSelection} from "@/lib/wave-ink";
import {copyWaveInk,pasteWaveInk} from "@/lib/wave-ink-transfer";
type InkTool="select"|"pen"|"marker"|"line"|"arrow"|"rectangle"|"ellipse"|"eraser";

/** Immutable stroke objects let unchanged SVG geometry skip pointer-move renders. */
const InkStrokeView=memo(function InkStrokeView({stroke,selected}:{stroke:InkStroke;selected:boolean}){
 const points=stroke.points.length>1?stroke.points.map(p=>p.join(",")).join(" "):"";
 return <g>
  {stroke.points.length===1
    ?<circle cx={stroke.points[0][0]} cy={stroke.points[0][1]} r={stroke.width/2} fill={stroke.color} opacity={stroke.tool==="marker"?.4:1}/>
    :<polyline points={points} fill="none" stroke={stroke.color}
      strokeWidth={stroke.width} strokeLinecap="round" strokeLinejoin="round" opacity={stroke.tool==="marker"?.4:1}/>}
  {selected&&(stroke.points.length===1
    ?<circle cx={stroke.points[0][0]} cy={stroke.points[0][1]} r={stroke.width/2+8} fill="none" stroke="var(--primary)" strokeWidth={4} strokeDasharray="5 4"/>
    :<polyline points={points} fill="none" stroke="var(--primary)"
      strokeWidth={stroke.width+9} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="8 6" opacity={0.8}/>)}
 </g>;
});

/** Per-drawing undo/redo also works for ink layered over a photograph. */
export function WaveInkCanvas({value,onChange,editable,active=false,surface,surfaceStyle,surfaceClassName="relative aspect-[16/10] w-full overflow-hidden rounded-md bg-white"}:{
 value:string;onChange:(value:string,expected:string)=>boolean;editable:boolean;active?:boolean;surface?:ReactNode;surfaceClassName?:string;surfaceStyle?:CSSProperties;
}){
 const [strokes,setStrokes]=useState<InkStroke[]>(()=>parseInk(value));
 const sourceValid=useMemo(()=>isValidInkEncoding(value),[value]);
 const [saveError,setSaveError]=useState(false);
 const [clipboardMessage,setClipboardMessage]=useState("");
 const [selectedStroke,setSelectedStroke]=useState<number|null>(null);
 // null is ordinary single-stroke mode; [] is an explicitly empty group.
 const [selectedGroup,setSelectedGroup]=useState<number[]|null>(null);
 const current=useRef(strokes);
 const past=useRef<InkStroke[][]>([]);
 const future=useRef<InkStroke[][]>([]);
 const [historyVersion,setHistoryVersion]=useState(0);
 const gesture=useRef<number|null>(null);
 const canvasRef=useRef<SVGSVGElement|null>(null);
 const gestureChanged=useRef(false);
 const gestureBefore=useRef<{strokes:InkStroke[];past:InkStroke[][];future:InkStroke[][]}|null>(null);
 const lastEraserPoint=useRef<InkPoint|null>(null);
 const shapeStart=useRef<InkPoint|null>(null);
 const selectedDrag=useRef<{index:number;start:InkPoint;group?:number[];clientStart?:InkPoint;dragged?:boolean}|null>(null);
 const mode=useRef<InkTool>("pen");
 const lastEmitted=useRef<string|null>(null);
 const synchronizedValue=useRef(value);
 const [tool,setTool]=useState<InkTool>("pen");
 const [color,setColor]=useState("#161b22");
 const [size,setSize]=useState(4);
 const [eraserRadius,setEraserRadius]=useState(16);
 useEffect(()=>{
   // A local emission must not erase our undo history when React re-renders.
   synchronizedValue.current=value;
   if(value===lastEmitted.current){lastEmitted.current=null;return;}
   // A parent Undo/replacement invalidates every previous local emission.
   lastEmitted.current=null;
   // A genuine parent edit during a gesture must not be overwritten.
   if(gesture.current!==null){
     const pointer=gesture.current;
     gesture.current=null;gestureBefore.current=null;gestureChanged.current=false;
     selectedDrag.current=null;lastEraserPoint.current=null;shapeStart.current=null;
     const canvas=canvasRef.current;
     if(canvas?.hasPointerCapture(pointer))canvas.releasePointerCapture(pointer);
   }
   const next=parseInk(value);
   current.current=next;setStrokes(next);setSelectedStroke(null);setSelectedGroup(null);
   past.current=[];future.current=[];setHistoryVersion(v=>v+1);
 },[value]);
 const replace=(list:InkStroke[])=>{current.current=list;setStrokes(list);};
 // When a photo is closed, editor becomes read-only or annotation is
 // switched off mid-gesture, abort immediately. Android may never deliver
 // pointerup after a modal or focus change, so do not leave the canvas locked.
 useEffect(()=>{
   if((editable&&active)||gesture.current===null)return;
   const pointer=gesture.current;
   gesture.current=null;lastEraserPoint.current=null;shapeStart.current=null;selectedDrag.current=null;
   const before=gestureBefore.current;
   gestureBefore.current=null;
   if(before&&gestureChanged.current){
     replace(before.strokes);
     past.current=before.past;future.current=before.future;
     setHistoryVersion(v=>v+1);
   }
   gestureChanged.current=false;
   const canvas=canvasRef.current;
   if(canvas?.hasPointerCapture(pointer))canvas.releasePointerCapture(pointer);
 },[editable,active]);
 const markChanged=()=>{
   if(gestureChanged.current)return;
   past.current=[...past.current.slice(-29),current.current];
   future.current=[];gestureChanged.current=true;setHistoryVersion(v=>v+1);
 };
 const publish=(list:InkStroke[],preparedEncoding?:string):boolean=>{
   if(!sourceValid){setSaveError(true);return false;}
   // Reject writes between a parent render and synchronization of the
   // local strokes. The live transaction also checks the previous value.
   if(value!==synchronizedValue.current&&value!==lastEmitted.current){setSaveError(true);return false;}
   let encoded=preparedEncoding;
   try{encoded??=serializeInk(list);}
   catch(error){
     console.error("Ink serialization failed",error);
     setSaveError(true);
     return false;
   }
   const previousEmission=lastEmitted.current;
   lastEmitted.current=encoded;
   try{
     if(!onChange(encoded,previousEmission??value)){
       lastEmitted.current=previousEmission;
       setSaveError(true);
       return false;
     }
     setSaveError(false);
     return true;
   }catch(error){
     lastEmitted.current=previousEmission;
     console.error("Ink save failed",error);
     setSaveError(true);
     return false;
   }
 };
 const emit=(list:InkStroke[])=>publish(list);
 // Toolbar edits publish first. Only then may live strokes or history change.
 const commitEdit=(next:InkStroke[],selection:number|null=null,encoded?:string):boolean=>{
   if(!publish(next,encoded))return false;
   past.current=[...past.current.slice(-29),current.current];
   future.current=[];
   replace(next);
   setSelectedStroke(selection!==null&&selection>=0&&selection<next.length?selection:null);
   setHistoryVersion(v=>v+1);
   return true;
 };
 const position=(e:ReactPointerEvent<SVGSVGElement>):InkPoint|null=>
  inkPointerPosition(e.clientX,e.clientY,e.currentTarget.getBoundingClientRect());
 const erase=(point:InkPoint,previous:InkPoint|null=null)=>{
   // A tap and a continuous swipe should erase the same overlapping strokes.
   // Treat a tap as a zero-length eraser path, keeping one Undo step.
   const hits=inkStrokeIndicesAlong(current.current,previous??point,point,eraserRadius);
   if(!hits.length)return;
   markChanged();
   const removed=new Set(hits);
   replace(current.current.filter((_,i)=>!removed.has(i)));
 };
 const start=(e:ReactPointerEvent<SVGSVGElement>)=>{
  if(!editable||!active||!sourceValid||gesture.current!==null||
     (current.current.length>=120&&tool!=="eraser"&&tool!=="select"))return;
  if(!e.isPrimary||(e.pointerType==="mouse"&&e.button!==0))return;
  const point=position(e);
  if(!point)return;
  if(tool==="select"){
   e.preventDefault();e.stopPropagation();
   const index=inkStrokeAt(current.current,point,28);
   if(selectedGroup!==null){
    if(index<0)return;
    if(!selectedGroup.includes(index)){
     setSelectedGroup(previous=>previous===null?null:[...previous,index].sort((a,b)=>a-b));
     return;
    }
    // A tap on an already selected line removes it; a deliberate drag moves
    // the entire group. Keep the selected indices fixed for the gesture.
    try{e.currentTarget.setPointerCapture(e.pointerId);}catch{return;}
    gesture.current=e.pointerId;gestureChanged.current=false;mode.current="select";
    gestureBefore.current={strokes:current.current,past:past.current,future:future.current};
    selectedDrag.current={index,start:point,group:[...selectedGroup],clientStart:[e.clientX,e.clientY],dragged:false};
    return;
   }
   setSelectedStroke(index>=0?index:null);
   if(index<0)return;
   try{e.currentTarget.setPointerCapture(e.pointerId);}catch{return;}
   gesture.current=e.pointerId;gestureChanged.current=false;mode.current="select";
   gestureBefore.current={strokes:current.current,past:past.current,future:future.current};
   selectedDrag.current={index,start:point};
   return;
  }
  setSelectedStroke(null);
  e.preventDefault();
  try{e.currentTarget.setPointerCapture(e.pointerId);}catch{return;}
  gesture.current=e.pointerId;gestureChanged.current=false;mode.current=tool;
  gestureBefore.current={strokes:current.current,past:past.current,future:future.current};
  lastEraserPoint.current=point;
  shapeStart.current=point;
  if(tool==="eraser")erase(point);
  else{
   markChanged();
   replace([...current.current,{tool,color,width:size,points:tool==="line"?[point,point]:tool==="arrow"?arrowInkPoints(point,point):tool==="rectangle"?[point,point,point,point,point]:tool==="ellipse"?ellipseInkPoints(point,point):[point]}]);
  }
 };
 const move=(e:ReactPointerEvent<SVGSVGElement>)=>{
  if(gesture.current!==e.pointerId)return;
  e.preventDefault();const point=position(e);
  if(!point){cancel(e);return;}
  if(mode.current==="select"){
   const drag=selectedDrag.current,before=gestureBefore.current;
   if(!drag||!before)return;
   if(drag.group&&!drag.dragged){
    const start=drag.clientStart;
    if(!start||Math.hypot(e.clientX-start[0],e.clientY-start[1])<4)return;
    drag.dragged=true;
   }
   const next=drag.group
    ?moveInkGroupAt(before.strokes,drag.group,point[0]-drag.start[0],point[1]-drag.start[1])
    :moveInkStrokeAt(before.strokes,drag.index,point[0]-drag.start[0],point[1]-drag.start[1]);
   if(next){markChanged();replace(next);}
   else if(gestureChanged.current)replace(before.strokes);
   return;
  }
  if(mode.current==="eraser"){erase(point,lastEraserPoint.current);lastEraserPoint.current=point;}
  else{
   const previous=current.current,last=previous[previous.length-1];
   if(!last)return;
   if(mode.current==="line"){
     if(last.points.length!==2)return;
     replace([...previous.slice(0,-1),{...last,points:[last.points[0],point]}]);
     return;
   }
   if(mode.current==="arrow"){
     if(last.points.length!==5)return;
     replace([...previous.slice(0,-1),{...last,points:arrowInkPoints(shapeStart.current??last.points[0],point)}]);
     return;
   }
   if(mode.current==="ellipse"){
     if(last.points.length!==33)return;
     replace([...previous.slice(0,-1),{...last,points:ellipseInkPoints(shapeStart.current??last.points[0],point)}]);
     return;
   }
   if(mode.current==="rectangle"){
     if(last.points.length!==5)return;
     const [x,y]=last.points[0],[rx,ry]=point;
     replace([...previous.slice(0,-1),{...last,points:[[x,y],[rx,y],[rx,ry],[x,ry],[x,y]]}]);
     return;
   }
   const prior=last.points[last.points.length-1];
   if(Math.hypot(point[0]-prior[0],point[1]-prior[1])<2)return;
   replace([...previous.slice(0,-1),{...last,points:appendInkPoint(last.points,point)}]);
  }
 };
 const stop=(e:ReactPointerEvent<SVGSVGElement>)=>{
  if(gesture.current!==e.pointerId)return;
  // A read-only or closed annotation tool cannot save a gesture that started
  // while editing was allowed. Restore its exact prior ink and Undo history.
  if(!editable||!active){cancel(e);return;}
  // Android can deliver the final coordinate only on pointerup (especially
  // for quick strokes and eraser swipes). Apply that segment before saving.
  move(e);
  if(gesture.current!==e.pointerId)return; // Invalid geometry cancelled the gesture.
  e.preventDefault();gesture.current=null;
  const finishedDrag=selectedDrag.current;
  if(finishedDrag?.group&&!finishedDrag.dragged){
   setSelectedGroup(previous=>previous===null?null:previous.filter(i=>i!==finishedDrag.index));
  }
  lastEraserPoint.current=null;shapeStart.current=null;selectedDrag.current=null;
  const before=gestureBefore.current;
  if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
  if(before&&gestureChanged.current&&current.current===before.strokes){
   past.current=before.past;future.current=before.future;
   gestureChanged.current=false;setHistoryVersion(v=>v+1);
  }
  const saved=!gestureChanged.current||emit(current.current);
  if(!saved&&before){
   replace(before.strokes);
   past.current=before.past;future.current=before.future;
   setHistoryVersion(v=>v+1);
  }
  gestureBefore.current=null;
  gestureChanged.current=false;
 };
 // Android may cancel pointer capture on an incoming call, navigation gesture
 // or lost focus. A canceled gesture must not be saved as a completed stroke.
 const cancel=(e:ReactPointerEvent<SVGSVGElement>)=>{
  if(gesture.current!==e.pointerId)return;
  e.preventDefault();
  gesture.current=null;lastEraserPoint.current=null;shapeStart.current=null;selectedDrag.current=null;
  const before=gestureBefore.current;
  gestureBefore.current=null;
  if(before&&gestureChanged.current){
   replace(before.strokes);
   past.current=before.past;future.current=before.future;
   setHistoryVersion(v=>v+1);
  }
  gestureChanged.current=false;
  if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
 };
 const transformAll=(operation:InkTransform)=>{
   if(!editable||!active||gesture.current!==null||current.current.length===0)return;
   if(selectedGroup!==null){
    const prepared=prepareInkTransform(current.current,operation,selectedGroup,true);
    if(prepared)commitEdit(prepared.strokes,null,prepared.encoded);
    return;
   }
   const indices=selectedStroke===null?undefined:[selectedStroke];
   // Check the final 120 KB serialization limit before changing Undo/Redo.
   const prepared=selectedStroke===null?prepareInkTransform(current.current,operation,indices):
     prepareInkTransform(current.current,operation,indices,true);
   if(!prepared){setSaveError(true);return;}
   commitEdit(prepared.strokes,selectedStroke,prepared.encoded);
 };
 const scaleInk=(factor:number)=>{
   if(!editable||!active||gesture.current!==null)return;
   if(selectedGroup!==null){
    const prepared=prepareInkGroupScale(current.current,selectedGroup,factor);
    if(prepared)commitEdit(prepared.strokes,null,prepared.encoded);
    return;
   }
   const prepared=prepareInkScale(current.current,factor,selectedStroke??undefined);
   if(prepared)commitEdit(prepared.strokes,selectedStroke,prepared.encoded);
 };
 const nudgeInk=(dx:number,dy:number)=>{
   if(!editable||!active||gesture.current!==null)return;
   if(selectedGroup!==null){
    const prepared=prepareInkGroupTranslation(current.current,selectedGroup,dx,dy);
    if(prepared)commitEdit(prepared.strokes,null,prepared.encoded);
    return;
   }
   let next:InkStroke[]|null=null;
   if(selectedStroke===null)next=translateInkStrokes(current.current,dx,dy);
   else{
    const selected=current.current[selectedStroke];
    if(!selected)return;
    const moved=translateInkStrokes([selected],dx,dy);
    if(moved)next=current.current.map((stroke,index)=>index===selectedStroke?moved[0]:stroke);
   }
   if(!next)return;
   let encoded:string;
   try{encoded=serializeInk(next);}catch{setSaveError(true);return;}
   commitEdit(next,selectedStroke,encoded);
 };
 const removeLastStroke=()=>{
   if(!editable||!active||gesture.current!==null||!current.current.length)return;
   if(selectedGroup!==null){
    const prepared=prepareInkGroupRemoval(current.current,selectedGroup);
    if(prepared&&commitEdit(prepared.strokes,null,prepared.encoded))setSelectedGroup([]);
    return;
   }
   const index=selectedStroke!==null&&selectedStroke<current.current.length
     ?selectedStroke:current.current.length-1;
   commitEdit(current.current.filter((_,position)=>position!==index),null);
 };
 const repeatLastStroke=()=>{
   if(!editable||!active||gesture.current!==null||!current.current.length)return;
   if(selectedGroup!==null){
    const prepared=prepareInkGroupDuplicate(current.current,selectedGroup);
    if(prepared&&commitEdit(prepared.strokes,null,prepared.encoded))setSelectedGroup(prepared.indices);
    return;
   }
   const index=selectedStroke!==null&&selectedStroke<current.current.length
     ?selectedStroke:current.current.length-1;
   // Validate count and serialized size before changing the canvas or history.
   const next=duplicateInkStrokeAt(current.current,index);
   if(!next)return;
   commitEdit(next,next.length-1);
 };
 const changeSelectedStyle=(patch:{color?:string;width?:number})=>{
   if(!editable||!active||gesture.current!==null||selectedStroke===null)return;
   const prepared=prepareInkStyle(current.current,selectedStroke,patch);
   if(prepared)commitEdit(prepared.strokes,selectedStroke,prepared.encoded);
 };
 const moveSelectedLayer=(move:InkLayerMove)=>{
   if(!editable||!active||gesture.current!==null||tool!=="select"||selectedStroke===null)return;
   const prepared=prepareInkLayerMove(current.current,selectedStroke,move);
   if(prepared)commitEdit(prepared.strokes,prepared.index,prepared.encoded);
 };
 const moveGroupLayer=(move:InkLayerMove)=>{
   if(!editable||!active||gesture.current!==null||tool!=="select"||selectedGroup===null)return;
   const prepared=prepareInkGroupLayerMove(current.current,selectedGroup,move);
   if(prepared&&commitEdit(prepared.strokes,null,prepared.encoded))setSelectedGroup(prepared.indices);
 };
 const copySelection=()=>{
   if(!editable||!active||gesture.current!==null||tool!=="select")return;
   const indices=selectedGroup??(selectedStroke===null?[]:[selectedStroke]);
   let count=0;
   try{count=copyWaveInk(serializeInk(current.current),indices);}catch{/* preserve prior clipboard */}
   setClipboardMessage(count?"Линий скопировано: "+count:"Выберите линии для копирования");
 };
 const pasteSelection=()=>{
   if(!editable||!active||gesture.current!==null||tool!=="select")return;
   // Use accepted parent data so corrupt legacy ink cannot be overwritten.
   const encoded=pasteWaveInk(lastEmitted.current??value);
   if(encoded===null){setClipboardMessage("Нет скопированных линий, повреждён рисунок или превышен предел");return;}
   const next=parseInk(encoded),count=current.current.length;
   if(next.length<=count){setClipboardMessage("Не удалось вставить линии");return;}
   // Never replace the live prefix if the parent changed before this action.
   if(JSON.stringify(next.slice(0,count))!==JSON.stringify(current.current)){
    setClipboardMessage("Рисунок изменился, повторите вставку");return;
   }
   if(commitEdit(next,null,encoded)){
    setSelectedGroup(next.slice(count).map((_,i)=>count+i));
    setClipboardMessage("Линий вставлено: "+(next.length-count));
   }else setClipboardMessage("Не удалось сохранить вставленные линии");
 };
 const chooseInkTool=(next:InkTool)=>{
   if(gesture.current!==null)return;
   setTool(next);
   if(next!=="select")setSelectedStroke(null);
   if(next!=="select")setSelectedGroup(null);
 };
 const selectAdjacentStroke=(direction:-1|1)=>{
   if(!editable||!active||gesture.current!==null||tool!=="select"||selectedGroup!==null)return;
   const count=current.current.length;
   if(!count){setSelectedStroke(null);return;}
   setSelectedStroke(previous=>previous===null?(direction===1?0:count-1):(previous+direction+count)%count);
 };
 const selectedStyle=tool==="select"&&selectedStroke!==null?strokes[selectedStroke]:undefined;
 const groupEmpty=selectedGroup!==null&&selectedGroup.length===0;
 const selectedGroupStyle=selectedGroup===null?null:commonInkStyle(strokes,selectedGroup);
 const shownColor=selectedGroup!==null?selectedGroupStyle?.color:selectedStyle?.color??color;
 const shownSize=selectedGroup!==null?selectedGroupStyle?.width??"":selectedStyle?.width??size;
 const groupStyle=(patch:{color?:string;width?:number})=>{
  if(!editable||!active||gesture.current!==null||selectedGroup===null)return;
  const prepared=prepareInkGroupStyle(current.current,selectedGroup,patch);
  if(prepared)commitEdit(prepared.strokes,null,prepared.encoded);
 };
 const clear=()=>{
   if(!editable||!active||gesture.current!==null||current.current.length===0)return;
   if(commitEdit([],null))setSelectedGroup(selectedGroup===null?null:[]);
 };
 const undo=()=>{
   if(!editable||!active||gesture.current!==null||!past.current.length)return;
   const previous=past.current[past.current.length-1];
   if(!publish(previous))return;
   past.current=past.current.slice(0,-1);
   future.current=[...future.current.slice(-29),current.current];
   replace(previous);setSelectedStroke(null);setSelectedGroup(null);setHistoryVersion(v=>v+1);
 };
 const redo=()=>{
   if(!editable||!active||gesture.current!==null||!future.current.length)return;
   const next=future.current[future.current.length-1];
   if(!publish(next))return;
   future.current=future.current.slice(0,-1);
   past.current=[...past.current.slice(-29),current.current];
   replace(next);setSelectedStroke(null);setSelectedGroup(null);setHistoryVersion(v=>v+1);
 };
 return <div className="relative w-full">
   <div className={surfaceClassName} style={surfaceStyle}>
   {surface}
   {!sourceValid&&<div role="alert" className="absolute left-2 right-2 top-2 z-10 rounded-lg bg-destructive px-3 py-2 text-xs text-destructive-foreground">
     Данные рисунка повреждены. Редактирование отключено, исходные данные сохранены.
   </div>}
   {saveError&&sourceValid&&<div role="alert" className="absolute left-2 right-2 top-2 z-10 rounded-lg bg-destructive px-3 py-2 text-xs text-destructive-foreground">
     Изменение не сохранено. Исходный рисунок и история отмены сохранены.
   </div>}
   <svg ref={canvasRef} role="img" aria-label="Рисунок" viewBox="0 0 1000 1000" preserveAspectRatio="none"
     className={`absolute inset-0 h-full w-full ${editable&&active&&sourceValid?"touch-none cursor-crosshair":"pointer-events-none"}`}
     onPointerDown={start} onPointerMove={move} onPointerUp={stop}
     onPointerCancel={cancel} onLostPointerCapture={cancel}>
     {strokes.map((stroke,i)=><InkStrokeView key={i} stroke={stroke} selected={selectedStroke===i||!!selectedGroup?.includes(i)}/>)}
   </svg>
   </div>
   {editable&&active&&sourceValid&&<div aria-label="Инструменты рисунка" className="mt-2 flex max-h-[min(40dvh,240px)] flex-wrap items-center gap-1 overflow-y-auto rounded-xl border border-border bg-card/95 p-2 shadow-lg">
     {(["select","pen","marker","line","arrow","rectangle","ellipse","eraser"] as const).map(item=><button key={item} type="button" aria-pressed={tool===item}
       className={`rounded-lg px-2 py-1 text-xs ${tool===item?"bg-primary text-primary-foreground":"bg-secondary"}`}
       onClick={()=>chooseInkTool(item)}>{item==="select"?"Выбрать":item==="pen"?"Ручка":item==="marker"?"Маркер":item==="line"?"Прямая":item==="arrow"?"Стрелка":item==="rectangle"?"Прямоугольник":item==="ellipse"?"Овал":"Ластик"}</button>)}
     <button type="button" aria-label="Отразить линии горизонтально" title="Отразить линии, не фотографию"
       disabled={strokes.length===0||groupEmpty} onClick={()=>transformAll("flip-x")}
       className="rounded-lg border px-2 py-1 text-xs disabled:opacity-40">⇔</button>
     <button type="button" aria-label="Отразить линии вертикально" title="Отразить линии, не фотографию"
       disabled={strokes.length===0||groupEmpty} onClick={()=>transformAll("flip-y")}
       className="rounded-lg border px-2 py-1 text-xs disabled:opacity-40">⇕</button>
     <button type="button" aria-label="Повернуть линии на 90 градусов" title="Повернуть только линии"
       disabled={strokes.length===0||groupEmpty} onClick={()=>transformAll("rotate-cw")}
       className="rounded-lg border px-2 py-1 text-xs disabled:opacity-40">⟳ 90°</button>
     <button type="button" aria-label="Повернуть линии на 90 градусов против часовой стрелки"
       title="Повернуть нарисованные линии влево с возможностью отмены"
       disabled={strokes.length===0||groupEmpty} onClick={()=>transformAll("rotate-ccw")}
       className="rounded-lg border px-2 py-1 text-xs disabled:opacity-40">⟲ 90°</button>
     <div role="group" aria-label="Масштаб линий" className="flex items-center gap-1">
       <button type="button" aria-label="Уменьшить линии рисунка" disabled={!strokes.length||groupEmpty} onClick={()=>scaleInk(.8)} className="rounded-lg border px-2 py-1 text-xs disabled:opacity-40">−20%</button>
       <button type="button" aria-label="Увеличить линии рисунка" disabled={!strokes.length||groupEmpty} onClick={()=>scaleInk(1.25)} className="rounded-lg border px-2 py-1 text-xs disabled:opacity-40">+25%</button>
     </div>
     <div role="group" aria-label="Передвинуть линии рисунка" className="flex items-center gap-1">
       {([
         {dx:0,dy:-20,label:"Сдвинуть линии вверх",text:"↑"},
         {dx:0,dy:20,label:"Сдвинуть линии вниз",text:"↓"},
         {dx:-20,dy:0,label:"Сдвинуть линии влево",text:"←"},
         {dx:20,dy:0,label:"Сдвинуть линии вправо",text:"→"},
       ] as const).map(option=><button key={option.label} type="button"
         aria-label={option.label} title="Переместить весь рисунок, не изображение"
         disabled={!strokes.length||groupEmpty} onClick={()=>nudgeInk(option.dx,option.dy)}
         className="rounded-lg border px-2 py-1 text-xs disabled:opacity-40">{option.text}</button>)}
     </div>
     <button type="button" aria-label={selectedGroup!==null?"Удалить выбранные линии":selectedStroke===null?"Удалить последний штрих":"Удалить выбранный штрих"}
       title={selectedGroup!==null?"Удалить выбранную группу с возможностью отмены":selectedStroke===null?"Удалить один последний штрих с возможностью отмены":"Удалить выбранный штрих с возможностью отмены"}
       disabled={!strokes.length||groupEmpty} onClick={removeLastStroke}
       className="rounded-lg border px-2 py-1 text-xs disabled:opacity-40">{selectedGroup!==null?"Удалить группу":selectedStroke===null?"− штрих":"Удалить выбранное"}</button>
     <button type="button" aria-label={selectedGroup!==null?"Дублировать выбранные линии":selectedStroke===null?"Повторить последний штрих":"Дублировать выбранный штрих"}
       title={selectedStroke===null?"Продублировать последнюю линию, можно отменить":"Создать независимую копию выбранного штриха"}
       disabled={strokes.length===0||groupEmpty||strokes.length+(selectedGroup?.length??1)>120}
       onClick={repeatLastStroke}
       className="rounded-lg border px-2 py-1 text-xs disabled:opacity-40">{selectedGroup!==null?"Дублировать группу":selectedStroke===null?"Повторить штрих":"Дублировать выбранное"}</button>
     {tool==="select"&&strokes.length>0&&<div role="group" aria-label="Выбор нескольких линий" className="flex flex-wrap items-center gap-1">
       <button type="button" aria-pressed={selectedGroup!==null} className="rounded-lg border px-2 py-1 text-xs"
         onClick={()=>{
          if(gesture.current!==null)return;
          if(selectedGroup===null){setSelectedGroup(selectedStroke===null?[]:[selectedStroke]);setSelectedStroke(null);}
          else{setSelectedStroke(selectedGroup.length===1&&selectedGroup[0]<current.current.length?selectedGroup[0]:null);setSelectedGroup(null);}
         }}>
         {selectedGroup===null?"Выбрать несколько":"Одиночный выбор"}</button>
       {selectedGroup!==null&&<>
         <span aria-live="polite" className="text-xs">Выбрано: {selectedGroup.length}</span>
         <button type="button" className="rounded-lg border px-2 py-1 text-xs" onClick={()=>{if(gesture.current===null)setSelectedGroup(current.current.map((_,i)=>i));}}>Все линии</button>
         <button type="button" className="rounded-lg border px-2 py-1 text-xs" onClick={()=>{if(gesture.current===null)setSelectedGroup([]);}}>Снять выбор</button>
         <button type="button" aria-label="Инвертировать выбор линий" disabled={!strokes.length}
           className="rounded-lg border px-2 py-1 text-xs disabled:opacity-40" onClick={()=>{
            if(gesture.current!==null)return;
            const next=invertInkSelection(current.current.length,selectedGroup);
            if(next!==null)setSelectedGroup(next);
           }}>Инвертировать выбор</button>
         <label className="flex items-center gap-1 text-xs">Выбор по слоям
           <select aria-label="Добавить или снять выбор отдельного слоя" value="" disabled={!strokes.length}
             className="max-w-full rounded-lg border bg-background p-1"
             onChange={event=>{
              if(gesture.current!==null||!event.currentTarget.value)return;
              const index=Number(event.currentTarget.value)-1;
              const next=toggleInkSelection(current.current.length,selectedGroup,index);
              if(next!==null)setSelectedGroup(next);
             }}>
             <option value="">Выберите слой</option>
             {strokes.map((_,index)=><option key={index} value={index+1}>{selectedGroup.includes(index)?"✓ ":""}Линия {index+1}</option>)}
           </select>
         </label>
         <span className="text-xs text-muted-foreground">Касание — выбор, перетаскивание — движение группы</span>
         {([{move:"back",label:"Группу на задний план",text:"⇤"},{move:"backward",label:"Группу на слой назад",text:"←"},
            {move:"forward",label:"Группу на слой вперёд",text:"→"},{move:"front",label:"Группу на передний план",text:"⇥"}] as const).map(option=>
           <button key={option.move} type="button" aria-label={option.label} title={option.label}
             disabled={groupEmpty||selectedGroup.length===strokes.length}
             onClick={()=>moveGroupLayer(option.move)} className="rounded-lg border px-2 py-1 text-xs disabled:opacity-40">{option.text}</button>)}
       </>}
     </div>}
     {tool==="select"&&selectedGroup===null&&strokes.length>0&&<div role="group" aria-label="Слои рисунка" className="flex flex-wrap items-center gap-1">
       <button type="button" aria-label="Выбрать предыдущий штрих" onClick={()=>selectAdjacentStroke(-1)}
         className="rounded-lg border px-2 py-1 text-xs">‹</button>
       <span aria-live="polite" className="text-xs">{selectedStroke===null?"Не выбран":(selectedStroke+1)+" / "+strokes.length}</span>
       <button type="button" aria-label="Выбрать следующий штрих" onClick={()=>selectAdjacentStroke(1)}
         className="rounded-lg border px-2 py-1 text-xs">›</button>
       {([{move:"back",label:"На задний план",text:"⇤"},{move:"backward",label:"На слой назад",text:"←"},
          {move:"forward",label:"На слой вперёд",text:"→"},{move:"front",label:"На передний план",text:"⇥"}] as const).map(option=>
         <button key={option.move} type="button" aria-label={option.label} title={option.label}
           disabled={selectedStroke===null||(option.move==="back"||option.move==="backward"?selectedStroke===0:selectedStroke===strokes.length-1)}
           onClick={()=>moveSelectedLayer(option.move)} className="rounded-lg border px-2 py-1 text-xs disabled:opacity-40">{option.text}</button>)}
     </div>}
     {tool==="select"&&<div role="group" aria-label="Копирование выбранных линий" className="flex flex-wrap items-center gap-1">
       <button type="button" disabled={selectedGroup!==null?groupEmpty:selectedStroke===null}
         onClick={copySelection} className="rounded-lg border px-2 py-1 text-xs disabled:opacity-40">Копировать выбранное</button>
       <button type="button" onClick={pasteSelection} className="rounded-lg border px-2 py-1 text-xs">Вставить линии</button>
       {clipboardMessage&&<span role="status" className="text-xs text-muted-foreground">{clipboardMessage}</span>}
     </div>}
     <button type="button" aria-label="Очистить рисунок" title="Очистить рисунок (можно отменить)"
       disabled={strokes.length===0} onClick={clear}
       className="rounded-lg border px-2 py-1 text-xs disabled:opacity-40">Очистить</button>
     <button type="button" aria-label="Отменить штрих" title="Отменить штрих" disabled={!past.current.length}
       onClick={undo} className="rounded-lg border px-2 py-1 text-xs disabled:opacity-40">↶</button>
     <button type="button" aria-label="Вернуть штрих" title="Вернуть штрих" disabled={!future.current.length}
       onClick={redo} className="rounded-lg border px-2 py-1 text-xs disabled:opacity-40">↷</button>
     {tool!=="eraser"&&(tool!=="select"||selectedStyle||(selectedGroup!==null&&!groupEmpty))&&<>
       <div className="flex flex-wrap items-center gap-1" aria-label="Цвет пера">
         {(["#161b22","#e11d48","#2563eb","#16a34a","#f8fafc","#f59e0b","#7c3aed","#0d9488","#ca8a04","#64748b","#f97316","#be185d"] as const).map(ink=>
           <button key={ink} type="button" aria-label={"Цвет "+ink} aria-pressed={shownColor===ink}
             onClick={()=>selectedGroup!==null?groupStyle({color:ink}):selectedStyle?changeSelectedStyle({color:ink}):setColor(ink)} className="h-6 w-6 rounded-full border-2"
             style={{backgroundColor:ink,borderColor:shownColor===ink?"#64748b":"transparent"}}/>)}
       </div>
       <select aria-label={selectedGroup!==null?"Толщина выбранных линий":selectedStyle?"Толщина выбранной линии":"Толщина линии"} value={shownSize}
         onChange={e=>selectedGroup!==null?groupStyle({width:Number(e.target.value)}):selectedStyle?changeSelectedStyle({width:Number(e.target.value)}):setSize(Number(e.target.value))}
         className="rounded-lg bg-secondary px-1 py-1 text-xs">{selectedGroup!==null&&<option value="" disabled>Разная толщина</option>}{Array.from(new Set([1,2,4,8,14,24,28,typeof shownSize==="number"?shownSize:size])).sort((a,b)=>a-b).map(v=><option value={v} key={v}>{v}px</option>)}</select>
     </>}
     {tool==="eraser"&&<label className="flex items-center gap-1 text-xs">
       <span>Размер ластика</span>
       <select aria-label="Размер ластика" value={eraserRadius}
         onChange={event=>setEraserRadius(Number(event.target.value))}
         className="rounded-lg bg-secondary px-1 py-1 text-xs">
         {[8,16,28,40].map(value=><option key={value} value={value}>{value}</option>)}
       </select>
     </label>}
   </div>}
 </div>;
}
