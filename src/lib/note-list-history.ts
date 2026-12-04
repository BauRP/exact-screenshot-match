/** Screen-session history. Entries hold only reversible field/order snapshots,
 * never saved note bodies or binary attachments. A failed write or stale
 * snapshot does not consume an action. No persistent personal history. */
export type NoteListAction={label:string;undo:()=>boolean|number;redo:()=>boolean|number};
export class NoteListHistory {
 private past:NoteListAction[]=[];
 private future:NoteListAction[]=[];
 private generation=0;
 private running=false;
 get revision(){return this.generation;}
 get undoCount(){return this.past.length;}
 get redoCount(){return this.future.length;}
 get undoLabel(){return this.past[this.past.length-1]?.label;}
 get redoLabel(){return this.future[this.future.length-1]?.label;}
 record(action:NoteListAction):void{
  if(this.running)throw Error("Действие уже выполняется");
  this.past=[...this.past.slice(-19),action];
  this.future=[];
  this.generation++;
 }
 step(redo:boolean,expectedRevision?:number):boolean{
  if(this.running||(expectedRevision!==undefined&&expectedRevision!==this.generation))return false;
  const source=redo?this.future:this.past,target=redo?this.past:this.future;
  const action=source[source.length-1];
  if(!action)return false;
  this.running=true;
  try{
   if(!(redo?action.redo():action.undo()))return false;
   source.pop();target.push(action);this.generation++;
   return true;
  }finally{this.running=false;}
 }
 /** Explicitly discard a blocked command, without changing any note.
  * Redo branches depend on the discarded command, so invalidate them.
  * A stale error notification cannot discard a newer action. */
 discardBlocked(redo:boolean,expectedRevision:number):boolean{
  if(this.running||expectedRevision!==this.generation)return false;
  const source=redo?this.future:this.past;
  if(!source.length)return false;
  if(!redo)this.past.pop();
  this.future=[];
  this.generation++;
  return true;
 }
 clear():void{
  if(this.running)return;
  this.past=[];this.future=[];this.generation++;
 }
}

/** Only actual history shortcuts. Leave native text-field editing, IME and
 * other modified shortcuts to the browser. The caller checks focus and dialogs. */
export function noteHistoryShortcut(event:{key:string;ctrlKey:boolean;metaKey:boolean;altKey:boolean;shiftKey:boolean;isComposing?:boolean;repeat?:boolean;defaultPrevented?:boolean}):"undo"|"redo"|undefined{
 if(event.defaultPrevented||event.isComposing||event.repeat||event.altKey||!(event.ctrlKey||event.metaKey))return undefined;
 const key=event.key.toLowerCase();
 if(key==="z")return event.shiftKey?"redo":"undo";
 if(key==="y"&&!event.shiftKey)return "redo";
 return undefined;
}

/** A reorder must apply to the exact selection and placement the user saw.
 * Text edits alone do not invalidate the operation. */
export type ReorderCard={id:string;folderId?:string;pinned?:boolean};
export function validateReorderCards(ids:readonly string[],shown:readonly ReorderCard[],live:readonly ReorderCard[]):boolean{
 if(!ids.length||new Set(ids).size!==ids.length)return false;
 const before=new Map(shown.map(note=>[note.id,note])),after=new Map(live.map(note=>[note.id,note]));
 return ids.every(id=>{
  const a=before.get(id),b=after.get(id);
  return !!a&&!!b&&(a.folderId??"all")===(b.folderId??"all")&&Boolean(a.pinned)===Boolean(b.pinned);
 });
}
