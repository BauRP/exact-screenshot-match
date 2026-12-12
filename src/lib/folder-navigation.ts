import {descendantFolderIds,folderAncestors,folderParent,orderedFolderTree,type Folder} from "./folders-store";

/** Drawer rows are computed from the stored tree, never a second folder
 * database. Search opens matching descendants without changing saved state.
 * Imported cyclic/invalid parent links cannot hang the menu. */
export type FolderNavigationRow={
 folder:Folder;
 depth:number;
 path:string;
 hasChildren:boolean;
};
export function folderDisplayPath(folders:readonly Folder[],id:string):string{
 if(id==="all")return folders.find(f=>f.id==="all")?.name??"Все заметки";
 const path=folderAncestors(folders,id).map(f=>f.name).filter(Boolean);
 if(path.length)return path.join(" / ");
 return folders.find(f=>f.id===id)?.name??id;
}
function normalizeFolderTerm(s:string):string{
 return s.normalize("NFKC").toLowerCase().replace(/ё/g,"е").replace(/[\s\p{Pd}\\/›»→]+/gu," ").trim();
}
export function folderNavigationQuery(search:string):string{
 return Array.from(normalizeFolderTerm(search)).slice(0,120).join("").trim();
}
export function folderNavigationRows(
 folders:readonly Folder[],
 collapsed:ReadonlySet<string>=new Set<string>(),
 search=""
):FolderNavigationRow[]{
 const ordered=orderedFolderTree(folders);
 const byId=new Map(folders.map(folder=>[folder.id,folder]));
 const parents=new Set(folders.filter(f=>f.id!==folderParent(f)).map(f=>folderParent(f)));
 const query=folderNavigationQuery(search);
 // Breadcrumbs copied from the drawer include the root label, whereas
 // the stored paths deliberately do not. Strip it only when an explicit
 // path separator follows that exact label, not from ordinary name search.
 const rootName=byId.get("all")?.name??"Все заметки";
 const rawPathParts=search.normalize("NFKC").split(/[\\/›»→]/u);
 const pathParts=rawPathParts.map(normalizeFolderTerm);
 // Strip only empty edge segments; retain empty interior segments so
 // malformed paths cannot masquerade as exact complete breadcrumbs.
 while(pathParts.length&&!pathParts[0])pathParts.shift();
 while(pathParts.length&&!pathParts[pathParts.length-1])pathParts.pop();
 const explicitRoot=rawPathParts.length>1&&pathParts[0]===normalizeFolderTerm(rootName);
 const segments=explicitRoot?pathParts.slice(1):pathParts;
 // Interior empty segments cannot describe an ordered folder path.
 // Do not reinterpret a malformed breadcrumb as unordered keywords.
 const malformedPath=rawPathParts.length>1&&segments.some(part=>!part);
 const relativeQuery=explicitRoot?folderNavigationQuery(segments.join(" ")):query;
 const fullRelativeQuery=explicitRoot?normalizeFolderTerm(segments.join(" ")):normalizeFolderTerm(search);
 const queryTooLong=Array.from(fullRelativeQuery).length>120;
 const terms=relativeQuery?relativeQuery.split(" "):[];
 // Build each breadcrumb once using constant-time folder lookups. Repeated
 // linear ancestor searches were expensive in folders with many levels.
 // The preorder guarantees that a valid parent's breadcrumb is already
 // computed. Reusing it avoids repeatedly scanning all folders for every
 // ancestor of deep folders. Broken imported cycles use the safe fallback.
 const cache=new Map<string,{ancestors:Folder[];path:string;hidden:boolean}>();
 const entries=ordered.map(folder=>{
  let ancestors:Folder[]=[],path="",hidden=false;
  if(folder.id==="all"){
   path=byId.get("all")?.name??"Все заметки";
  }else{
   const parentId=folderParent(folder);
   const parent=parentId==="all"?undefined:cache.get(parentId);
   if(parent&&!parent.ancestors.some(item=>item.id===folder.id)){
    ancestors=[...parent.ancestors,folder];
    path=(parent.path?parent.path+" / ":"")+folder.name;
    hidden=parent.hidden||collapsed.has(parentId);
   }else if(parentId==="all"){
    ancestors=[folder];
    path=folder.name;
   }else{
    // Orphans and corrupt cyclic imports must remain visible and terminate.
    ancestors=folderAncestors(folders,folder.id);
    path=ancestors.map(item=>item.name).filter(Boolean).join(" / ")||folder.name;
    hidden=ancestors.slice(0,-1).some(item=>collapsed.has(item.id));
   }
  }
  cache.set(folder.id,{ancestors,path,hidden});
  return {folder,ancestors,path,hidden};
 });
 const show=new Set<string>();
 if(query){
  // A copied complete breadcrumb is more specific than unordered words.
  // Prefer exact segment matches when available, while retaining the
  // established fuzzy search for incomplete paths and ordinary text.
  const exact=rawPathParts.length>1&&segments.length>0&&segments.every(Boolean)?new Set(entries.filter(({folder,ancestors})=>
   folder.id!=="all"&&ancestors.length===segments.length&&ancestors.every((ancestor,index)=>normalizeFolderTerm(ancestor.name)===segments[index])
  ).map(({folder})=>folder.id)):new Set<string>();
  // A relative breadcrumb copied from a nested branch can omit the root
  // and its upper folders. Prefer ordered contiguous suffixes, first exact
  // and then with a partial final name. Plain word search remains fuzzy.
  const relativeExact=new Set<string>(),relativePrefix=new Set<string>();
  if(!explicitRoot&&rawPathParts.length>1&&segments.length>=2&&segments.every(Boolean)){
   for(const {folder,ancestors} of entries){
    if(folder.id==="all"||ancestors.length<segments.length)continue;
    const tail=ancestors.slice(-segments.length).map(ancestor=>normalizeFolderTerm(ancestor.name));
    if(!tail.slice(0,-1).every((name,index)=>name===segments[index]))continue;
    const last=tail[tail.length-1],term=segments[segments.length-1];
    if(last===term)relativeExact.add(folder.id);
    if(last.startsWith(term))relativePrefix.add(folder.id);
   }
  }
  const relativeMatches=relativeExact.size?relativeExact:relativePrefix;
  for(const {folder,ancestors,path} of entries){
   const searchablePath=normalizeFolderTerm(path);
   // An explicit root breadcrumb is an anchored path, not an unordered
   // word search. Allow a partial final folder name while typing, but never
   // fall back to a different hierarchy if a complete path does not exist.
   const anchored=explicitRoot&&segments.length>0&&segments.every(Boolean)&&
    ancestors.length===segments.length&&ancestors.every((ancestor,index)=>{
     const name=normalizeFolderTerm(ancestor.name);
     return index===segments.length-1?name.startsWith(segments[index]):name===segments[index];
    });
   if(malformedPath||(exact.size?!exact.has(folder.id):explicitRoot?!anchored:relativeMatches.size?!relativeMatches.has(folder.id):(queryTooLong||!terms.length||!terms.every(term=>searchablePath.includes(term)))))continue;
   show.add(folder.id);
   for(const ancestor of ancestors)show.add(ancestor.id);
  }
 }
 return entries.flatMap(({folder,ancestors,path,hidden})=>{
  if(query){
   if(folder.id!=="all"&&!show.has(folder.id))return [];
  }else if(hidden)return [];
  return [{
   folder,
   depth:Math.min(6,Math.max(0,ancestors.length-1)),
   path,
   hasChildren:parents.has(folder.id)
  }];
 });
}

/** Compute one level up separately for each note, never silently move an
 * orphan or use an unrelated destination. Notes already at root stay there. */
export function parentFolderMoves(folders:readonly Folder[],notes:readonly {id:string;folderId?:string}[]):{id:string;before:string;after:string}[]|undefined{
 const byId=new Map(folders.map(folder=>[folder.id,folder]));
 const seen=new Set<string>(),moves:{id:string;before:string;after:string}[]=[];
 // Multiple selected notes in the same/deep branch share ancestry.
 // Memoize only fully validated paths, never a partially checked cycle.
 const validAncestors=new Set<string>(["all"]);
 for(const note of notes){
  if(seen.has(note.id))return undefined;
  seen.add(note.id);
  const before=note.folderId??"all";
  if(before==="all")continue;
  const folder=byId.get(before);
  if(!folder)return undefined;
  const after=folderParent(folder);
  if(after!=="all"&&!byId.has(after))return undefined;
  // Validate the entire ancestry, not only the first parent. In a
  // corrupted tree a cycle above the immediate parent is still unsafe.
  const chain=new Set<string>([before]);
  let cursor=after;
  while(!validAncestors.has(cursor)){
   if(chain.has(cursor))return undefined;
   chain.add(cursor);
   const ancestor=byId.get(cursor);
   if(!ancestor)return undefined;
   cursor=folderParent(ancestor);
  }
  for(const id of chain)validAncestors.add(id);
  moves.push({id:note.id,before,after});
 }
 return moves;
}

/** Expand a single folder branch, keeping other collapsed branches untouched.
 * Iterative traversal also terminates on corrupted cyclic parent links. */
export function expandFolderBranch(folders:readonly Folder[],collapsed:ReadonlySet<string>,root:string):Set<string>{
 const next=new Set(collapsed);
 if(!folders.some(folder=>folder.id===root))return next;
 const children=new Map<string,string[]>();
 for(const folder of folders){
  if(folder.id==="all"||folder.id===folderParent(folder))continue;
  const parent=folderParent(folder),list=children.get(parent)??[];
  list.push(folder.id);children.set(parent,list);
 }
 const pending=[root],visited=new Set<string>();
 while(pending.length){
  const id=pending.pop()!;
  if(visited.has(id))continue;
  visited.add(id);next.delete(id);
  for(const child of children.get(id)??[])pending.push(child);
 }
 for(const ancestor of folderAncestors(folders,root))next.delete(ancestor.id);
 return next;
}

/** Drawer collapse is a local display preference, not folder structure. */
export const DRAWER_COLLAPSE_KEY="wave.folder-drawer-collapse.v1";
// 1000 custom folders plus WORK/HOME. IDs in saved folder metadata
// contain only ASCII word characters and hyphens, at most 128 bytes.
const MAX_DRAWER_IDS=1002,MAX_DRAWER_BYTES=MAX_DRAWER_IDS*131+2;
let sessionDrawerCollapsed=new Set<string>();
const pendingDrawerChanges=new Map<string,boolean>();
function normalizedDrawerCollapsed(ids:readonly unknown[]):Set<string>{
 const valid=new Set<string>();
 for(const id of ids){
  if(typeof id!=="string"||id==="all"||!/^[\w-]{1,128}$/.test(id))continue;
  valid.add(id);
  if(valid.size>=MAX_DRAWER_IDS)break;
 }
 return valid;
}
export function readDrawerCollapsed():Set<string>{
 if(typeof window==="undefined")return new Set();
 try{
  sessionDrawerCollapsed=mergeDrawerChanges(readDrawerStorage());
  // Flush only pending local changes after storage recovers. Preserve
  // unrelated changes made by another window since the failed write.
  if(pendingDrawerChanges.size){
   try{window.localStorage.setItem(DRAWER_COLLAPSE_KEY,JSON.stringify([...sessionDrawerCollapsed]));pendingDrawerChanges.clear();}catch{}
  }
  return new Set(sessionDrawerCollapsed);
 }catch{return new Set(sessionDrawerCollapsed);}
}
function readDrawerStorage():Set<string>{
 const raw=window.localStorage.getItem(DRAWER_COLLAPSE_KEY);
 if(!raw||raw.length>MAX_DRAWER_BYTES)return new Set();
 let parsed:unknown;
 try{parsed=JSON.parse(raw);}catch{return new Set();}
 return normalizedDrawerCollapsed(Array.isArray(parsed)?parsed:[]);
}
function mergeDrawerChanges(base:Set<string>):Set<string>{
 for(const [id,collapsed] of pendingDrawerChanges){if(collapsed)base.add(id);else base.delete(id);}
 return normalizedDrawerCollapsed([...base]);
}
export function saveDrawerCollapsed(ids:ReadonlySet<string>):void{
 if(typeof window==="undefined")return;
 const next=normalizedDrawerCollapsed([...ids]);
 for(const id of sessionDrawerCollapsed)if(!next.has(id))pendingDrawerChanges.set(id,false);
 for(const id of next)if(!sessionDrawerCollapsed.has(id))pendingDrawerChanges.set(id,true);
 sessionDrawerCollapsed=next;
 try{
  // A failed read must not replace an unknown shared snapshot.
  sessionDrawerCollapsed=mergeDrawerChanges(readDrawerStorage());
  window.localStorage.setItem(DRAWER_COLLAPSE_KEY,JSON.stringify([...sessionDrawerCollapsed]));
  pendingDrawerChanges.clear();
 }catch{/* Keep local changes until the next readable snapshot. */}
}

/** Reveal the current folder without expanding its children or siblings.
 * A drawer display action never modifies the saved folder hierarchy. */
export function revealFolderPath(folders:readonly Folder[],collapsed:ReadonlySet<string>,id:string):Set<string>{
 const next=new Set(collapsed);
 if(!folders.some(folder=>folder.id===id))return next;
 for(const ancestor of folderAncestors(folders,id))if(ancestor.id!==id)next.delete(ancestor.id);
 return next;
}

/** Collapse the selected branch and remember the state of all nested
 * subfolders. Leave unrelated branches unchanged. */
export function collapseFolderBranch(folders:readonly Folder[],collapsed:ReadonlySet<string>,root:string):Set<string>{
 const next=new Set(collapsed);
 if(root==="all"||!folders.some(folder=>folder.id===root))return next;
 const children=new Map<string,string[]>();
 for(const folder of folders){
  const parent=folderParent(folder);
  if(folder.id==="all"||folder.id===parent)continue;
  const list=children.get(parent)??[];list.push(folder.id);children.set(parent,list);
 }
 const pending=[root],visited=new Set<string>();
 while(pending.length){
  const id=pending.pop()!;
  if(visited.has(id))continue;
  visited.add(id);
  const branch=children.get(id);
  if(branch?.length){next.add(id);pending.push(...branch);}
 }
 return next;
}

/** Keyboard movement follows only currently visible rows. No saved folder
 * state is changed, and a collapsed/filtered descendant is never focused. */
export function drawerFolderFocusTarget(rows:readonly Pick<FolderNavigationRow,"folder">[],id:string,key:"ArrowUp"|"ArrowDown"|"Home"|"End"):string|null{
 const index=rows.findIndex(row=>row.folder.id===id);
 if(index<0||!rows.length||!["ArrowUp","ArrowDown","Home","End"].includes(key))return null;
 const next=key==="Home"?0:key==="End"?rows.length-1:key==="ArrowUp"?Math.max(0,index-1):Math.min(rows.length-1,index+1);
 return rows[next].folder.id;
}

/** Standard tree navigation: Right opens a branch or enters its first
 * visible child; Left closes an open branch or goes to its visible parent.
 * While searching, never change the persisted expansion state. */
export function drawerFolderHorizontalAction(
 rows:readonly FolderNavigationRow[],collapsed:ReadonlySet<string>,id:string,
 key:"ArrowLeft"|"ArrowRight",searching:boolean
):{kind:"focus"|"expand"|"collapse";id:string}|null{
 const index=rows.findIndex(row=>row.folder.id===id);
 if(index<0||(key!=="ArrowLeft"&&key!=="ArrowRight"))return null;
 const row=rows[index];
 const parent=folderParent(row.folder);
 if(key==="ArrowRight"){
  if(!row.hasChildren||id==="all")return null;
  if(!searching&&collapsed.has(id))return {kind:"expand",id};
  const child=rows[index+1];
  return child&&folderParent(child.folder)===id&&child.folder.id!==id?{kind:"focus",id:child.folder.id}:null;
 }
 if(id==="all")return null;
 if(row.hasChildren&&!searching&&!collapsed.has(id))return {kind:"collapse",id};
 return parent!==id&&rows.some(item=>item.folder.id===parent)?{kind:"focus",id:parent}:null;
}

/** A parent picker must never list the moving folder or its descendants.
 * Build exclusions once, retain the selected valid parent during filtering,
 * and keep the root as a usable destination even with no search matches. */
export function folderParentPickerRows(folders:readonly Folder[],movingId:string|undefined,parentId:string,search:string):FolderNavigationRow[]{
 const excluded=movingId?descendantFolderIds(folders,movingId):new Set<string>();
 const matches=new Set(folderNavigationRows(folders,new Set(),search).map(row=>row.folder.id));
 // Keep the selected allowed destination in its full tree context.
 if(!excluded.has(parentId)){
  for(const ancestor of folderAncestors(folders,parentId))matches.add(ancestor.id);
 }
 return folderNavigationRows(folders).filter(({folder})=>!excluded.has(folder.id)&&
   (folder.id==="all"||folder.id===parentId||matches.has(folder.id)));
}
/** Clickable path from root to the active folder. Do not expose a missing
 * ID or repeat a row from a corrupt legacy hierarchy. */
export function drawerFolderBreadcrumbs(folders:readonly Folder[],activeId:string):Folder[]{
 const root=folders.find(folder=>folder.id==="all");
 const chain=folderAncestors(folders,activeId);
 return [...(root?[root]:[]),...chain];
}
