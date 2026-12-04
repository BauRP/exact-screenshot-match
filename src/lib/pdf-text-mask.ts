import {sourceToDisplayRect} from "./pdf-page-geometry";
import {noteCaretColor,validNotePaperColor} from "./note-caret-color";
/** Shared PDF-source erase rectangle for on-screen and exported PDF.
 * This is a visual replacement, NOT privacy/security redaction of PDF text.
 */
export type TextEraseLike={xPct:number;yPct:number;widthPct:number;heightPct:number;
  eraseXPct?:number;eraseYPct?:number;eraseWidthPct?:number;eraseHeightPct?:number};
export function sourceErasePixels(overlay:TextEraseLike,pageWidth:number,pageHeight:number,pad=1){
  const x=overlay.eraseXPct??overlay.xPct,y=overlay.eraseYPct??overlay.yPct;
  const w=overlay.eraseWidthPct??overlay.widthPct,h=overlay.eraseHeightPct??overlay.heightPct;
  return {left:x/100*pageWidth-pad,top:y/100*pageHeight-pad,
    width:w/100*pageWidth+pad*2,height:h/100*pageHeight+pad*2};
}
type SampleRect={x:number;y:number;width:number;height:number};
/** Read bounded surrounding pixels once. No full-page image allocations. */
function samplePdfBackgroundPixels(canvas:HTMLCanvasElement,rect:SampleRect):number[][]|null{
  try{
    const ctx=canvas.getContext("2d",{willReadFrequently:true});
    if(!ctx)return null;
    const w=parseFloat(canvas.style.width)||canvas.clientWidth||canvas.width;
    const h=parseFloat(canvas.style.height)||canvas.clientHeight||canvas.height;
    if(w<=0||h<=0)return null;
    const sx=canvas.width/w,sy=canvas.height/h;
    const mx=rect.x+rect.width/2,my=rect.y+rect.height/2;
    const pts=[[rect.x-4,rect.y-4],[rect.x+rect.width+4,rect.y-4],
      [rect.x-4,rect.y+rect.height+4],[rect.x+rect.width+4,rect.y+rect.height+4],
      [mx,rect.y-4],[mx,rect.y+rect.height+4],[rect.x-4,my],[rect.x+rect.width+4,my]];
    const samples:number[][]=[];
    for(const [x,y] of pts){
      const px=Math.round(x*sx),py=Math.round(y*sy);
      if(px<0||py<0||px>=canvas.width||py>=canvas.height)continue;
      const d=ctx.getImageData(px,py,1,1).data;
      if(d[3]>=245)samples.push([d[0],d[1],d[2]]);
    }
    return samples.length>=4?samples:null;
  }catch{return null;}
}
const sampleHex=(rgb:number[])=>"#"+rgb.map(x=>x.toString(16).padStart(2,"0")).join("");
/** Eraser colour still requires nearly uniform background. */
export function sampleSolidPdfBackground(canvas:HTMLCanvasElement,rect:SampleRect):string|null{
 const samples=samplePdfBackgroundPixels(canvas,rect);
 if(!samples)return null;
 const median=(v:number[])=>v.slice().sort((a,b)=>a-b)[Math.floor(v.length/2)];
 const rgb=[0,1,2].map(i=>median(samples.map(x=>x[i])));
 if(samples.some(s=>s.some((v,i)=>Math.abs(v-rgb[i])>14)))return null;
 return sampleHex(rgb);
}

/** Display-only caret contrast. Sample the rendered page in its rotated
 * coordinates; an existing source eraser already has its own background.
 * Never change text runs, PDF bytes or the stored overlay. */
export function pdfOverlayCaretColor(canvas:HTMLCanvasElement|null,overlay:TextEraseLike & {cover?:boolean;eraseColor?:string},rotation:number):"#000000"|"#FFFFFF"{
 if(overlay.cover&&validNotePaperColor(overlay.eraseColor))return noteCaretColor(overlay.eraseColor);
 if(canvas){
  const r=sourceToDisplayRect({x:overlay.xPct,y:overlay.yPct,width:overlay.widthPct,height:overlay.heightPct},rotation);
  const w=parseFloat(canvas.style.width)||canvas.clientWidth||canvas.width,h=parseFloat(canvas.style.height)||canvas.clientHeight||canvas.height;
  if([r.x,r.y,r.width,r.height,w,h].every(Number.isFinite)&&r.width>0&&r.height>0&&w>0&&h>0){
   const samples=samplePdfBackgroundPixels(canvas,{x:r.x*w/100,y:r.y*h/100,width:r.width*w/100,height:r.height*h/100});
   if(samples){
    // On textured pages choose the contrast preferred by most nearby pixels.
    // A tie or unavailable sample keeps the conservative black fallback.
    const dark=samples.filter(rgb=>noteCaretColor(sampleHex(rgb))==="#FFFFFF").length;
    return dark>samples.length/2?"#FFFFFF":"#000000";
   }
  }
 }
 return "#000000";
}
