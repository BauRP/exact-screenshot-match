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
 return [Math.min(1,Math.max(0,(x-rect.left)/rect.width)),Math.min(1,Math.max(0,(y-rect.top)/rect.height))];
}

/** Card colors keep their existing opaque six-digit stored format.
 * Accept familiar short HEX notation without changing the note paper. */
export function normalizedCardColor(raw:string):string|null{
 const value=raw.trim().replace(/^#/,"").toUpperCase();
 if(/^[0-9A-F]{3}$/.test(value))return "#"+Array.from(value,c=>c+c).join("");
 return /^[0-9A-F]{6}$/.test(value)?"#"+value:null;
}

/** Empty string means the standard color; null means a mixed or invalid selection. */
export function commonCardColor(notes:readonly {cardColor?:string}[]):string|null{
 if(!notes.length)return null;
 const color=(note:{cardColor?:string})=>note.cardColor===undefined?"":normalizedCardColor(note.cardColor);
 const first=color(notes[0]);
 return first!==null&&notes.every(note=>color(note)===first)?first:null;
}
