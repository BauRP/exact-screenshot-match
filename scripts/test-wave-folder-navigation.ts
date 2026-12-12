import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {folderDisplayPath,folderNavigationRows,expandFolderBranch} from "../src/lib/folder-navigation";
import type {Folder} from "../src/lib/folders-store";
const folders:Folder[]=[
 {id:"all",name:"Все",system:true},
 {id:"work",name:"Работа",system:true},
 {id:"a",name:"Проекты",parentId:"work"},
 {id:"b",name:"Android",parentId:"a"},
 {id:"c",name:"Личное"},
 {id:"d",name:"Идеи",parentId:"c"}
];
assert.equal(folderDisplayPath(folders,"b"),"Работа / Проекты / Android");
assert.deepEqual(folderNavigationRows(folders).map(r=>r.folder.id),["all","work","a","b","c","d"]);
assert.equal(folderNavigationRows(folders,new Set(["a"])).some(r=>r.folder.id==="b"),false);
assert.equal(folderNavigationRows(folders,new Set(["a"]),"Android").some(r=>r.folder.id==="b"),true,
 "Search must reveal a hidden descendant without changing collapse state");
assert.deepEqual(folderNavigationRows(folders,new Set(["work"]),"Android").map(r=>r.folder.id),["all","work","a","b"]);
assert.equal(folderNavigationRows(folders,new Set(["a"]),"no such folder").length,1);
assert.ok(folderNavigationRows(folders).find(r=>r.folder.id==="a")?.hasChildren);
assert.equal(folderNavigationRows(folders).find(r=>r.folder.id==="b")?.depth,2);
const cyclic:Folder[]=[{id:"x",name:"X",parentId:"y"},{id:"y",name:"Y",parentId:"x"}];
assert.equal(folderNavigationRows(cyclic).length,2,"Cycle must not recurse forever");
const home=readFileSync("src/routes/index.tsx","utf8");
const editor=readFileSync("src/routes/editor.$id.tsx","utf8");
for(const phrase of ["folderNavigationRows(folders,drawerCollapsed,drawerQuery)","Свернуть все","Развернуть все","Поиск папки","moveSearch","folderDisplayPath(folders,folder.id)"])
 assert.ok(home.includes(phrase),phrase);
assert.ok(editor.includes("folderNavigationRows(folders,new Set(),editorFolderQuery)"));

assert.ok(home.includes('aria-label="Найти родительскую папку"'));
assert.ok(home.includes('aria-label="Перейти в родительскую папку"'));
assert.ok(home.includes("parentPickerRows.map(({folder,path})"));
assert.ok(home.includes("folderParentPickerRows(folders,folderDialog.mode"));
assert.ok(home.includes("folderParentSearch"));
assert.ok(home.includes("folderAncestors(folders,activeFolder)"));
assert.ok(editor.includes('aria-label="Поиск папки в редакторе"'));
assert.ok(editor.includes("folderNavigationRows(folders,new Set(),editorFolderQuery)"));
assert.ok(editor.includes("max-h-[min(24rem,70dvh)]"));
console.log("Nested drawer, parent-picker search and editor folder navigation passed");

assert.deepEqual(folderNavigationRows(folders,new Set(),"ЛИЧНОЕ").map(r=>r.folder.id),
 ["all","c","d"],"Searching a parent opens the path and children");
const withYo=[{id:"all",name:"All"},{id:"x",name:"Ёжики"},{id:"y",name:"Планы",parentId:"x"}] as Folder[];
assert.deepEqual(folderNavigationRows(withYo,new Set(["x"]),"ежики").map(r=>r.folder.id),
 ["all","x","y"],"Russian Ё and Е must match without changing folder names");

// Search/collapse must remain stable when the stored order is not tree order.
const unsorted:Folder[]=[
 {id:"all",name:"Все"},
 {id:"leaf",name:"Цель",parentId:"middle"},
 {id:"top",name:"Документы"},
 {id:"middle",name:"Вложено",parentId:"top"},
];
assert.deepEqual(folderNavigationRows(unsorted).map(r=>r.folder.id),["all","top","middle","leaf"]);
assert.deepEqual(folderNavigationRows(unsorted,new Set(["top"]),"Цель").map(r=>r.folder.id),
 ["all","top","middle","leaf"]);
assert.equal(folderNavigationRows(unsorted).find(r=>r.folder.id==="leaf")?.path,
 "Документы / Вложено / Цель");

assert.deepEqual(folderNavigationRows(folders,new Set(),"  Проекты  Android ").map(r=>r.folder.id),["all","work","a","b"]);
assert.deepEqual(folderNavigationRows(folders,new Set(),"android проекты").map(r=>r.folder.id),["all","work","a","b"]);

const huge:Folder[]=[{id:"all",name:"Все"}];
for(let i=0;i<1000;i++)huge.push({
 id:"deep"+i,name:"Папка"+i,...(i===0?{}:{parentId:"deep"+(i-1)})
});
const deepRows=folderNavigationRows(huge);
assert.equal(deepRows.length,1001,"Large folder hierarchies must stay visible");
assert.equal(deepRows[deepRows.length-1].depth,6,"Drawer indent is capped");
assert.ok(deepRows[deepRows.length-1].path.includes("Папка999"));
assert.equal(folderNavigationRows(huge,new Set(["deep0"])).length,2);
assert.equal(folderNavigationRows(huge,new Set(["deep0"]),"папка0 папка999").length,1001);
const cyclicPath=folderNavigationRows([{id:"a",name:"A",parentId:"b"},{id:"b",name:"B",parentId:"a"}]);
assert.equal(cyclicPath.length,2);
assert.equal(cyclicPath[0].path,"B / A");
assert.equal(cyclicPath[1].path,"A / B");

assert.deepEqual(folderNavigationRows(folders,new Set(["work"]),"Работа/Проекты/Android").map(r=>r.folder.id),["all","work","a","b"]);
assert.deepEqual(folderNavigationRows(folders,new Set(), "Работа \\ Проекты \\ Android").map(r=>r.folder.id),["all","work","a","b"]);

import {folderNavigationQuery} from "../src/lib/folder-navigation";
assert.equal(folderNavigationQuery("  Работа / Проекты "), "работа проекты");
assert.equal(folderNavigationQuery(" / \\ "), "");
assert.ok(home.includes('aria-label="Очистить поиск папки"'));
assert.ok(home.includes('aria-label="Путь текущей папки"'));
assert.ok(home.includes("disabled={drawerSearching}"));

// Same-name destination folders must keep distinct full paths.
const twins=[{id:"all",name:"Все"},{id:"work",name:"Работа"},{id:"home",name:"Дом"},{id:"w",name:"Архив",parentId:"work"},{id:"h",name:"Архив",parentId:"home"}] as Folder[];
assert.deepEqual(folderNavigationRows(twins,new Set(),"архив").filter(row=>row.folder.name==="Архив").map(row=>row.path).sort(),["Дом / Архив","Работа / Архив"].sort());
assert.ok(home.includes("moveTarget.current=selectedNotes.map"));

import {parentFolderMoves} from "../src/lib/folder-navigation";
assert.deepEqual(parentFolderMoves(folders,[{id:"n1",folderId:"b"},{id:"n2",folderId:"d"},{id:"root",folderId:"all"}]),[
 {id:"n1",before:"b",after:"a"},{id:"n2",before:"d",after:"c"}
]);
assert.deepEqual(parentFolderMoves(folders,[{id:"root",folderId:"all"}]),[]);
assert.deepEqual(parentFolderMoves(folders,[{id:"n",folderId:"work"}]),[{id:"n",before:"work",after:"all"}]);
assert.equal(parentFolderMoves(folders,[{id:"n",folderId:"missing"}]),undefined);
assert.equal(parentFolderMoves(cyclic,[{id:"n",folderId:"x"}]),undefined);
assert.equal(parentFolderMoves(folders,[{id:"n",folderId:"b"},{id:"n",folderId:"d"}]),undefined);
assert.ok(home.includes("reverseNoteCardChanges(parentMoves)"));
assert.ok(editor.includes("if(!folderExists(folderId))throw Error"));

const brokenAbove:Folder[]=[{id:"leaf",name:"Leaf",parentId:"x"},{id:"x",name:"X",parentId:"y"},{id:"y",name:"Y",parentId:"x"}];
assert.equal(parentFolderMoves(brokenAbove,[{id:"n",folderId:"leaf"}]),undefined);
assert.equal(parentFolderMoves([{id:"leaf",name:"Leaf",parentId:"x"},{id:"x",name:"X",parentId:"missing"}],[{id:"n",folderId:"leaf"}]),undefined);
assert.ok(editor.includes("resolveEditorPlacement(initial,getNote(id),placement)"));
assert.ok(editor.includes("folderExists(placement.folderId)"));
assert.ok(editor.includes("aria-pressed={pinned}"));
assert.ok(home.includes('+" к переносу"'));

const collapsed=new Set(["work","a","b","c","d"]);
assert.deepEqual([...expandFolderBranch(folders,collapsed,"a")],["c","d"]);
assert.deepEqual([...collapsed],["work","a","b","c","d"]);
assert.deepEqual([...expandFolderBranch(folders,collapsed,"missing")],[...collapsed]);
assert.deepEqual([...expandFolderBranch(cyclic,new Set(["x","y","other"]),"x")],["other"]);
assert.ok(home.includes("expandFolderBranch(folders,current,activeFolder)"));

import {readDrawerCollapsed,saveDrawerCollapsed,DRAWER_COLLAPSE_KEY} from "../src/lib/folder-navigation";
const drawerStorage=new Map<string,string>();
const oldWindow=Object.getOwnPropertyDescriptor(globalThis,"window");
Object.defineProperty(globalThis,"window",{configurable:true,value:{localStorage:{getItem:(k:string)=>drawerStorage.get(k)??null,setItem:(k:string,v:string)=>drawerStorage.set(k,v)}}});
saveDrawerCollapsed(new Set(["all","a","b"]));
assert.deepEqual([...readDrawerCollapsed()],["a","b"]);
drawerStorage.set(DRAWER_COLLAPSE_KEY,JSON.stringify(["a","a",null,7,"all",""]));
assert.deepEqual([...readDrawerCollapsed()],["a"]);
drawerStorage.set(DRAWER_COLLAPSE_KEY,"not-json");
assert.equal(readDrawerCollapsed().size,0);
if(oldWindow)Object.defineProperty(globalThis,"window",oldWindow);else Reflect.deleteProperty(globalThis,"window");

import {revealFolderPath,collapseFolderBranch} from "../src/lib/folder-navigation";
const branchFolders:Folder[]=[{id:"all",name:"All"},{id:"a",name:"A"},{id:"b",name:"B",parentId:"a"},{id:"c",name:"C",parentId:"b"},{id:"d",name:"D",parentId:"c"},{id:"other",name:"Other"},{id:"otherChild",name:"Child",parentId:"other"}];
const branchCollapsed=new Set(["a","b","c","other"]);
assert.deepEqual([...revealFolderPath(branchFolders,branchCollapsed,"c")],["c","other"]);
assert.deepEqual([...branchCollapsed],["a","b","c","other"]);
assert.deepEqual([...collapseFolderBranch(branchFolders,new Set(["other"]),"b")],["other","b","c"]);
assert.deepEqual([...collapseFolderBranch(branchFolders,new Set(["other"]),"missing")],["other"]);
assert.deepEqual([...collapseFolderBranch(cyclic,new Set(["other"]),"x")].sort(),["other","x","y"]);
assert.ok(folderNavigationRows(branchFolders,revealFolderPath(branchFolders,branchCollapsed,"c")).some(row=>row.folder.id==="c"));
assert.ok(!folderNavigationRows(branchFolders,revealFolderPath(branchFolders,branchCollapsed,"c")).some(row=>row.folder.id==="d"));
assert.ok(home.includes("revealFolderPath(folders,current,activeFolder)"));
assert.ok(home.includes("collapseFolderBranch(folders,revealFolderPath(folders,current,activeFolder),activeFolder)"));

import {drawerFolderFocusTarget} from "../src/lib/folder-navigation";
{
 const visible=folderNavigationRows(folders,new Set(["a"]));
 assert.equal(drawerFolderFocusTarget(visible,"a","ArrowDown"),"c","Skip collapsed descendants");
 assert.equal(drawerFolderFocusTarget(visible,"c","ArrowUp"),"a");
 assert.equal(drawerFolderFocusTarget(visible,"c","Home"),"all");
 assert.equal(drawerFolderFocusTarget(visible,"a","End"),"d");
 assert.equal(drawerFolderFocusTarget(visible,"d","ArrowDown"),"d");
 assert.equal(drawerFolderFocusTarget(visible,"b","ArrowUp"),null);
 assert.equal(drawerFolderFocusTarget([],"a","Home"),null);
 assert.equal(drawerFolderFocusTarget(visible,"a","invalid" as any),null);
 assert.ok(home.includes("drawerFolderFocusTarget(drawerRows,folder.id,key)"));
 assert.ok(home.includes('button.scrollIntoView({block:"nearest",inline:"nearest"})'));
}

assert.deepEqual(folderNavigationRows(folders,new Set(),"Работа／Проекты／Android").map(row=>row.folder.id),["all","work","a","b"]);
{
 const previous=Object.getOwnPropertyDescriptor(globalThis,"window");
 let stored:string|null=null,blocked=false;
 Object.defineProperty(globalThis,"window",{configurable:true,value:{localStorage:{
  getItem:()=>{if(blocked)throw Error("blocked");return stored;},
  setItem:(_key:string,value:string)=>{if(blocked)throw Error("blocked");stored=value;}
 }}});
 try{
  const allIds=new Set(["work","home",...Array.from({length:1000},(_,i)=>"folder-"+String(i).padStart(4,"0")+"x".repeat(117))]);
  saveDrawerCollapsed(allIds);
  assert.deepEqual([...readDrawerCollapsed()],[...allIds]);
  blocked=true;
  saveDrawerCollapsed(new Set(["work","a"]));
  const snapshot=readDrawerCollapsed();snapshot.clear();
  assert.deepEqual([...readDrawerCollapsed()],["work","a"]);
  blocked=false;
  assert.deepEqual([...readDrawerCollapsed()],["work","a"]);
  saveDrawerCollapsed(new Set(["a","b"]));
  assert.deepEqual([...readDrawerCollapsed()],["a","b"]);
 }finally{if(previous)Object.defineProperty(globalThis,"window",previous);else Reflect.deleteProperty(globalThis,"window");}
}

{
 const deep:Folder[]=[{id:"all",name:"All"},...Array.from({length:1000},(_,i)=>({id:"f"+i,name:"F"+i,parentId:i?"f"+(i-1):"all"}))];
 const notes=Array.from({length:2000},(_,i)=>({id:"n"+i,folderId:"f999"}));
 const moves=parentFolderMoves(deep,notes)!;
 assert.equal(moves.length,2000);assert.ok(moves.every(m=>m.before==="f999"&&m.after==="f998"));
 assert.equal(parentFolderMoves([...deep,{id:"loop",name:"Loop",parentId:"loop2"},{id:"loop2",name:"Loop 2",parentId:"loop"}],[...notes,{id:"bad",folderId:"loop"}]),undefined);
}

// Restore local drawer changes without losing another window's unrelated changes.
{
 const previous=Object.getOwnPropertyDescriptor(globalThis,"window");
 let stored=JSON.stringify(["a","b"]),blocked=false;
 Object.defineProperty(globalThis,"window",{configurable:true,value:{localStorage:{
  getItem:()=>stored,setItem:(_key:string,value:string)=>{if(blocked)throw Error("blocked");stored=value;}
 }}});
 try{
  assert.deepEqual([...readDrawerCollapsed()],["a","b"]);
  blocked=true;saveDrawerCollapsed(new Set(["b","local"]));
  stored=JSON.stringify(["a","b","remote"]);
  assert.deepEqual([...readDrawerCollapsed()].sort(),["b","local","remote"]);
  blocked=false;saveDrawerCollapsed(new Set(["local","remote"]));
  assert.deepEqual(JSON.parse(stored).sort(),["local","remote"]);
 }finally{if(previous)Object.defineProperty(globalThis,"window",previous);else Reflect.deleteProperty(globalThis,"window");}
}

import {drawerFolderHorizontalAction} from "../src/lib/folder-navigation";
{
 const hidden=new Set(["a"]),visible=folderNavigationRows(folders,hidden);
 assert.deepEqual(drawerFolderHorizontalAction(visible,hidden,"a","ArrowRight",false),{kind:"expand",id:"a"});
 assert.deepEqual(drawerFolderHorizontalAction(visible,hidden,"a","ArrowLeft",false),{kind:"focus",id:"work"});
 const opened=folderNavigationRows(folders);
 assert.deepEqual(drawerFolderHorizontalAction(opened,new Set(),"a","ArrowRight",false),{kind:"focus",id:"b"});
 assert.deepEqual(drawerFolderHorizontalAction(opened,new Set(),"a","ArrowLeft",false),{kind:"collapse",id:"a"});
 assert.deepEqual(drawerFolderHorizontalAction(opened,new Set(),"b","ArrowLeft",false),{kind:"focus",id:"a"});
 assert.equal(drawerFolderHorizontalAction(opened,new Set(),"b","ArrowRight",false),null);
 const searched=folderNavigationRows(folders,hidden,"Android");
 assert.deepEqual(drawerFolderHorizontalAction(searched,hidden,"a","ArrowRight",true),{kind:"focus",id:"b"});
 assert.deepEqual(drawerFolderHorizontalAction(searched,hidden,"a","ArrowLeft",true),{kind:"focus",id:"work"});
 assert.deepEqual([...hidden],["a"]);
 assert.equal(drawerFolderHorizontalAction(visible,hidden,"missing","ArrowRight",false),null);
 assert.ok(home.includes("drawerFolderHorizontalAction(drawerRows,drawerCollapsed,folder.id,key,drawerSearching)"));
}

// Breadcrumbs copied from navigation and typographic hyphens share the same search semantics.
{
 const named:Folder[]=[...folders,{id:"release",name:"Релиз — Android",parentId:"a"}];
 const hidden=new Set(["a"]);
 assert.deepEqual(folderNavigationRows(named,hidden,"Работа › Проекты › релиз-android").map(row=>row.folder.id),["all","work","a","release"]);
 assert.deepEqual(folderNavigationRows(named,hidden,"Релиз → Android").map(row=>row.folder.id),["all","work","a","release"]);
 assert.deepEqual([...hidden],["a"]);
 assert.equal(folderNavigationQuery("𐐨".repeat(121)),"𐐨".repeat(120));
}

import {folderParentPickerRows,drawerFolderBreadcrumbs} from "../src/lib/folder-navigation";
{
 assert.deepEqual(folderParentPickerRows(folders,"a","work","Android").map(row=>row.folder.id),["all","work"]);
 assert.deepEqual(folderParentPickerRows(folders,"a","c","missing").map(row=>row.folder.id),["all","c"]);
 assert.deepEqual(folderParentPickerRows(folders,undefined,"all","Android").map(row=>row.folder.id),["all","work","a","b"]);
 assert.deepEqual(folderParentPickerRows(folders,"a","work","").map(row=>row.folder.id),["all","work","c","d"]);
 assert.deepEqual(drawerFolderBreadcrumbs(folders,"b").map(folder=>folder.id),["all","work","a","b"]);
 assert.deepEqual(drawerFolderBreadcrumbs(folders,"missing").map(folder=>folder.id),["all"]);
 assert.deepEqual(drawerFolderBreadcrumbs(folders,"all").map(folder=>folder.id),["all"]);
 assert.ok(home.includes('aria-label="Создать папку в текущем разделе"'));
 assert.ok(home.includes('aria-label="Будущий путь папки"'));
 assert.ok(home.includes("drawerBreadcrumbs.map"));
}

// A filtered parent picker keeps the selected destination in its tree context.
assert.deepEqual(folderParentPickerRows(folders,undefined,"b","missing").map(row=>row.folder.id),["all","work","a","b"]);
assert.deepEqual(folderParentPickerRows(folders,undefined,"b","Идеи").map(row=>row.folder.id),["all","work","a","b","c","d"]);
assert.deepEqual(folderParentPickerRows(folders,"a","b","missing").map(row=>row.folder.id),["all"]);

 // Full breadcrumbs include the root label. The same copied path works
 // in the drawer and in the parent picker without modifying collapsed state.
 {
  const collapsed=new Set(["work","a"]);
  assert.deepEqual(folderNavigationRows(folders,collapsed,"Все / Работа / Проекты / Android").map(row=>row.folder.id),["all","work","a","b"]);
  assert.deepEqual(folderNavigationRows(folders,collapsed,"Все › Личное › Идеи").map(row=>row.folder.id),["all","c","d"]);
  assert.deepEqual(folderNavigationRows(folders,collapsed,"Все /").map(row=>row.folder.id),["all"]);
  assert.deepEqual(folderNavigationRows(folders,collapsed,"Все").map(row=>row.folder.id),["all"]);
  assert.deepEqual(folderParentPickerRows(folders,"a","c","Все / Личное / Идеи").map(row=>row.folder.id),["all","c","d"]);
  assert.deepEqual([...collapsed],["work","a"]);
 }

 // Complete copied paths resolve the correct branch even if another branch
 // contains identical words in reverse order or in a longer folder name.
 {
  const additional:Folder[]=[...folders,{id:"reverse",name:"Android"},{id:"reverseChild",name:"Проекты",parentId:"reverse"},{id:"reverseLeaf",name:"Работа",parentId:"reverseChild"},{id:"long",name:"Android backup",parentId:"a"}];
  const collapsed=new Set(["a","reverse"]);
  assert.deepEqual(folderNavigationRows(additional,collapsed,"Все / Работа / Проекты / Android").map(row=>row.folder.id),["all","work","a","b"]);
  assert.deepEqual(folderNavigationRows(additional,collapsed,"Android / Проекты / Работа").map(row=>row.folder.id),["all","reverse","reverseChild","reverseLeaf"]);
  assert.ok(folderNavigationRows(additional,collapsed,"Android").some(row=>row.folder.id==="long"));
  assert.deepEqual([...collapsed],["a","reverse"]);
 }

{
 const additional:Folder[]=[...folders,{id:"android-backup",name:"Android backup",parentId:"a"},{id:"other-android",name:"Android",parentId:"c"}];
 const collapsed=new Set(["a","c"]);
 for(const q of ["Все / Работа / Проекты / Android /","Работа / Проекты / Android ›","/ Работа / Проекты / Android /"]){
  assert.deepEqual(folderNavigationRows(additional,collapsed,q).map(row=>row.folder.id),["all","work","a","b"]);
 }
 assert.deepEqual([...collapsed],["a","c"]);
}

 // NFKC separators and edge separators also work with an explicit root.
 {
  const extra:Folder[]=[...folders,{id:"backup",name:"Android backup",parentId:"a"},{id:"other",name:"Android",parentId:"c"}];
  const collapsed=new Set(["a","c"]);
  for(const query of ["／Все／Работа／Проекты／Android／","/ Все / Работа / Проекты / Android /","Все／Работа／Проекты／Android","／Все／"]){
   const expected=query==="／Все／"?["all"]:["all","work","a","b"];
   assert.deepEqual(folderNavigationRows(extra,collapsed,query).map(row=>row.folder.id),expected,query);
  }
  assert.deepEqual(folderParentPickerRows(extra,undefined,"all","／Все／Работа／Проекты／Android／").map(row=>row.folder.id),["all","work","a","b"]);
  assert.deepEqual([...collapsed],["a","c"]);
 }

 // Reopening the drawer after a temporary storage failure saves the
 // local expansion change without requiring another click.
 {
  const previous=Object.getOwnPropertyDescriptor(globalThis,"window");
  let stored=JSON.stringify(["a","b"]),blocked=false;
  Object.defineProperty(globalThis,"window",{configurable:true,value:{localStorage:{
   getItem:()=>stored,setItem:(_key:string,value:string)=>{if(blocked)throw Error("blocked");stored=value;}
  }}});
  try{
   readDrawerCollapsed();blocked=true;saveDrawerCollapsed(new Set(["b","local"]));
   stored=JSON.stringify(["a","b","remote"]);blocked=false;
   assert.deepEqual([...readDrawerCollapsed()].sort(),["b","local","remote"]);
   assert.deepEqual(JSON.parse(stored).sort(),["b","local","remote"]);
  }finally{if(previous)Object.defineProperty(globalThis,"window",previous);else Reflect.deleteProperty(globalThis,"window");}
 }

 {
  const name="a".repeat(120);
  const long:Folder[]=[...folders,{id:"long-parent",name,parentId:"work"},{id:"long-child",name:"leaf",parentId:"long-parent"}];
  assert.ok(folderNavigationRows(long,new Set(),name).some(row=>row.folder.id==="long-parent"));
  assert.deepEqual(folderNavigationRows(long,new Set(),name+"missing").map(row=>row.folder.id),["all"]);
  assert.deepEqual(folderNavigationRows(long,new Set(),"Все / Работа / "+name+" / leaf").map(row=>row.folder.id),["all","work","long-parent","long-child"]);
 }

// An explicit root path must not fall back to an unrelated branch with the same words.
{
 const extra:Folder[]=[...folders,{id:"reverse-root",name:"Проекты"},{id:"reverse-leaf",name:"Работа",parentId:"reverse-root"}];
 assert.deepEqual(folderNavigationRows(extra,new Set(["work"]),"Все / Работа / Про").map(row=>row.folder.id),["all","work","a"]);
 assert.deepEqual(folderNavigationRows(extra,new Set(),"Все / Проекты / Android").map(row=>row.folder.id),["all"]);
 assert.deepEqual(folderNavigationRows(extra,new Set(),"Все / Работа // Проекты").map(row=>row.folder.id),["all"]);
 assert.ok(folderNavigationRows(extra,new Set(),"Проекты Работа").some(row=>row.folder.id==="reverse-leaf"));
}

// Relative breadcrumbs select ordered suffixes before ordinary word search.
{
 const extra:Folder[]=[...folders,{id:"reverse-parent",name:"Android"},{id:"reverse-child",name:"Проекты",parentId:"reverse-parent"},{id:"backup",name:"Android backup",parentId:"a"},{id:"nonadjacent",name:"Android",parentId:"d"}];
 const collapsed=new Set(["work","a","reverse-parent"]);
 assert.deepEqual(folderNavigationRows(extra,collapsed,"Проекты / Android").map(r=>r.folder.id),["all","work","a","b"]);
 const partial=folderNavigationRows(extra,collapsed,"Проекты / And").map(r=>r.folder.id);
 assert.deepEqual(partial,["all","work","a","b","backup"]);
 assert.ok(folderNavigationRows(extra,collapsed,"Android Проекты").some(r=>r.folder.id==="reverse-child"));
 assert.deepEqual([...collapsed],["work","a","reverse-parent"]);
}

// A broken relative breadcrumb must not fall back to unrelated word matches.
{
 const collapsed=new Set(["work"]);
 for(const query of ["Работа // Проекты","Проекты / / Android","Проекты ／／ Android"]){
  assert.deepEqual(folderNavigationRows(folders,collapsed,query).map(r=>r.folder.id),["all"],query);
 }
 assert.deepEqual(folderNavigationRows(folders,collapsed,"/ Проекты / Android /").map(r=>r.folder.id),["all","work","a","b"]);
 assert.deepEqual([...collapsed],["work"]);
}
