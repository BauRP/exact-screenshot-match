/** Offline vector ink with bounded markup, no server, base64 or binary files. */
export type InkPoint=[number,number];
export type InkStroke={tool:"pen"|"marker"|"line"|"arrow"|"rectangle"|"ellipse";color:string;width:number;points:InkPoint[]};
/** Long freehand strokes must not silently stop at the 500-point storage
 * limit. Sample older points while preserving both ends and each new point. */
export function appendInkPoint(points:readonly InkPoint[],point:InkPoint):InkPoint[]{
 if(points.length<500)return [...points,point];
 const compact:InkPoint[]=[];
 for(let i=0;i<points.length;i++){
  if(i===0||i===points.length-1||i%2===0)compact.push(points[i]);
 }
 return [...compact,point];
}
/** 32-segment closed vector ellipse: compatible with ink eraser, undo and export. */
export function ellipseInkPoints(from:InkPoint,to:InkPoint):InkPoint[]{
 const cx=(from[0]+to[0])/2,cy=(from[1]+to[1])/2;
 const rx=Math.abs(to[0]-from[0])/2,ry=Math.abs(to[1]-from[1])/2;
 const pts:InkPoint[]=[];
 for(let i=0;i<=32;i++){
  const theta=2*Math.PI*i/32;
  pts.push([Math.round(cx+rx*Math.cos(theta)),Math.round(cy+ry*Math.sin(theta))]);
 }
 pts[32]=pts[0];
 return pts;
}
/** A vector arrow is saved as one stroke, so eraser, rotation, sharing
 * and Undo work exactly like a regular line. Repeating the tip prevents
 * a diagonal line joining the two arrowhead wings. */
export function arrowInkPoints(from:InkPoint,to:InkPoint):InkPoint[]{
 const dx=to[0]-from[0],dy=to[1]-from[1],distance=Math.hypot(dx,dy);
 if(!distance)return [from,to,to,to,to];
 const ux=dx/distance,uy=dy/distance,head=Math.min(80,distance*0.3);
 const wing=(sign:number):InkPoint=>[
  Math.round(Math.max(0,Math.min(1000,to[0]-head*ux+sign*head*0.55*uy))),
  Math.round(Math.max(0,Math.min(1000,to[1]-head*uy-sign*head*0.55*ux)))
 ];
 return [from,to,wing(1),to,wing(-1)];
}
const COLORS=new Set(["#161b22","#e11d48","#2563eb","#16a34a","#f8fafc","#f59e0b","#7c3aed","#0d9488","#ca8a04","#64748b","#f97316","#be185d"]);
export function parseInk(encoded:unknown):InkStroke[]{
 if(typeof encoded!=="string"||encoded.length>120000)return [];
 let parsed:unknown;
 try{parsed=JSON.parse(encoded);}catch{return [];}
 if(!Array.isArray(parsed)||parsed.length>120)return [];
 const result:InkStroke[]=[];
 for(const raw of parsed){
  if(!raw||typeof raw!=="object")return [];
  const item=raw as Record<string,unknown>;
  if(item.tool!=="pen"&&item.tool!=="marker"&&item.tool!=="line"&&item.tool!=="arrow"&&item.tool!=="rectangle"&&item.tool!=="ellipse")return [];
  if(typeof item.color!=="string"||!COLORS.has(item.color))return [];
  if(typeof item.width!=="number"||!Number.isFinite(item.width)||item.width<1||item.width>28)return [];
  if(!Array.isArray(item.points)||item.points.length===0||item.points.length>500||
     (item.tool==="line"&&item.points.length!==2)||
     (item.tool==="arrow"&&item.points.length!==5)||
     (item.tool==="rectangle"&&item.points.length!==5)||
     (item.tool==="ellipse"&&item.points.length!==33))return [];
  const points:InkPoint[]=[];
  for(const p of item.points){
   if(!Array.isArray(p)||p.length!==2||p.some(n=>typeof n!=="number"||!Number.isFinite(n)||n<0||n>1000))return [];
   points.push([p[0],p[1]]);
  }
  result.push({tool:item.tool,color:item.color,width:item.width,points});
 }
 return result;
}
/** Distinguish a valid empty drawing from an unreadable payload. Never
 * silently replace a damaged drawing or photo annotation with new strokes. */
export function isValidInkEncoding(encoded:unknown):boolean{
 return typeof encoded==="string"&&encoded.length<=120000&&
   (/^[\x20\t\r\n]*\[[\x20\t\r\n]*\][\x20\t\r\n]*$/.test(encoded)||parseInk(encoded).length>0);
}
/** A missing legacy attribute means an empty drawing. A present but
 * invalid value must survive opening/saving unchanged; the canvas refuses
 * to edit it. HTML serialization escapes the attribute as ordinary text. */
export function storedInkEncoding(value:unknown):string{
 return value===null||value===undefined?"[]":String(value);
}
export function serializeInk(strokes:InkStroke[]):string{
 if(strokes.length>120)throw Error("Достигнут предел линий в рисунке");
 const text=JSON.stringify(strokes);
 if(text.length>120000||parseInk(text).length!==strokes.length)throw Error("Рисунок слишком большой или повреждён");
 return text;
}
/** Duplicate the last stroke for both drawings and photo annotations.
 * Safe no-op at the 120 stroke / 120 KB limits, with independent point
 * arrays for future erasing and editing. The original ink is never mutated. */
export function duplicateInkStrokeAt(strokes:readonly InkStroke[],index:number):InkStroke[]|null{
 if(!Number.isInteger(index)||index<0||index>=strokes.length||strokes.length>=120)return null;
 const original=strokes[index];
 const xs=original.points.map(p=>p[0]),ys=original.points.map(p=>p[1]);
 const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
 const dx=maxX<=988?12:minX>=12?-12:0;
 const dy=maxY<=988?12:minY>=12?-12:0;
 const copy:InkStroke={...original,points:original.points.map(([x,y]):InkPoint=>[x+dx,y+dy])};
 const result=[...strokes,copy];
 try{serializeInk(result);return result;}catch{return null;}
}
export function duplicateLastInkStroke(strokes:readonly InkStroke[]):InkStroke[]|null{
 return duplicateInkStrokeAt(strokes,strokes.length-1);
}

/** Move complete ink geometry within the 1000-unit canvas without clipping
 * or distorting any line, arrow, ellipse or annotation. Clamps a shared
 * displacement for ALL points (clamping each point would deform drawings).
 * null means no safe movement; callers must not create an Undo entry. */
export function translateInkStrokes(
 strokes:readonly InkStroke[],dx:number,dy:number
):InkStroke[]|null{
 if(!strokes.length||!Number.isSafeInteger(dx)||!Number.isSafeInteger(dy)||
    (dx===0&&dy===0))return null;
 let minX=1000,maxX=0,minY=1000,maxY=0;
 for(const stroke of strokes)for(const [x,y] of stroke.points){
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>1000||y<0||y>1000)return null;
  minX=Math.min(minX,x);maxX=Math.max(maxX,x);
  minY=Math.min(minY,y);maxY=Math.max(maxY,y);
 }
 const shiftX=Math.max(-minX,Math.min(1000-maxX,dx));
 const shiftY=Math.max(-minY,Math.min(1000-maxY,dy));
 if(!shiftX&&!shiftY)return null;
 return strokes.map(stroke=>({...stroke,points:stroke.points.map(([x,y]):InkPoint=>[x+shiftX,y+shiftY])}));
}

/** Reversible transformations of vector ink, never touching image files.
 * Fresh coordinate arrays preserve hit-test caching and undo correctness. */
export type InkTransform="flip-x"|"flip-y"|"rotate-cw"|"rotate-ccw";
export function transformInkStrokes(strokes:readonly InkStroke[],op:InkTransform):InkStroke[]{
 return strokes.map(stroke=>({...stroke,points:stroke.points.map(([x,y]):InkPoint=>
  op==="flip-x"?[1000-x,y]:op==="flip-y"?[x,1000-y]:op==="rotate-ccw"?[y,1000-x]:[1000-y,x]
 )}));
}
/** Prepare and serialize a transform before callers touch live state or Undo/Redo.
 * A null result means the selected stroke(s) or final encoded drawing is invalid. */
export function prepareInkTransform(
 strokes:readonly InkStroke[],op:InkTransform,selectedIndices?:readonly number[],aroundSelection=false
):{strokes:InkStroke[];encoded:string}|null{
 if(!strokes.length||!["flip-x","flip-y","rotate-cw","rotate-ccw"].includes(op))return null;
 const selected=selectedIndices===undefined?null:new Set(selectedIndices);
 if(selected&&(!selected.size||selected.size!==selectedIndices!.length||[...selected].some(index=>
   !Number.isInteger(index)||index<0||index>=strokes.length)))return null;
 // An individual selection should turn in place, not jump to the other
 // side of the sheet. The established whole-canvas transform is unchanged.
 let pivot:InkPoint|null=null;
 if(aroundSelection&&selected){
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  for(const index of selected)for(const [x,y] of strokes[index].points){
   if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>1000||y<0||y>1000)return null;
   minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
  }
  if(!Number.isFinite(minX)||!Number.isFinite(minY))return null;
  pivot=[(minX+maxX)/2,(minY+maxY)/2];
 }
 const next=strokes.map((stroke,index)=>{
  if(selected&&!selected.has(index))return stroke;
  if(!pivot)return transformInkStrokes([stroke],op)[0];
  const [cx,cy]=pivot;
  return {...stroke,points:stroke.points.map(([x,y]):InkPoint=>
   op==="flip-x"?[2*cx-x,y]:op==="flip-y"?[x,2*cy-y]:
   op==="rotate-cw"?[cx-(y-cy),cy+(x-cx)]:[cx+(y-cy),cy-(x-cx)]
  )};
 });
 // Refuse an out-of-bounds rotation atomically; never clip the annotation.
 if(pivot&&next.some((stroke,index)=>selected!.has(index)&&stroke.points.some(([x,y])=>!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>1000||y<0||y>1000)))return null;
 try{
  const encoded=serializeInk(next);
  if(encoded===serializeInk([...strokes]))return null;
  return {strokes:next,encoded};
 }catch{return null;}
}
/** Hit-test a whole line segment; the previous point-only eraser missed long strokes. */
function segmentDistance(p:InkPoint,a:InkPoint,b:InkPoint):number{
 const dx=b[0]-a[0],dy=b[1]-a[1],squared=dx*dx+dy*dy;
 if(squared===0)return Math.hypot(p[0]-a[0],p[1]-a[1]);
 const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/squared));
 return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dy*t);
}
/** Immutable ink objects remain stable across pointer moves. Cache only their
 * geometry so fast eraser swipes on drawings with 120 x 500 points do not scan
 * 60,000 line segments for each irrelevant pointer event.
 * The editor always creates new stroke objects when points change. */
type InkBounds={points:InkPoint[];minX:number;maxX:number;minY:number;maxY:number};
const inkBoundsCache=new WeakMap<InkStroke,InkBounds>();
function inkBounds(stroke:InkStroke):InkBounds{
 const found=inkBoundsCache.get(stroke);
 if(found?.points===stroke.points)return found;
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 for(const [x,y] of stroke.points){
  minX=Math.min(minX,x);maxX=Math.max(maxX,x);
  minY=Math.min(minY,y);maxY=Math.max(maxY,y);
 }
 const bounds={points:stroke.points,minX,maxX,minY,maxY};
 inkBoundsCache.set(stroke,bounds);
 return bounds;
}
function boundsTouches(b:InkBounds,minX:number,maxX:number,minY:number,maxY:number,margin:number):boolean{
 return b.maxX+margin>=minX&&b.minX-margin<=maxX&&
  b.maxY+margin>=minY&&b.minY-margin<=maxY;
}
export function inkStrokeAt(strokes:InkStroke[],point:InkPoint,radius=22):number{
 for(let i=strokes.length-1;i>=0;i--){
  const stroke=strokes[i],points=stroke.points;
  const threshold=radius+stroke.width/2;
  if(!boundsTouches(inkBounds(stroke),point[0],point[0],point[1],point[1],threshold))continue;
  if(points.length===1&&Math.hypot(point[0]-points[0][0],point[1]-points[0][1])<=threshold)return i;
  for(let j=1;j<points.length;j++){
   if(segmentDistance(point,points[j-1],points[j])<=threshold)return i;
  }
 }
 return -1;
}

/** Continuous eraser path hit-test: quick pen/finger movement cannot skip
 * strokes in between pointer events. Works for drawing and photo annotations. */
function segmentCrosses(a:InkPoint,b:InkPoint,c:InkPoint,d:InkPoint):boolean {
 const cross=(p:InkPoint,q:InkPoint,z:InkPoint)=>(q[0]-p[0])*(z[1]-p[1])-(q[1]-p[1])*(z[0]-p[0]);
 const x=cross(a,b,c),y=cross(a,b,d),u=cross(c,d,a),v=cross(c,d,b);
 // Collinear but distant segments do not intersect.
 if(x===0&&y===0&&u===0&&v===0){
  return Math.max(Math.min(a[0],b[0]),Math.min(c[0],d[0]))<=Math.min(Math.max(a[0],b[0]),Math.max(c[0],d[0]))&&
    Math.max(Math.min(a[1],b[1]),Math.min(c[1],d[1]))<=Math.min(Math.max(a[1],b[1]),Math.max(c[1],d[1]));
 }
 return ((x>=0&&y<=0)||(x<=0&&y>=0))&&((u>=0&&v<=0)||(u<=0&&v>=0));
}
/** All strokes hit by a continuous eraser movement. A single fast swipe
 * must remove EVERY crossing stroke, not just the topmost one. */
export function inkStrokeIndicesAlong(strokes:InkStroke[],from:InkPoint,to:InkPoint,radius=22):number[]{
 const hits:number[]=[];
 const minX=Math.min(from[0],to[0]),maxX=Math.max(from[0],to[0]);
 const minY=Math.min(from[1],to[1]),maxY=Math.max(from[1],to[1]);
 for(let i=0;i<strokes.length;i++){
  const stroke=strokes[i],points=stroke.points,threshold=radius+stroke.width/2;
  if(!boundsTouches(inkBounds(stroke),minX,maxX,minY,maxY,threshold))continue;
  if(points.length===1){
   if(segmentDistance(points[0],from,to)<=threshold)hits.push(i);
   continue;
  }
  for(let j=1;j<points.length;j++){
   const a=points[j-1],c=points[j];
   if(segmentCrosses(from,to,a,c)||
      segmentDistance(a,from,to)<=threshold||
      segmentDistance(c,from,to)<=threshold||
      segmentDistance(from,a,c)<=threshold||
      segmentDistance(to,a,c)<=threshold){
     hits.push(i);break;
   }
  }
 }
 return hits;
}
/** Keep the previous topmost-hit API for callers and older saved drawings. */
export function inkStrokeAlong(strokes:InkStroke[],from:InkPoint,to:InkPoint,radius=22):number{
 const hits=inkStrokeIndicesAlong(strokes,from,to,radius);
 return hits.length?hits[hits.length-1]:-1;
}
/** Render saved vector strokes with the same non-uniform SVG viewBox scaling
 * as the editor. Photos and notebook drawings are often not square: scaling
 * only the coordinates but not the pen thickness distorts PNG/PDF exports.
 * save/restore isolates the transformation from any following export item. */
export function paintInk(ctx:CanvasRenderingContext2D,encoded:string,x:number,y:number,width:number,height:number):void{
 if(![x,y,width,height].every(Number.isFinite)||width<=0||height<=0)return;
 const strokes=parseInk(encoded);
 if(!strokes.length)return;
 ctx.save();
 ctx.translate(x,y);
 ctx.scale(width/1000,height/1000);
 ctx.beginPath();ctx.rect(0,0,1000,1000);ctx.clip();
 for(const stroke of strokes){
  const points=stroke.points;
  ctx.beginPath();
  ctx.strokeStyle=stroke.color;
  ctx.fillStyle=stroke.color;
  ctx.lineCap="round";ctx.lineJoin="round";
  ctx.lineWidth=stroke.width;
  ctx.globalAlpha=stroke.tool==="marker"?0.4:1;
  for(let i=0;i<points.length;i++){
   const [px,py]=points[i];
   if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
  }
  if(points.length===1){
   ctx.arc(points[0][0],points[0][1],stroke.width/2,0,Math.PI*2);
   ctx.fill();
  }else ctx.stroke();
 }
 ctx.restore();
}

/** Move one stroke relative to the original gesture position. */
export function moveInkStrokeAt(strokes:readonly InkStroke[],index:number,dx:number,dy:number):InkStroke[]|null{
 if(!Number.isSafeInteger(index)||index<0||index>=strokes.length)return null;
 const moved=translateInkStrokes([strokes[index]],dx,dy);
 if(!moved)return null;
 return strokes.map((stroke,i)=>i===index?moved[0]:stroke);
}
/** Restyle a selected stroke and validate serialization before committing. */
export function prepareInkStyle(strokes:readonly InkStroke[],index:number,patch:{color?:string;width?:number}):{strokes:InkStroke[];encoded:string}|null{
 if(!Number.isSafeInteger(index)||index<0||index>=strokes.length)return null;
 const current=strokes[index],color=patch.color??current.color,width=patch.width??current.width;
 if(!COLORS.has(color)||!Number.isFinite(width)||width<1||width>28||
    (color===current.color&&width===current.width))return null;
 const next=strokes.map((stroke,i)=>i===index?{...stroke,color,width}:stroke);
 try{return {strokes:next,encoded:serializeInk(next)};}catch{return null;}
}

/** Change the paint order without changing geometry, color or attachment data.
 * The last stroke is painted on top, including in exports and hit-testing. */
export type InkLayerMove="front"|"back"|"forward"|"backward";
export function prepareInkLayerMove(strokes:readonly InkStroke[],index:number,move:InkLayerMove):{strokes:InkStroke[];encoded:string;index:number}|null{
 if(!Number.isSafeInteger(index)||index<0||index>=strokes.length)return null;
 const target=move==="front"?strokes.length-1:move==="back"?0:move==="forward"?index+1:move==="backward"?index-1:-1;
 if(target<0||target>=strokes.length||target===index)return null;
 const next=[...strokes];
 const [selected]=next.splice(index,1);
 next.splice(target,0,selected);
 try{return {strokes:next,encoded:serializeInk(next),index:target};}catch{return null;}
}

/** Uniform geometric scaling around the bounds of selected strokes.
 * Reject overflow rather than clipping/warping individual points. Existing
 * thickness and colors stay unchanged. Serialization is checked first. */
export function prepareInkScale(strokes:readonly InkStroke[],factor:number,selectedIndex?:number):{strokes:InkStroke[];encoded:string}|null{
 if(!strokes.length||!Number.isFinite(factor)||factor<0.5||factor>2||factor===1||
  (selectedIndex!==undefined&&(!Number.isSafeInteger(selectedIndex)||selectedIndex<0||selectedIndex>=strokes.length)))return null;
 const chosen=selectedIndex===undefined?strokes:[strokes[selectedIndex]];
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 for(const stroke of chosen)for(const [x,y] of stroke.points){
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>1000||y<0||y>1000)return null;
  minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
 }
 if(!Number.isFinite(minX)||!Number.isFinite(minY))return null;
 const cx=(minX+maxX)/2,cy=(minY+maxY)/2;
 if(cx+(minX-cx)*factor<0||cx+(maxX-cx)*factor>1000||cy+(minY-cy)*factor<0||cy+(maxY-cy)*factor>1000)return null;
 let changed=false;
 const next=strokes.map((stroke,index)=>{
  if(selectedIndex!==undefined&&index!==selectedIndex)return stroke;
  const points=stroke.points.map(([x,y]):InkPoint=>{
   // Preserve sub-pixel geometry even when the original points are
   // integers. Rounding each point to a whole unit changes the centre
   // and can collapse short strokes on repeated shrink/enlarge cycles.
   const sx=cx+(x-cx)*factor,sy=cy+(y-cy)*factor;
   // Bound floating-point serialization noise to a millionth of a
   // normalized canvas unit; an unchanged coordinate stays exact.
   const nx=sx===x?x:Math.round(sx*1e6)/1e6;
   const ny=sy===y?y:Math.round(sy*1e6)/1e6;
   if(nx!==x||ny!==y)changed=true;
   return [nx,ny];
  });
  return {...stroke,points};
 });
 if(!changed)return null;
 try{return {strokes:next,encoded:serializeInk(next)};}catch{return null;}
}


/** A group is a selection of original stroke indices, never a new saved
 * object. Every group operation either commits the full result or nothing. */
function inkGroupIndices(strokes:readonly InkStroke[],indices:readonly number[]):number[]|null{
 if(!indices.length||indices.length>strokes.length)return null;
 const sorted=[...new Set(indices)].sort((a,b)=>a-b);
 return sorted.length===indices.length&&sorted.every(i=>Number.isSafeInteger(i)&&i>=0&&i<strokes.length)?sorted:null;
}
/** A group shows a common color or thickness only when every selected stroke agrees. */
export function commonInkStyle(strokes:readonly InkStroke[],indices:readonly number[]):{color:string|null;width:number|null}|null{
 const selected=inkGroupIndices(strokes,indices);
 if(!selected)return null;
 const first=strokes[selected[0]];
 return {color:selected.every(i=>strokes[i].color===first.color)?first.color:null,
  width:selected.every(i=>strokes[i].width===first.width)?first.width:null};
}
/** Geometry-only preview; serialize once at the end of a pointer gesture. */
export function moveInkGroupAt(strokes:readonly InkStroke[],indices:readonly number[],dx:number,dy:number):InkStroke[]|null{
 const selected=inkGroupIndices(strokes,indices);
 if(!selected)return null;
 const moved=translateInkStrokes(selected.map(i=>strokes[i]),dx,dy);
 if(!moved)return null;
 const next=[...strokes];
 selected.forEach((index,i)=>{next[index]=moved[i];});
 return next;
}
export function prepareInkGroupTranslation(strokes:readonly InkStroke[],indices:readonly number[],dx:number,dy:number):{strokes:InkStroke[];encoded:string}|null{
 const next=moveInkGroupAt(strokes,indices,dx,dy);
 if(!next)return null;
 try{return {strokes:next,encoded:serializeInk(next)};}catch{return null;}
}

/** Reorder a group without changing its internal paint order or the order
 * of other strokes. Return the new indices only after encoding succeeds. */
export function prepareInkGroupLayerMove(strokes:readonly InkStroke[],indices:readonly number[],move:InkLayerMove):{strokes:InkStroke[];encoded:string;indices:number[]}|null{
 const selected=inkGroupIndices(strokes,indices);
 if(!selected)return null;
 const chosen=new Set(selected);
 let order=strokes.map((_,i)=>i);
 if(move==="front"||move==="back"){
  const others=order.filter(i=>!chosen.has(i));
  order=move==="front"?[...others,...selected]:[...selected,...others];
 }else if(move==="forward"){
  for(let i=order.length-2;i>=0;i--)if(chosen.has(order[i])&&!chosen.has(order[i+1]))
   [order[i],order[i+1]]=[order[i+1],order[i]];
 }else if(move==="backward"){
  for(let i=1;i<order.length;i++)if(chosen.has(order[i])&&!chosen.has(order[i-1]))
   [order[i],order[i-1]]=[order[i-1],order[i]];
 }else return null;
 if(order.every((original,i)=>original===i))return null;
 const next=order.map(i=>strokes[i]);
 const newIndices=order.flatMap((original,i)=>chosen.has(original)?[i]:[]);
 try{return {strokes:next,encoded:serializeInk(next),indices:newIndices};}catch{return null;}
}
export function prepareInkGroupScale(strokes:readonly InkStroke[],indices:readonly number[],factor:number):{strokes:InkStroke[];encoded:string}|null{
 const selected=inkGroupIndices(strokes,indices);
 if(!selected)return null;
 const scaled=prepareInkScale(selected.map(i=>strokes[i]),factor);
 if(!scaled)return null;
 const next=[...strokes];
 selected.forEach((index,i)=>{next[index]=scaled.strokes[i];});
 try{return {strokes:next,encoded:serializeInk(next)};}catch{return null;}
}
export function prepareInkGroupDuplicate(strokes:readonly InkStroke[],indices:readonly number[]):{strokes:InkStroke[];encoded:string;indices:number[]}|null{
 const selected=inkGroupIndices(strokes,indices);
 if(!selected||strokes.length+selected.length>120)return null;
 const originals=selected.map(i=>strokes[i]);
 // All copies use the same translation, so relative geometry is preserved.
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
 for(const stroke of originals)for(const [x,y] of stroke.points){
  minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);
 }
 const dx=maxX<=988?12:minX>=12?-12:0,dy=maxY<=988?12:minY>=12?-12:0;
 const copies=originals.map(stroke=>({...stroke,points:stroke.points.map(([x,y]):InkPoint=>[x+dx,y+dy])}));
 const next=[...strokes,...copies];
 try{return {strokes:next,encoded:serializeInk(next),indices:copies.map((_,i)=>strokes.length+i)};}catch{return null;}
}
export function prepareInkGroupRemoval(strokes:readonly InkStroke[],indices:readonly number[]):{strokes:InkStroke[];encoded:string}|null{
 const selected=inkGroupIndices(strokes,indices);
 if(!selected)return null;
 const set=new Set(selected),next=strokes.filter((_,i)=>!set.has(i));
 try{return {strokes:next,encoded:serializeInk(next)};}catch{return null;}
}
export function prepareInkGroupStyle(strokes:readonly InkStroke[],indices:readonly number[],patch:{color?:string;width?:number}):{strokes:InkStroke[];encoded:string}|null{
 const selected=inkGroupIndices(strokes,indices);
 if(!selected||(patch.color!==undefined&&!COLORS.has(patch.color))||
    (patch.width!==undefined&&(!Number.isFinite(patch.width)||patch.width<1||patch.width>28)))return null;
 const set=new Set(selected);
 let changed=false;
 const next=strokes.map((stroke,i)=>{
  if(!set.has(i))return stroke;
  const color=patch.color??stroke.color,width=patch.width??stroke.width;
  if(color===stroke.color&&width===stroke.width)return stroke;
  changed=true;return {...stroke,color,width};
 });
 if(!changed)return null;
 try{return {strokes:next,encoded:serializeInk(next)};}catch{return null;}
}

/** Drawing and photo overlays share the same normalized coordinate space.
 * Refuse late pointer events after a canvas collapses or loses geometry. */
export function inkPointerPosition(x:number,y:number,rect:Pick<DOMRect,"left"|"top"|"width"|"height">):InkPoint|null{
 if(![x,y,rect.left,rect.top,rect.width,rect.height].every(Number.isFinite)||rect.width<=0||rect.height<=0)return null;
 const nx=(x-rect.left)/rect.width,ny=(y-rect.top)/rect.height;
 if(!Number.isFinite(nx)||!Number.isFinite(ny))return null;
 return [Math.round(Math.min(1,Math.max(0,nx))*1000),
         Math.round(Math.min(1,Math.max(0,ny))*1000)];
}

/** Invert only the current selection, without writing vector data.
 * Refuse stale indices rather than selecting unrelated strokes. */
export function invertInkSelection(count:number,indices:readonly number[]):number[]|null{
 if(!Number.isSafeInteger(count)||count<0||count>120||indices.length>count)return null;
 const snapshot=Array.from(indices),selected=new Set(snapshot);
 if(selected.size!==snapshot.length||snapshot.some(i=>!Number.isSafeInteger(i)||i<0||i>=count))return null;
 return Array.from({length:count},(_,i)=>i).filter(i=>!selected.has(i));
}

/** Explicit layer selection also works for strokes completely covered by
 * others. It is selection-only and never changes drawing geometry. */
export function toggleInkSelection(count:number,indices:readonly number[],index:number):number[]|null{
 if(invertInkSelection(count,indices)===null||!Number.isSafeInteger(index)||index<0||index>=count)return null;
 const selected=new Set(indices);
 if(selected.has(index))selected.delete(index);else selected.add(index);
 return [...selected].sort((a,b)=>a-b);
}
