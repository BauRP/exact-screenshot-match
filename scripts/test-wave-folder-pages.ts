import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {folderPageForAnchor,selectFolderPage,selectedFolderPages,paginateFolderNotes,validFolderNotePageSize,readFolderNotePageSize,saveFolderNotePageSize,readRememberedFolderPage,rememberFolderPage} from "../src/lib/folder-note-pages";
const notes=Array.from({length:30},(_,i)=>({id:"n"+i,body:"private-"+i}));
const first=paginateFolderNotes(notes,1);
assert.deepEqual(first.items.map(n=>n.id),notes.slice(0,12).map(n=>n.id));
assert.deepEqual([first.page,first.pageCount,first.total,first.from,first.to],[1,3,30,1,12]);
const second=paginateFolderNotes(notes,2);
assert.deepEqual([second.from,second.to,second.items.length],[13,24,12]);
const last=paginateFolderNotes(notes,999);
assert.deepEqual([last.page,last.from,last.to,last.items.length],[3,25,30,6]);
assert.equal(paginateFolderNotes(notes,-99).page,1);
assert.equal(paginateFolderNotes(notes,Number.NaN).page,1);
assert.equal(paginateFolderNotes(notes,2,24).items.length,6);
assert.equal(paginateFolderNotes(notes,1,48).pageCount,1);
assert.deepEqual(paginateFolderNotes([],2),{items:[],page:1,pageCount:1,size:12,total:0,from:0,to:0});
assert.equal(validFolderNotePageSize(150),12);
assert.equal(validFolderNotePageSize(24),24);
assert.deepEqual(notes.map(n=>n.id),Array.from({length:30},(_,i)=>"n"+i),"Pagination must not modify saved order");
const values=new Map<string,string>();
Object.defineProperty(globalThis,"window",{configurable:true,value:{localStorage:{
 getItem(key:string){return values.get(key)??null;},
 setItem(key:string,v:string){values.set(key,v);}
}}});
assert.equal(readFolderNotePageSize(),12);
assert.equal(saveFolderNotePageSize(24),24);
assert.equal(readFolderNotePageSize(),24);
values.set("wave.folder-page-size.v1","999");
assert.equal(readFolderNotePageSize(),12,"Corrupted UI preference must be ignored");
const ui=readFileSync("src/routes/index.tsx","utf8");
for(const marker of ["paginateFolderNotes(filteredNotes,folderPage,folderPageSize)","onPageChange={changeFolderPage}","notes={pagedNotes.items}","Страницы раздела","Страница", "Сколько заметок на странице","setFolderPage(1)"]){
 assert.ok(ui.includes(marker),marker);
}
assert.ok(ui.includes("readRememberedFolderPage(activeFolder,sort,folderPageSize)"));
assert.ok(ui.includes("rememberFolderPage(activeFolder,sort,folderPageSize,page)"));
assert.ok(ui.includes('aria-label="Перейти на страницу раздела"'));
assert.ok(ui.includes("Number.isSafeInteger(next)"));
console.log("Folder pages: deterministic order, bounds, filters, storage and navigation wiring verified");

assert.equal(readRememberedFolderPage("folder-a","manual",12),1);
assert.equal(rememberFolderPage("folder-a","manual",12,3),3);
assert.equal(readRememberedFolderPage("folder-a","manual",12),3);
assert.equal(readRememberedFolderPage("folder-b","manual",12),1,"Other folder must not inherit page");
assert.equal(readRememberedFolderPage("folder-a","date",12),1,"Different sort must not inherit page");
assert.equal(readRememberedFolderPage("folder-a","manual",24),1,"Other page size must not inherit page");
assert.equal(rememberFolderPage("folder-a","manual",12,-10),1);
assert.equal(readRememberedFolderPage("folder-a","manual",12),1);

assert.equal(folderPageForAnchor(25,24,50),2);
assert.equal(folderPageForAnchor(13,48,50),1);
assert.equal(folderPageForAnchor(49,12,30),3);
assert.equal(folderPageForAnchor(0,12,0),1);
const initialSelection=new Set(["n0","n29"]);
const pageSelection=selectFolderPage(initialSelection,second.items,true);
assert.equal(pageSelection.size,14);
assert.deepEqual([...initialSelection],["n0","n29"]);
assert.deepEqual([...selectFolderPage(pageSelection,second.items,false)],["n0","n29"]);
assert.ok(ui.includes("Выбрать страницу"));

import {folderSelectionSummary,retainFolderResultSelection} from "../src/lib/folder-note-pages";
const mixedSelection=new Set(["n0","n1","n13","outside"]);
assert.deepEqual(folderSelectionSummary(mixedSelection,notes,first.items),{onPage:2,otherPages:1,outsideResults:1});
assert.deepEqual(folderSelectionSummary(mixedSelection,notes.slice(12),second.items),{onPage:1,otherPages:0,outsideResults:3});
assert.deepEqual([...retainFolderResultSelection(mixedSelection,notes.slice(12))],["n13"]);
assert.deepEqual([...mixedSelection],["n0","n1","n13","outside"]);
assert.ok(ui.includes("Снять выбор вне результатов"));
assert.ok(ui.includes("folderPageForResize(pagedNotes.items,filteredNotes,pagedNotes.from,size)"));

const allResults=selectFolderPage(new Set(["outside"]),notes,true);
assert.equal(allResults.size,31);
assert.deepEqual([...selectFolderPage(allResults,notes,false)],["outside"]);
assert.ok(ui.includes("Выбрать все результаты"));
assert.ok(ui.includes("Снять выбор результатов"));

assert.deepEqual(selectedFolderPages(new Set(["n0","n13","n29","missing"]),notes,12),[1,2,3]);
assert.deepEqual(selectedFolderPages(new Set(["n0","n13","n29"]),notes.slice(12),12),[1,2]);
assert.deepEqual(selectedFolderPages(new Set(["n0","n13","n29"]),notes,24),[1,2]);
assert.deepEqual(selectedFolderPages(new Set(["missing"]),notes,12),[]);
assert.ok(ui.includes('aria-label="Следующая страница с выбранными заметками"'));
assert.ok(ui.includes('aria-label="Предыдущая страница с выбранными заметками"'));
assert.ok(ui.includes("Вне результатов выбрано"));

import {FOLDER_PAGE_MEMORY_KEY,forgetFolderPage} from "../src/lib/folder-note-pages";
rememberFolderPage("persistent-folder","manual",24,7);
assert.ok(values.get(FOLDER_PAGE_MEMORY_KEY)?.includes("persistent-folder"));
values.set(FOLDER_PAGE_MEMORY_KEY,JSON.stringify([["persistent-folder\u0000manual\u000024",5]]));
assert.equal(readRememberedFolderPage("persistent-folder","manual",24),5);
forgetFolderPage("persistent-folder");
assert.equal(readRememberedFolderPage("persistent-folder","manual",24),1);
values.set(FOLDER_PAGE_MEMORY_KEY,JSON.stringify([["broken",4],["bad\u0000manual\u000012",999999]]));
assert.equal(readRememberedFolderPage("bad","manual",12),1);
values.set(FOLDER_PAGE_MEMORY_KEY,JSON.stringify([["dup\u0000manual\u000012",2],["other\u0000manual\u000012",3],["dup\u0000manual\u000012",4]]));
assert.equal(readRememberedFolderPage("dup","manual",12),4);
rememberFolderPage("new","manual",12,5);
assert.deepEqual(JSON.parse(values.get(FOLDER_PAGE_MEMORY_KEY)!).map((row:any)=>row[0].split("\u0000")[0]),["other","dup","new"]);
assert.ok(ui.includes("forgetFolderPage(folder.id)"));

import {clampRememberedFolderPage} from "../src/lib/folder-note-pages";
rememberFolderPage("clamped","manual",12,8);
assert.equal(clampRememberedFolderPage("clamped","manual",12,3),3);
assert.equal(readRememberedFolderPage("clamped","manual",12),3);
assert.equal(clampRememberedFolderPage("clamped","manual",12,9),3);
assert.equal(clampRememberedFolderPage("clamped","manual",12,0),3);
assert.ok(ui.includes("if(!searchOpen)clampRememberedFolderPage(activeFolder,sort,folderPageSize,pagedNotes.pageCount)"));

{
 // A failed write with a readable but stale disk must not undo the last
 // page or page-size choice during the same session.
 const storage=window.localStorage;
 const originalSet=storage.setItem;
 let refuse=true;
 storage.setItem=(key:string,value:string)=>{if(refuse)throw Error("settings full");originalSet.call(storage,key,value);};
 try{
  rememberFolderPage("session-only","manual",12,4);
  assert.equal(readRememberedFolderPage("session-only","manual",12),4);
  rememberFolderPage("session-only","manual",12,5);
  assert.equal(readRememberedFolderPage("session-only","manual",12),5);
  saveFolderNotePageSize(48);
  assert.equal(readFolderNotePageSize(),48);
  forgetFolderPage("session-only");
  assert.equal(readRememberedFolderPage("session-only","manual",12),1);
  refuse=false;
  rememberFolderPage("session-recovered","manual",12,3);
  saveFolderNotePageSize(24);
  assert.equal(readRememberedFolderPage("session-recovered","manual",12),3);
  assert.equal(readFolderNotePageSize(),24);
  assert.ok(values.get(FOLDER_PAGE_MEMORY_KEY)?.includes("session-recovered"));
  assert.equal(values.get("wave.folder-page-size.v1"),"24");
 }finally{storage.setItem=originalSet;}
}

import {folderPageForNote} from "../src/lib/folder-note-pages";
{
 const ordered=Array.from({length:30},(_,index)=>({id:"card-"+index}));
 const moved=ordered.slice();
 [moved[11],moved[12]]=[moved[12],moved[11]];
 assert.equal(folderPageForNote(ordered,"card-11",12),1);
 assert.equal(folderPageForNote(moved,"card-11",12),2);
 assert.equal(folderPageForNote(moved,"card-12",12),1);
 assert.equal(folderPageForNote(moved,"card-11",24),1);
 assert.equal(folderPageForNote(moved,"missing",12),null);
 assert.equal(folderPageForNote([],"missing",12),null);
 assert.equal(ordered[11].id,"card-11");
}

{
 const storage=window.localStorage,originalSet=storage.setItem;
 let writes=0;
 storage.setItem=(key:string,value:string)=>{if(key===FOLDER_PAGE_MEMORY_KEY)writes++;originalSet.call(storage,key,value);};
 try{
  rememberFolderPage("no-duplicate-write","manual",12,3);
  assert.equal(writes,1);
  rememberFolderPage("no-duplicate-write","manual",12,3);
  assert.equal(writes,1);
  forgetFolderPage("not-present");
  assert.equal(writes,1);
  rememberFolderPage("no-duplicate-write","manual",12,4);
  assert.equal(writes,2);
  forgetFolderPage("no-duplicate-write");
  assert.equal(writes,3);
 }finally{storage.setItem=originalSet;}
}

// Recover pending page choices without replacing another window's newer entries.
{
 const storage=window.localStorage,write=storage.setItem,read=storage.getItem;
 let blocked=true;
 storage.setItem=(key:string,value:string)=>{if(blocked)throw Error("blocked");write.call(storage,key,value);};
 try{
  values.set(FOLDER_PAGE_MEMORY_KEY,JSON.stringify([["old\u0000manual\u000012",2]]));
  rememberFolderPage("local","manual",12,4);
  forgetFolderPage("old");
  values.set(FOLDER_PAGE_MEMORY_KEY,JSON.stringify([["old\u0000manual\u000012",3],["remote\u0000manual\u000012",7]]));
  blocked=false;
  rememberFolderPage("local","manual",12,5);
  assert.equal(readRememberedFolderPage("remote","manual",12),7);
  assert.equal(readRememberedFolderPage("old","manual",12),1);
  storage.getItem=()=>{throw Error("unreadable");};
  rememberFolderPage("local","manual",12,6);
  storage.getItem=read;
  assert.equal(readRememberedFolderPage("local","manual",12),6);
  assert.equal(readRememberedFolderPage("remote","manual",12),7);
  rememberFolderPage("local","manual",12,6);
  assert.equal(readRememberedFolderPage("local","manual",12),6);
 }finally{storage.getItem=read;storage.setItem=write;}
}

 // A deletion during a read outage covers unseen sort and page-size entries.
{
 const storage=window.localStorage,read=storage.getItem;
 try{
  values.set(FOLDER_PAGE_MEMORY_KEY,JSON.stringify([["remove-all\u0000manual\u000012",2]]));
  assert.equal(readRememberedFolderPage("remove-all","manual",12),2);
  storage.getItem=()=>{throw Error("read unavailable");};
  forgetFolderPage("remove-all");
  values.set(FOLDER_PAGE_MEMORY_KEY,JSON.stringify([["remove-all\u0000manual\u000012",2],["remove-all\u0000alpha\u000024",9],["keep-other\u0000manual\u000012",3]]));
  storage.getItem=read;
  assert.equal(readRememberedFolderPage("remove-all","alpha",24),1);
  assert.equal(readRememberedFolderPage("keep-other","manual",12),3);
  rememberFolderPage("keep-other","manual",12,3);
  assert.ok(!values.get(FOLDER_PAGE_MEMORY_KEY)?.includes("remove-all"));
 }finally{storage.getItem=read;}
}

import {exactFolderPageNumber,folderPageKeyboardTarget} from "../src/lib/folder-note-pages";
assert.equal(exactFolderPageNumber("12",20),12);
for(const raw of ["","0","1e1","2.5","-1","21"," 2","Infinity"])assert.equal(exactFolderPageNumber(raw,20),null);
assert.equal(folderPageKeyboardTarget(2,5,"PageUp"),1);
assert.equal(folderPageKeyboardTarget(2,5,"PageDown"),3);
assert.equal(folderPageKeyboardTarget(2,5,"Home"),1);
assert.equal(folderPageKeyboardTarget(2,5,"End"),5);
assert.equal(folderPageKeyboardTarget(5,5,"PageDown"),5);
assert.equal(folderPageKeyboardTarget(1,5,"PageUp"),1);
assert.equal(folderPageKeyboardTarget(0,5,"PageDown"),null);
assert.equal(folderPageKeyboardTarget(2,5,"ArrowLeft"),null);
assert.ok(ui.includes("folderPageKeyboardTarget(page,pageCount,event.key)"));
assert.ok(ui.includes("exactFolderPageNumber(event.currentTarget.value,pageCount)"));

import {folderPageShortcuts} from "../src/lib/folder-note-pages";
assert.deepEqual(folderPageShortcuts(1,20),[1,2,3]);
assert.deepEqual(folderPageShortcuts(7,20),[6,7,8]);
assert.deepEqual(folderPageShortcuts(20,20),[18,19,20]);
assert.deepEqual(folderPageShortcuts(1,1),[1]);
assert.deepEqual(folderPageShortcuts(0,20),[]);
assert.ok(ui.includes("folderPageShortcuts(page,pageCount)"));

for(const raw of ["１２","١٢","۱۲","1٢"])assert.equal(exactFolderPageNumber(raw,20),12);
for(const raw of ["١٢.٥","²","１e１","٢١"," ２"])assert.equal(exactFolderPageNumber(raw,20),null);
assert.deepEqual(folderPageShortcuts(1,2),[1,2]);
assert.deepEqual(folderPageShortcuts(2,3),[1,2,3]);
assert.ok(ui.includes('key={page+":"+pageCount}'));

import {invertFolderPageSelection} from "../src/lib/folder-note-pages";
{
 const original=new Set(["n0","n13","outside"]);
 const inverted=invertFolderPageSelection(original,[...first.items,first.items[0]]);
 assert.equal(inverted.has("n0"),false);
 assert.equal(inverted.has("n1"),true);
 assert.equal(inverted.has("n13"),true);
 assert.equal(inverted.has("outside"),true);
 assert.deepEqual([...invertFolderPageSelection(inverted,first.items)].sort(),[...original].sort());
 assert.deepEqual([...original],["n0","n13","outside"]);
}
assert.ok(ui.includes("invertFolderPageSelection(current,pagedNotes.items)"));

 {
  const storage=window.localStorage,write=storage.setItem;
  let blocked=true;
  storage.setItem=(key:string,value:string)=>{if(blocked)throw Error("blocked");write.call(storage,key,value);};
  try{
   saveFolderNotePageSize(48);
   assert.equal(readFolderNotePageSize(),48);
   blocked=false;
   assert.equal(readFolderNotePageSize(),48);
   assert.equal(values.get("wave.folder-page-size.v1"),"48");
   for(const invalid of [" 24","024","2.4e1","48.0"]){
    values.set("wave.folder-page-size.v1",invalid);
    assert.equal(readFolderNotePageSize(),12);
   }
  }finally{storage.setItem=write;}
 }

 {
  const storage=window.localStorage,write=storage.setItem;
  let blocked=true;
  storage.setItem=(key:string,value:string)=>{if(blocked)throw Error("blocked");write.call(storage,key,value);};
  try{
   rememberFolderPage("recover-read","manual",12,4);
   assert.equal(readRememberedFolderPage("recover-read","manual",12),4);
   blocked=false;
   assert.equal(readRememberedFolderPage("recover-read","manual",12),4);
   assert.ok(JSON.parse(values.get(FOLDER_PAGE_MEMORY_KEY)!).some((row:any)=>row[0]==="recover-read\u0000manual\u000012"&&row[1]===4));
  }finally{storage.setItem=write;}
 }

// A stale or ambiguous moved-card identity cannot jump to the wrong page.
{
 const records=Array.from({length:25},(_,i)=>({id:"unique-"+i}));
 assert.equal(folderPageForNote(records,"unique-24",12),3);
 assert.equal(folderPageForNote([...records,{id:"unique-24"}],"unique-24",12),null);
 assert.equal(folderPageForNote(records,"missing",12),null);
}

import {folderPageForResize} from "../src/lib/folder-note-pages";
{
 const records=Array.from({length:60},(_,i)=>({id:"resize-"+i}));
 const visible=records.slice(24,36);
 const moved=[...records.slice(0,24),...records.slice(25),records[24]];
 assert.equal(folderPageForResize(visible,moved,25,24),3);
 assert.equal(folderPageForResize(visible,records,25,24),2);
 assert.equal(folderPageForResize(visible,records.filter(n=>n.id!=="resize-24"),25,24),2);
 assert.equal(folderPageForResize([],[],0,48),1);
}

// Exact page entry rejects final line terminators as well as other
// non-digit characters. Keep the original non-multiline regex contract.
for(const raw of ["12\n","12\r","12\r\n","12\u2028","１２\u2029","١٢\n"])assert.equal(exactFolderPageNumber(raw,20),null);
assert.equal(exactFolderPageNumber("１２",20),12);

// An ambiguous anchor in the original view must not acquire a new identity
// just because a refresh removed one duplicate.
{
 const records=Array.from({length:60},(_,i)=>({id:"anchor-"+i}));
 const visible=[records[24],{id:records[24].id},...records.slice(26,36)];
 const moved=[...records.slice(0,24),...records.slice(25),records[24]];
 assert.equal(folderPageForResize(visible,moved,25,24),2);
 assert.equal(folderPageForResize(records.slice(24,36),moved,25,24),3);
}
