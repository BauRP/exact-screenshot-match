/** Folder pages are a view over saved notes, not copies or alternate storage.
 * Switching pages must never rewrite notes, attachments, or their sort order. */
export const FOLDER_NOTE_PAGE_SIZES=[12,24,48] as const;
export type FolderNotePageSize=(typeof FOLDER_NOTE_PAGE_SIZES)[number];
export type FolderNotePage<T>={
 items:T[];page:number;pageCount:number;size:FolderNotePageSize;
 total:number;from:number;to:number;
};
const PAGE_SIZE_STORAGE_KEY="wave.folder-page-size.v1";
/** Local page positions, with no note text or personal folder names.
 * Keep navigation stable across reopening and process restarts. */
const FOLDER_PAGE_MEMORY_MAX=100;
const rememberedPages=new Map<string,number>();
const pendingPageChanges=new Map<string,number|null>();
const pendingForgottenFolders=new Set<string>();
let pageMemoryReadable=false;
let sessionPageSize:FolderNotePageSize=12;
let pendingPageSize=false;
export const FOLDER_PAGE_MEMORY_KEY="wave.folder-page-memory.v1";
function readFolderPageMemory():Map<string,number>{
 if(typeof window==="undefined")return new Map(rememberedPages);
 try{
  const raw=window.localStorage.getItem(FOLDER_PAGE_MEMORY_KEY);
  pageMemoryReadable=true;
  let rows:unknown=[];
  if(raw&&raw.length<=65536)try{rows=JSON.parse(raw);}catch{/* Invalid preferences are ignored. */}
  const result=new Map<string,number>();
  if(Array.isArray(rows))for(const row of rows.slice(-FOLDER_PAGE_MEMORY_MAX)){
   if(!Array.isArray(row)||row.length!==2||typeof row[0]!=="string"||row[0].length>180||
      !Number.isSafeInteger(row[1])||row[1]<1||row[1]>100_000)continue;
   const parts=row[0].split("\u0000");
   if(parts.length!==3||folderPageKey(parts[0],parts[1],Number(parts[2]) as FolderNotePageSize)!==row[0]||
      !FOLDER_NOTE_PAGE_SIZES.includes(Number(parts[2]) as FolderNotePageSize))continue;
   // Last occurrence wins both value and LRU ordering.
   result.delete(row[0]);result.set(row[0],row[1]);
  }
  for(const key of result.keys())if(pendingForgottenFolders.has(key.split("\u0000")[0]))result.delete(key);
  for(const [key,value] of pendingPageChanges){
   result.delete(key);if(value!==null)result.set(key,value);
  }
  while(result.size>FOLDER_PAGE_MEMORY_MAX)result.delete(result.keys().next().value!);
  rememberedPages.clear();
  for(const [key,value] of result)rememberedPages.set(key,value);
  // A recovered read is enough to persist pending page changes, including
  // folder deletions. No extra page navigation or settings click is needed.
  if(pendingPageChanges.size||pendingForgottenFolders.size){
   try{
    window.localStorage.setItem(FOLDER_PAGE_MEMORY_KEY,JSON.stringify([...result]));
    pendingPageChanges.clear();pendingForgottenFolders.clear();
   }catch{/* Retain pending changes until storage becomes writable. */}
  }
  return result;
 }catch{pageMemoryReadable=false;return new Map(rememberedPages);}
}
function writeFolderPageMemory(entries:Map<string,number>):void{
 rememberedPages.clear();
 for(const [key,value] of entries)rememberedPages.set(key,value);
 try{
  if(typeof window!=="undefined"&&pageMemoryReadable){
   window.localStorage.setItem(FOLDER_PAGE_MEMORY_KEY,JSON.stringify([...entries]));
   pendingPageChanges.clear();pendingForgottenFolders.clear();
  }
 }catch{/* Retain only the pending local changes for the next readable snapshot. */}
}
export function forgetFolderPage(folderId:string):void{
 if(!folderId||folderId.length>128||folderId.includes("\u0000"))return;
 const next=readFolderPageMemory();
 const size=next.size;
 // Forget the entire folder even when its other sort/page-size entries
 // cannot currently be read. New explicit remembers may follow the deletion.
 for(const key of pendingPageChanges.keys())if(key.split("\u0000")[0]===folderId)pendingPageChanges.delete(key);
 for(const key of next.keys())if(key.split("\u0000")[0]===folderId)next.delete(key);
 if(!pageMemoryReadable||next.size!==size)pendingForgottenFolders.add(folderId);
 if(pendingForgottenFolders.size||pendingPageChanges.size)writeFolderPageMemory(next);
}
function folderPageKey(folderId:string,sort:string,size:FolderNotePageSize):string|null{
 if(!folderId||folderId.length>128||folderId.includes("\u0000")||!sort||sort.length>48||sort.includes("\u0000"))return null;
 return folderId+"\u0000"+sort+"\u0000"+size;
}
export function readRememberedFolderPage(folderId:string,sort:string,size:FolderNotePageSize):number{
 const key=folderPageKey(folderId,sort,validFolderNotePageSize(size));
 return key?readFolderPageMemory().get(key)??1:1;
}
export function rememberFolderPage(folderId:string,sort:string,size:FolderNotePageSize,page:number):number{
 const normalized=Number.isSafeInteger(page)&&page>0&&page<=100_000?page:1;
 const key=folderPageKey(folderId,sort,validFolderNotePageSize(size));
 if(key){
  const next=readFolderPageMemory();
  // A repeated request for the most recent unchanged page does not
  // need another disk write; a failed prior write still gets retried.
  if(!pendingPageChanges.size&&!pendingForgottenFolders.size&&next.get(key)===normalized&&[...next.keys()].pop()===key)return normalized;
  next.delete(key);
  if(next.size>=FOLDER_PAGE_MEMORY_MAX)next.delete(next.keys().next().value!);
  next.set(key,normalized);
  pendingPageChanges.delete(key);pendingPageChanges.set(key,normalized);
  for(const [id,value] of pendingPageChanges)if(value!==null&&!next.has(id))pendingPageChanges.set(id,null);
  writeFolderPageMemory(next);
 }
 return normalized;
}
export function validFolderNotePageSize(value:unknown):FolderNotePageSize{
 return value===12||value===24||value===48?value:12;
}
export function readFolderNotePageSize():FolderNotePageSize{
 if(typeof window==="undefined")return 12;
 if(pendingPageSize){
  try{window.localStorage.setItem(PAGE_SIZE_STORAGE_KEY,String(sessionPageSize));pendingPageSize=false;}catch{}
  return sessionPageSize;
 }
 try{
  const raw=window.localStorage.getItem(PAGE_SIZE_STORAGE_KEY);
  sessionPageSize=raw==="24"?24:raw==="48"?48:12;
  return sessionPageSize;
 }catch{return sessionPageSize;}
}
export function saveFolderNotePageSize(value:FolderNotePageSize):FolderNotePageSize{
 const size=validFolderNotePageSize(value);
 sessionPageSize=size;
 if(typeof window!=="undefined"){
  try{window.localStorage.setItem(PAGE_SIZE_STORAGE_KEY,String(size));pendingPageSize=false;}
  catch{pendingPageSize=true;/* Keep the choice in this session. */}
 }
 return size;
}
export function paginateFolderNotes<T>(notes:readonly T[],pageNumber:number,sizeValue:FolderNotePageSize=12):FolderNotePage<T>{
 const size=validFolderNotePageSize(sizeValue);
 const total=notes.length;
 const pageCount=Math.max(1,Math.ceil(total/size));
 const requested=Number.isSafeInteger(pageNumber)?pageNumber:1;
 const page=Math.max(1,Math.min(pageCount,requested));
 const start=(page-1)*size;
 const items=notes.slice(start,start+size);
 return {items,page,pageCount,size,total,from:total?start+1:0,to:start+items.length};
}

/** Preserve the first visible note when the user changes the page size. */
export function folderPageForAnchor(firstVisible:number,size:FolderNotePageSize,total:number):number{
 const valid=validFolderNotePageSize(size);
 if(!Number.isSafeInteger(total)||total<=0)return 1;
 const anchor=Number.isSafeInteger(firstVisible)?Math.max(1,Math.min(total,firstVisible)):1;
 return Math.floor((anchor-1)/valid)+1;
}
/** Preserve a real visible card after a page-size change, even when the
 * results were refreshed/reordered. Fall back to the original slot only
 * if the previous card no longer has a unique identity. */
export function folderPageForResize<T extends {id:string}>(visible:readonly T[],results:readonly T[],firstVisible:number,size:FolderNotePageSize):number{
 const first=visible[0];
 // The old view must also identify the anchor unambiguously. A refresh
 // can remove a duplicate without proving which previous card was seen.
 const unique=first&&visible.filter(note=>note.id===first.id).length===1;
 return (unique?folderPageForNote(results,first.id,size):null)??folderPageForAnchor(firstVisible,size,results.length);
}

/** Bulk selection is limited to visible IDs; existing selection on other
 * pages is preserved. No notes or saved ordering are mutated. */
export function selectFolderPage<T extends {id:string}>(selected:ReadonlySet<string>,items:readonly T[],include:boolean):Set<string>{
 const next=new Set(selected);
 for(const item of items){if(include)next.add(item.id);else next.delete(item.id);}
 return next;
}

/** Describe bulk selections without losing selections from other pages.
 * A filter is a view, not permission to silently discard selected notes. */
export function folderSelectionSummary<T extends {id:string}>(selected:ReadonlySet<string>,results:readonly T[],visible:readonly T[]):{onPage:number;otherPages:number;outsideResults:number}{
 const resultIds=new Set(results.map(note=>note.id)),visibleIds=new Set(visible.map(note=>note.id));
 let onPage=0,otherPages=0,outsideResults=0;
 for(const id of selected){
  if(!resultIds.has(id))outsideResults++;
  else if(visibleIds.has(id))onPage++;
  else otherPages++;
 }
 return {onPage,otherPages,outsideResults};
}
export function retainFolderResultSelection<T extends {id:string}>(selected:ReadonlySet<string>,results:readonly T[]):Set<string>{
 const allowed=new Set(results.map(note=>note.id));
 return new Set([...selected].filter(id=>allowed.has(id)));
}

/** Find the pages containing selected notes in the current results.
 * IDs outside the active folder/filter are deliberately ignored. */
export function selectedFolderPages<T extends {id:string}>(selected:ReadonlySet<string>,results:readonly T[],size:FolderNotePageSize):number[]{
 const valid=validFolderNotePageSize(size),found=new Set<number>();
 results.forEach((note,index)=>{if(selected.has(note.id))found.add(Math.floor(index/valid)+1);});
 return [...found];
}

/** Clamp the stored browse position when the final page disappears. */
export function clampRememberedFolderPage(folderId:string,sort:string,size:FolderNotePageSize,pageCount:number):number{
 const prior=readRememberedFolderPage(folderId,sort,size);
 if(!Number.isSafeInteger(pageCount)||pageCount<1)return prior;
 return prior>pageCount?rememberFolderPage(folderId,sort,size,pageCount):prior;
}

/** Locate a moved card in the NEW sorted results. A missing card must
 * not silently redirect the user to the first page. */
export function folderPageForNote<T extends {id:string}>(notes:readonly T[],id:string,size:FolderNotePageSize):number|null{
 const index=notes.findIndex(note=>note.id===id);
 // An ambiguous duplicate must not direct the view to an arbitrary card.
 return index<0||notes.findIndex((note,i)=>i>index&&note.id===id)>=0?null:Math.floor(index/validFolderNotePageSize(size))+1;
}

/** Page entry accepts a literal positive decimal number, never scientific
 * notation or a fractional index. The current page stays unchanged on error. */
export function exactFolderPageNumber(raw:string,pageCount:number):number|null{
 if(!Number.isSafeInteger(pageCount)||pageCount<1||!/^[0-9\u0660-\u0669\u06F0-\u06F9\uFF10-\uFF19]{1,16}$/u.test(raw))return null;
 // Decimal digits from Arabic/Persian and full-width mobile keyboards
 // are accepted, without admitting fractions, spaces or scientific notation.
 const ascii=raw.replace(/[\u0660-\u0669\u06F0-\u06F9\uFF10-\uFF19]/gu,digit=>String(digit.charCodeAt(0)%16));
 const value=Number(ascii);
 return Number.isSafeInteger(value)&&value>=1&&value<=pageCount?value:null;
}
export function folderPageKeyboardTarget(page:number,pageCount:number,key:string):number|null{
 if(!Number.isSafeInteger(page)||!Number.isSafeInteger(pageCount)||page<1||page>pageCount)return null;
 if(key==="PageUp")return Math.max(1,page-1);
 if(key==="PageDown")return Math.min(pageCount,page+1);
 if(key==="Home")return 1;
 if(key==="End")return pageCount;
 return null;
}

/** Follow a moved selected note that was actually visible before the
 * group operation. Never jump to a hidden selection on another page. */
export function selectedFolderReorderAnchor<T extends {id:string}>(visible:readonly T[],selected:ReadonlySet<string>):string|null{
 return visible.find(note=>selected.has(note.id))?.id??null;
}

/** Nearby page shortcuts, with no giant page list on large notebooks. */
export function folderPageShortcuts(page:number,pageCount:number):number[]{
 if(!Number.isSafeInteger(page)||!Number.isSafeInteger(pageCount)||page<1||page>pageCount)return [];
 const first=Math.max(1,Math.min(page-1,pageCount-2)),last=Math.min(pageCount,first+2);
 return Array.from({length:last-first+1},(_,i)=>first+i);
}

/** Toggle each distinct visible ID once, preserving selections on other pages. */
export function invertFolderPageSelection<T extends {id:string}>(selected:ReadonlySet<string>,items:readonly T[]):Set<string>{
 const next=new Set(selected);
 for(const id of new Set(items.map(item=>item.id))){
  if(next.has(id))next.delete(id);else next.add(id);
 }
 return next;
}
