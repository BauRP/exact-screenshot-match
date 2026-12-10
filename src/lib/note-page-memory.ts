/** Local-only navigation preferences. No note text, selection range or media
 * is persisted. Never fail a durable note save because a preference failed. */
export type RememberedNotePage={updatedAt:number;page:number;pageCount:number;caret?:number};
type PageStorage=Pick<Storage,"getItem"|"setItem"|"removeItem">;
export const NOTE_PAGE_MEMORY_KEY="wave.note.page-memory.v1";
const MAX=100;
const validId=(id:unknown):id is string=>typeof id==="string"&&/^[\w-]{1,128}$/.test(id);
function validPage(value:unknown):value is RememberedNotePage{
 if(!value||typeof value!=="object")return false;
 const v=value as RememberedNotePage;
 return Number.isFinite(v.updatedAt)&&Number.isSafeInteger(v.pageCount)&&v.pageCount>=1&&
  Number.isSafeInteger(v.page)&&v.page>=0&&v.page<v.pageCount&&
  (v.caret===undefined||(Number.isSafeInteger(v.caret)&&v.caret>=0));
}
function storage():PageStorage|undefined{
 try{return typeof window==="undefined"?undefined:window.localStorage;}catch{return undefined;}
}
export class NotePageMemory{
 private entries=new Map<string,RememberedNotePage>();
 // Track failed changes by ID, not a stale copy of the entire shared store.
 // A subsequent successful read may contain changes from another window.
 private pending=new Map<string,RememberedNotePage|null>();
 private pendingClear=false;
 private readAvailable=false;
 constructor(private readonly getStorage:()=>PageStorage|undefined=storage){}
 private read():Map<string,RememberedNotePage>{
  try{
   const raw=this.getStorage()?.getItem(NOTE_PAGE_MEMORY_KEY);
   this.readAvailable=raw!==undefined;
   if(raw===undefined)return new Map(this.entries);
   const next=new Map<string,RememberedNotePage>();
   if(raw&&raw.length<=65536){
    let rows:unknown;
    try{rows=JSON.parse(raw);}catch{rows=[];}
    if(Array.isArray(rows))for(const row of rows.slice(-MAX)){
     if(!Array.isArray(row)||row.length!==2||!validId(row[0])||!validPage(row[1]))continue;
     const {updatedAt,page,pageCount,caret}=row[1];
     next.delete(row[0]);next.set(row[0],{updatedAt,page,pageCount,caret});
    }
   }
   if(this.pendingClear)next.clear();
   for(const [id,value] of this.pending){
    next.delete(id);
    if(value)next.set(id,value);
   }
   while(next.size>MAX)next.delete(next.keys().next().value!);
   this.entries=next;
   return new Map(next);
  }catch{this.readAvailable=false;return new Map(this.entries);}
 }
 private write(entries:Map<string,RememberedNotePage>):void{
  this.entries=entries;
  // A readable disk is needed to merge other windows' preferences.
  // Only an explicit full reset may replace an unreadable store.
  if(!this.readAvailable&&!this.pendingClear)return;
  try{
   const target=this.getStorage();
   if(!target)return;
   if(!entries.size)target.removeItem(NOTE_PAGE_MEMORY_KEY);
   else target.setItem(NOTE_PAGE_MEMORY_KEY,JSON.stringify([...entries]));
   this.pending.clear();this.pendingClear=false;
  }catch{/* Navigation preferences never affect durable content. */}
 }
 remember(id:string,updatedAt:number,page:number,pageCount:number,caret?:number):void{
  const value={updatedAt,page,pageCount,caret:typeof caret==="number"&&Number.isSafeInteger(caret)&&caret>=0?caret:undefined};
  if(!validId(id)||!validPage(value))return;
  const next=this.read();
  next.delete(id);
  if(next.size>=MAX)next.delete(next.keys().next().value!);
  next.set(id,value);
  this.pending.delete(id);this.pending.set(id,value);
  // Keep pending deletions until persistence succeeds. Evicted page
  // memories must not reappear from the stale disk snapshot.
  for(const [key,pending] of this.pending)if(pending&&!next.has(key))this.pending.set(key,null);
  this.write(next);
 }
 recall(id:string,updatedAt:number,pageCount:number):RememberedNotePage|undefined{
  // A read of the shared store observes deletion/clear from another window.
  const next=this.read();
  // Reopening a note is sufficient to persist a failed local navigation
  // change or deletion after storage recovers. Merge the fresh snapshot.
  if(this.readAvailable&&(this.pending.size||this.pendingClear))this.write(next);
  const found=next.get(id);
  return found&&found.updatedAt===updatedAt&&found.pageCount===pageCount?{...found}:undefined;
 }
 forget(ids?:readonly string[]):void{
  const next=ids?this.read():new Map<string,RememberedNotePage>();
  if(ids){
   for(const id of ids){
    if(!validId(id))continue;
    next.delete(id);this.pending.delete(id);this.pending.set(id,null);
   }
  }else{this.pendingClear=true;this.pending.clear();}
  this.write(next);
 }
}
export const notePageMemory=new NotePageMemory();
