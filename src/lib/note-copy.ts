import type {Note,PdfMeta} from "./notes-store";

/** Deep-copy all current PDF overlay and per-character run objects.
 * No structuredClone: Android 7–11 WebViews may not implement it.
 * The original PDF metadata is never mutated by editing a copied note. */
export function copyPdfMetadata(meta:PdfMeta|undefined):PdfMeta|undefined{
 if(!meta)return undefined;
 return {...meta,overlays:meta.overlays?.map(overlay=>({
  ...overlay,runs:overlay.runs?.map(run=>({...run}))
 }))};
}

/** The exchange title has a fixed length limit. Never cut a user's title
 * merely to fit a generated label, or repeatedly append the same label. */
export function copyTitleWithSuffix(title:string,suffix:string):string{
 if(title.endsWith(suffix)||title.length+suffix.length>250)return title;
 return title+suffix;
}

/** Copy publication must still match the whole source record, including
 * reminder, paper, PDF overlay and ranking metadata. A partial comparison
 * could otherwise publish an old version after async attachment copying. */
export function noteCopySourceMatches(original:Note,live:Note|undefined):boolean{
 return !!live&&JSON.stringify(original)===JSON.stringify(live);
}

/** A locally duplicated note is independent, not a returned version of
 * another user's note. Do not copy its old exchange lineage or manual rank.
 * Copy editable style by value; all other metadata remains as before. */
export function independentCopyFields(original:Note):Pick<Note,"originId"|"manualOrder"|"style">{
 return {originId:undefined,manualOrder:undefined,style:original.style?{...original.style}:undefined};
}

/** Multiple copies of one note share the same atomic publication limit as
 * bulk duplication, with no partial success or silently truncated selection. */
export function validNoteCopyBatch(sourceCount:number,count:number):boolean{
 return Number.isSafeInteger(sourceCount)&&sourceCount>0&&
  (count===1||((count===2||count===3)&&sourceCount===1))&&sourceCount*count<=20;
}

/** Choose a distinguishable copy label within its destination folder, without
 * cutting the original title. Reserve against the same set for a whole batch.
 * Legacy long titles can remain identical; note and media IDs are independent. */
export function reserveNoteCopyTitle(original:string,preferred:string,occupied:Set<string>):string{
 if(!occupied.has(preferred)){occupied.add(preferred);return preferred;}
 for(let index=2;index<=occupied.size+2;index++){
  const suffix=" — копия "+index;
  if(original.length+suffix.length>250)break;
  const candidate=copyTitleWithSuffix(original,suffix);
  if(!occupied.has(candidate)){occupied.add(candidate);return candidate;}
 }
 occupied.add(preferred);
 return preferred;
}

/** A folder picker captures the exact original records, not just the
 * current selection count. Reordering the list is harmless; edited or
 * removed notes require opening the picker again. */
export function noteCopySelectionMatches(expected:readonly Note[],live:readonly Note[]):boolean{
 if(!expected.length||expected.length!==live.length)return false;
 const byId=new Map(live.map(note=>[note.id,note]));
 return byId.size===live.length&&new Set(expected.map(note=>note.id)).size===expected.length&&
  expected.every(note=>noteCopySourceMatches(note,byId.get(note.id)));
}

/** Copying is cancellable until the single synchronous durable publication.
 * Once committed, even a UI failure must not remove the new attachments. */
export class NoteCopyOperation{
 private cancelled=false;
 private published=false;
 get isCancelled(){return this.cancelled;}
 get isPublished(){return this.published;}
 cancel():boolean{
  if(this.published||this.cancelled)return false;
  this.cancelled=true;return true;
 }
 checkpoint():void{
  if(this.cancelled)throw Error("Копирование отменено");
 }
 publish<T>(commit:()=>T):T{
  this.checkpoint();
  if(this.published)throw Error("Копии уже сохранены");
  const result=commit();
  this.published=true;
  return result;
 }
}
