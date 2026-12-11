import {opaquePaperHex} from "./note-caret-color";

/** Brand-approved yellow paper for NEW notes only. Legacy notes stay untouched. */
export const NEW_NOTE_YELLOW="#FDE68A";
export const NEW_NOTE_INK="#18181B";
export function editorBackground(isNew:boolean,saved?:string){
 return saved??(isNew?NEW_NOTE_YELLOW:"#000000");
}
export function editorInk(isNew:boolean,saved?:string){
 return saved??(isNew?NEW_NOTE_INK:"#FFFFFF");
}

/** A custom hex field applies only a valid, intentionally edited value.
 * Opening/closing the field or pressing Enter followed by blur must not
 * write the old colour into the document again. */
export function editedPickerHex(raw:string,dirty:boolean):string|null{
 if(!dirty)return null;
 return normalizedCardColor(raw);
}
/** A hidden/removed picker may have a zero-size rectangle. Never send
 * NaN CSS or an invalid saved colour to the editor on a late pointer. */
export function colorPickerPoint(x:number,y:number,rect:Pick<DOMRect,"left"|"top"|"width"|"height">):[number,number]|null{
 if(![x,y,rect.left,rect.top,rect.width,rect.height].every(Number.isFinite)||rect.width<=0||rect.height<=0)return null;
 const nx=(x-rect.left)/rect.width,ny=(y-rect.top)/rect.height;
 if(!Number.isFinite(nx)||!Number.isFinite(ny))return null;
 return [Math.min(1,Math.max(0,nx)),Math.min(1,Math.max(0,ny))];
}

/** Card colors keep their existing opaque six-digit stored format.
 * Accept familiar short HEX notation without changing the note paper. */
export function normalizedCardColor(raw:string):string|null{
 const value=raw.trim().replace(/^#/,"").toUpperCase();
 if(/^[0-9A-F]{3}$/.test(value))return "#"+Array.from(value,c=>c+c).join("");
 return /^[0-9A-F]{6}$/.test(value)?"#"+value:null;
}

/** Display a saved, exactly representable CSS color without changing it.
 * The strict card-color input/storage validator is intentionally unchanged. */
export function pickerDisplayHex(value:string):string|null{
 return normalizedCardColor(value)??opaquePaperHex(value);
}
/** The same short/full HEX or equivalent opaque CSS color initializes the picker. */
export function hexToPickerHsv(hex:string):[number,number,number]{
 const normalized=pickerDisplayHex(hex);
 const n=normalized?parseInt(normalized.slice(1),16):0xffffff;
 const r=((n>>16)&255)/255,g=((n>>8)&255)/255,b=(n&255)/255;
 const max=Math.max(r,g,b),d=max-Math.min(r,g,b);
 let h=0;
 if(d)h=max===r?((g-b)/d)%6:max===g?(b-r)/d+2:(r-g)/d+4;
 return [(h*60+360)%360,max?d/max:0,max];
}

/** Empty string means the standard color; null means a mixed or invalid selection. */
export function commonCardColor(notes:readonly {cardColor?:string}[]):string|null{
 if(!notes.length)return null;
 const color=(note:{cardColor?:string})=>note.cardColor===undefined?"":normalizedCardColor(note.cardColor);
 const first=color(notes[0]);
 return first!==null&&notes.every(note=>color(note)===first)?first:null;
}

 /** Keyboard access to the existing HSV surfaces. */
 export function colorPickerKeyboard(hsv:readonly [number,number,number],kind:"sv"|"hue",key:string,fast=false):[number,number,number]|null{
  const [h,s,v]=hsv;
  if(![h,s,v].every(Number.isFinite)||h<0||h>=360||s<0||s>1||v<0||v>1)return null;
  const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
  if(kind==="hue"){
   const step=fast?15:1;
   if(key==="Home")return [0,s,v];
   if(key==="End")return [359.9,s,v];
   if(key==="ArrowLeft"||key==="ArrowDown")return [clamp(h-step,0,359.9),s,v];
   if(key==="ArrowRight"||key==="ArrowUp")return [clamp(h+step,0,359.9),s,v];
   return null;
  }
  if(kind!=="sv")return null;
  const step=fast ? .1 : .01;
  if(key==="ArrowLeft"||key==="ArrowRight")return [h,clamp(s+(key==="ArrowLeft"?-step:step),0,1),v];
  if(key==="ArrowUp"||key==="ArrowDown")return [h,s,clamp(v+(key==="ArrowUp"?step:-step),0,1)];
  return null;
 }
