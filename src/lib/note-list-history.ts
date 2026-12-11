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
 // Even an unselected duplicate makes the live group and slot identity
 // ambiguous; refuse all reorder paths, not just numbered positioning.
 if(before.size!==shown.length||after.size!==live.length)return false;
 const key=(note:ReorderCard)=>JSON.stringify([note.folderId??"all",Boolean(note.pinned)]);
 const affected=new Set<string>();
 for(const id of ids){
  const a=before.get(id),b=after.get(id);
  if(!a||!b||key(a)!==key(b))return false;
  affected.add(key(a));
 }
 // Both inputs are in the same displayed sort order. A new, removed,
 // moved or reordered sibling changes the meaning of relative commands.
 // Unrelated groups and content-only changes do not invalidate the action.
 const groups=(cards:readonly ReorderCard[])=>{
  const result=new Map<string,string[]>();
  for(const card of cards){
   const group=key(card);
   if(!affected.has(group))continue;
   const list=result.get(group)??[];
   list.push(card.id);result.set(group,list);
  }
  return result;
 };
 const oldGroups=groups(shown),newGroups=groups(live);
 return [...affected].every(group=>{
  const a=oldGroups.get(group)??[],b=newGroups.get(group)??[];
  return a.length===b.length&&a.every((id,index)=>id===b[index]);
 });
}

/** Position within one actual folder/pin group, independent of the page.
 * Return a stable order and maximum final start position for the selection. */
export function selectedReorderGroup<T extends ReorderCard>(ordered:readonly T[],ids:readonly string[]):{group:T[];max:number;position:number}|null{
 const chosen=new Set(ids);
 if(!chosen.size||chosen.size!==ids.length)return null;
 // Duplicate IDs across groups make slot replacement ambiguous.
 if(new Set(ordered.map(note=>note.id)).size!==ordered.length)return null;
 const first=ordered.find(note=>chosen.has(note.id));
 if(!first)return null;
 const group=ordered.filter(note=>(note.folderId??"all")===(first.folderId??"all")&&Boolean(note.pinned)===Boolean(first.pinned));
 if(new Set(group.map(note=>note.id)).size!==group.length||group.filter(note=>chosen.has(note.id)).length!==chosen.size)return null;
 return {group,max:group.length-chosen.size+1,position:group.findIndex(note=>chosen.has(note.id))+1};
}
/** Insert selected cards as one contiguous group at a final one-based position.
 * Preserve the relative order of both sets and all unrelated slots. */
export function reorderCardsAtPosition<T extends ReorderCard>(ordered:readonly T[],ids:readonly string[],position:number,expectedGroup:readonly string[],placement?:{folder:string;pinned:boolean}):T[]|null{
 const info=selectedReorderGroup(ordered,ids);
 if(!info||(placement&&((info.group[0].folderId??"all")!==placement.folder||Boolean(info.group[0].pinned)!==placement.pinned))||!Number.isSafeInteger(position)||position<1||position>info.max||
    info.group.length!==expectedGroup.length||info.group.some((note,i)=>note.id!==expectedGroup[i]))return null;
 const chosen=new Set(ids),groupIds=new Set(expectedGroup);
 const moving=info.group.filter(note=>chosen.has(note.id)),rest=info.group.filter(note=>!chosen.has(note.id));
 const next=[...rest.slice(0,position-1),...moving,...rest.slice(position-1)];
 if(next.every((note,i)=>note===info.group[i]))return null;
 let i=0;
 return ordered.map(note=>groupIds.has(note.id)?next[i++]:note);
}
