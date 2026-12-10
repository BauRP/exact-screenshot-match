/** Calculate the preview width during a photo drag without writing the
 * note. Original size and pointer start are captured on pointerdown.
 * Numbers are clamped to the same 120..720 px and 10 px step as before. */
export function imageWidthForDrag(width:number,startX:number,currentX:number,align:"left"|"center"|"right"="left",renderedWidth?:number):number{
 const base=Math.max(120,Math.min(720,Number.isFinite(width)?Math.round(width):320));
 if(!Number.isFinite(startX)||!Number.isFinite(currentX))
  return Math.max(120,Math.min(720,base));
 // A viewport narrower than the minimum stored size cannot show any
 // physical resize. Keep the saved desktop width instead of silently
 // rewriting it on a clipped or temporarily hidden surface.
 if(typeof renderedWidth==="number"&&Number.isFinite(renderedWidth)&&renderedWidth<120)return base;
 const delta=currentX-startX;
 if(!Number.isFinite(delta)||Math.abs(delta)<3)return base;
 // Right-aligned photos keep their right edge fixed; centered photos
 // grow equally on both sides. Left-aligned photos keep their left edge.
 const change=delta*(align==="right"?-1:align==="center"?2:1);
 if(!Number.isFinite(change))return base;
 // A 720px saved photo may be displayed at 300px on a phone. Shrinking
 // must start from the visible width, not require a 420px dead gesture.
 // An outward drag of a width already constrained by the viewport is a
 // no-op; a tap or tiny movement never rewrites its saved desktop width.
 const constrained=typeof renderedWidth==="number"&&Number.isFinite(renderedWidth)&&renderedWidth>=120&&renderedWidth<base-1;
 if(constrained&&(change>=0||Math.abs(delta)<3))return Math.max(120,Math.min(720,base));
 const origin=constrained?renderedWidth!:base;
 const rounded=Math.round((origin+change)/10)*10;
 // Exact widths (e.g. 323 px) must not shrink when dragged outward,
 // or grow when dragged inward just because of absolute step rounding.
 const directional=change>0?Math.max(base,rounded):Math.min(base,rounded);
 const next=Math.max(120,Math.min(720,directional));
 // When rounding/clamping cannot make the visible image any smaller,
 // retain the original desktop width. The physical drag changed nothing.
 return constrained&&next>=renderedWidth!?base:next;
}

/** Keyboard movement follows the same physical handle and visible width as drag. */
export function imageWidthForKey(width:number,key:string,align:"left"|"center"|"right",renderedWidth?:number,fine=false):number{
 const base=imageWidthForDrag(width,0,0,align,renderedWidth);
 if(key==="Home")return 120;
 if(key==="End")return 720;
 if(key!=="ArrowLeft"&&key!=="ArrowRight")return base;
 if(typeof renderedWidth==="number"&&Number.isFinite(renderedWidth)&&renderedWidth<120)return base;
 // Centered handles move half as far to produce the same 20px width step.
 const direction=key==="ArrowLeft"?-1:1;
 if(fine){
  const change=direction*(align==="right"?-1:1);
  const constrained=typeof renderedWidth==="number"&&Number.isFinite(renderedWidth)&&renderedWidth>=120&&renderedWidth<base-1;
  if(constrained&&change>0)return base;
  const next=Math.max(120,Math.min(720,Math.round((constrained?renderedWidth:base)+change)));
  return constrained&&next>=renderedWidth!?base:next;
 }
 return imageWidthForDrag(base,0,direction*(align==="center"?10:20),align,renderedWidth);
}

export const PHOTO_WIDTH_PRESETS=[
 {id:"small",label:"Маленькое",width:160},
 {id:"medium",label:"Среднее",width:320},
 {id:"large",label:"Большое",width:480},
 {id:"maximum",label:"Максимум",width:720},
] as const;
export function photoWidthPreset(id:unknown):number|null{
 return PHOTO_WIDTH_PRESETS.find(preset=>preset.id===id)?.width??null;
}

/** Exact user-entered width, no fractional, exponential or empty coercion. */
export function exactPhotoWidth(input:unknown):number|null{
 if(typeof input!=="string")return null;
 const value=input.trim();
 if(!/^[0-9\u0660-\u0669\u06F0-\u06F9\uFF10-\uFF19]{3}$/u.test(value))return null;
 const n=Number(value.replace(/[\u0660-\u0669\u06F0-\u06F9\uFF10-\uFF19]/gu,digit=>String(digit.charCodeAt(0)%16)));
 return Number.isSafeInteger(n)&&n>=120&&n<=720?n:null;
}

/** Fit a photo to the currently available editor width, without changing
 * its aspect ratio, bytes or the normalized coordinates of annotations. */
export function fitPhotoWidth(available:number):number|null{
 if(!Number.isFinite(available)||available<120)return null;
 return Math.min(720,Math.floor(available));
}
