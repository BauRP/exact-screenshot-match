import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
const store=readFileSync("src/lib/notes-store.ts","utf8");
const home=readFileSync("src/routes/index.tsx","utf8");
for(const name of ["moveSelectedNotesToFolder","setSelectedNotesCardColor"]){
 const start=store.indexOf("export function "+name);
 assert.ok(start>=0,name);
 const end=store.indexOf("\n}",start);
 const chunk=store.slice(start,end);
 assert.ok(chunk.includes("persistNotes(next);"),name+" must persist");
 assert.ok(chunk.indexOf("persistNotes(next);")<chunk.indexOf("commit({notes:next"),name+" must not mutate view before save");
}
assert.ok(home.includes("moveSelectedNotesToFolder(selectedNotes.map(note=>note.id),folder.id)"));
assert.ok(home.includes("setSelectedNotesCardColor(selectedNotes.map(note=>note.id),color||undefined)"));
assert.ok(!home.includes("selectedNotes.forEach(note=>updateNote(note.id,{folderId:folder.id}))"));
console.log("Atomic folder move and color updates wired to one durable write");

const storage=new Map<string,string>();let writes=0,fail=false;
const localStorageMock={
 getItem(k:string){return storage.get(k)??null},
 setItem(k:string,v:string){if(k==="sn.notes.v1"){if(fail)throw Error("quota");writes++;}storage.set(k,v);},
 removeItem(k:string){storage.delete(k);}
};
Object.defineProperty(globalThis,"localStorage",{configurable:true,value:localStorageMock});
Object.defineProperty(globalThis,"window",{configurable:true,value:{localStorage:localStorageMock}});
const db=await import("../src/lib/notes-store");
const folders=await import("../src/lib/folders-store");
const target=folders.addFolder("Target");
const a=db.createNote({title:"A",body:"<p>A</p>",cardColor:"#FDE68A"});
const b=db.createNote({title:"B",body:"<p>B</p>",folderId:"all"});
const colorUndo=db.noteCardUndoEntries([a,b],"cardColor","#303947");
assert.equal(db.setSelectedNotesCardColor([a.id,b.id],"#303947"),2);
db.updateNote(a.id,{title:"Changed title"});
assert.equal(db.undoNoteCardChanges("cardColor",colorUndo),2);
assert.equal(db.getNote(a.id)?.cardColor,"#FDE68A");
assert.equal(db.getNote(b.id)?.cardColor,undefined);
assert.equal(db.getNote(a.id)?.title,"Changed title");
const folderUndo=db.noteCardUndoEntries([db.getNote(a.id)!,db.getNote(b.id)!],"folderId",target.id);
assert.equal(db.moveSelectedNotesToFolder([a.id,b.id],target.id),2);
assert.equal(db.undoNoteCardChanges("folderId",folderUndo),2);
assert.equal(db.getNote(a.id)?.folderId,"all");
assert.equal(db.getNote(b.id)?.folderId,"all");
assert.equal(db.moveSelectedNotesToFolder([a.id,b.id],target.id),2);
db.moveSelectedNotesToFolder([a.id],"all");
const beforeStale=writes;
assert.throws(()=>db.undoNoteCardChanges("folderId",folderUndo),/уже изменена/);
assert.equal(writes,beforeStale);
assert.equal(db.getNote(b.id)?.folderId,target.id);
const oldFolderUndo=db.noteCardUndoEntries([db.getNote(b.id)!],"folderId","all");
db.moveSelectedNotesToFolder([b.id],"all");
folders.deleteFolder(target.id);
assert.throws(()=>db.undoNoteCardChanges("folderId",oldFolderUndo),/папка/);
const beforeFailed=storage.get("sn.notes.v1");
const failureUndo=db.noteCardUndoEntries([db.getNote(a.id)!],"cardColor","#303947");
db.setSelectedNotesCardColor([a.id],"#303947");
const saved=storage.get("sn.notes.v1");
fail=true;
assert.throws(()=>db.undoNoteCardChanges("cardColor",failureUndo),/Unable to save notes/);
assert.equal(storage.get("sn.notes.v1"),saved);
assert.notEqual(saved,beforeFailed);
assert.ok(home.includes('label:redo?"Повторить":"Отменить"'));
assert.ok(home.includes('undoNoteCardChanges(field,entries)'));
