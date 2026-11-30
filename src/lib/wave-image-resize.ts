/** Calculate the preview width during a photo drag without writing the
 * note. Original size and pointer start are captured on pointerdown.
 * Numbers are clamped to the same 120..720 px and 10 px step as before. */
export function imageWidthForDrag(width:number,startX:number,currentX:number,align:"left"|"center"|"right"="left"):number{
 const base=Number.isFinite(width)?width:320;
 if(!Number.isFinite(startX)||!Number.isFinite(currentX))
  return Math.max(120,Math.min(720,base));
 const delta=currentX-startX;
 if(delta===0)return Math.max(120,Math.min(720,base));
 // Right-aligned photos keep their right edge fixed; centered photos
 // grow equally on both sides. Left-aligned photos keep their left edge.
 const change=delta*(align==="right"?-1:align==="center"?2:1);
 return Math.max(120,Math.min(720,Math.round((base+change)/10)*10));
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
