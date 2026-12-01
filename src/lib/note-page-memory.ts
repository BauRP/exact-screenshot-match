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
 constructor(private readonly getStorage:()=>PageStorage|undefined=storage){}
 private read():Map<string,RememberedNotePage>{
  try{
   const raw=this.getStorage()?.getItem(NOTE_PAGE_MEMORY_KEY);
   if(raw===undefined)return new Map(this.entries);
   const next=new Map<string,RememberedNotePage>();
   if(raw&&raw.length<=65536){
    const rows:unknown=JSON.parse(raw);
    if(Array.isArray(rows))for(const row of rows.slice(-MAX)){
     if(!Array.isArray(row)||row.length!==2||!validId(row[0])||!validPage(row[1]))continue;
     const {updatedAt,page,pageCount,caret}=row[1];
     next.set(row[0],{updatedAt,page,pageCount,caret});
    }
   }
   return next;
  }catch{return new Map(this.entries);}
 }
 private write(entries:Map<string,RememberedNotePage>):void{
  this.entries=entries;
  try{
   const target=this.getStorage();
   if(!entries.size)target?.removeItem(NOTE_PAGE_MEMORY_KEY);
   else target?.setItem(NOTE_PAGE_MEMORY_KEY,JSON.stringify([...entries]));
  }catch{/* Navigation preferences never affect durable content. */}
 }
 remember(id:string,updatedAt:number,page:number,pageCount:number,caret?:number):void{
  const value={updatedAt,page,pageCount,caret:typeof caret==="number"&&Number.isSafeInteger(caret)&&caret>=0?caret:undefined};
  if(!validId(id)||!validPage(value))return;
  const next=this.read();
  next.delete(id);
  if(next.size>=MAX)next.delete(next.keys().next().value!);
  next.set(id,value);
  this.write(next);
 }
 recall(id:string,updatedAt:number,pageCount:number):RememberedNotePage|undefined{
  // A read of the shared store observes deletion/clear from another window.
  const found=this.read().get(id);
  return found&&found.updatedAt===updatedAt&&found.pageCount===pageCount?found:undefined;
 }
 forget(ids?:readonly string[]):void{
  const next=ids?this.read():new Map<string,RememberedNotePage>();
  if(ids)for(const id of ids)next.delete(id);
  this.write(next);
 }
}
export const notePageMemory=new NotePageMemory();
