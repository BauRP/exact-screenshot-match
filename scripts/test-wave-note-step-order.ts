import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
const saved=new Map<string,string>();
let refuseSort=false;
let writes=0;
Object.defineProperty(globalThis,"window",{configurable:true,value:{localStorage:{
 getItem(key:string){return saved.get(key)??null;},
 setItem(key:string,value:string){
  if(refuseSort&&key==="sn.sort.v1")throw Error("sort rejected");
  if(key==="sn.notes.v1")writes++;
  saved.set(key,value);
 },
 removeItem(key:string){saved.delete(key);}
}}});
const db=await import("../src/lib/notes-store");
const a=db.createNote({title:"A",body:"A",folderId:"work"});
const b=db.createNote({title:"B",body:"B",folderId:"work"});
const c=db.createNote({title:"C",body:"C",folderId:"work"});
const d=db.createNote({title:"D",body:"D",folderId:"work"});
const other=db.createNote({title:"Other",body:"Other",folderId:"home"});
const pinned=db.createNote({title:"Pinned",body:"Pinned",folderId:"work",pinned:true});
db.setSort("alpha");
const order=()=>JSON.parse(saved.get("sn.notes.v1")!).filter((n:any)=>!n.pinned&&n.folderId==="work")
 .sort((x:any,y:any)=>x.manualOrder-y.manualOrder).map((x:any)=>x.title);
const beforeWrites=writes;
const initialBytes=saved.get("sn.notes.v1");
assert.equal(db.moveSelectedNotesByOne([b.id,"deleted-note"],"up"),0);
assert.equal(db.moveSelectedNotesByOne([b.id,b.id],"up"),0);
assert.equal(saved.get("sn.notes.v1"),initialBytes);
assert.equal(writes,beforeWrites);
assert.equal(db.moveSelectedNotesByOne([b.id,c.id],"up"),2);
assert.equal(writes,beforeWrites+1,"Two selected notes persist in one write");
assert.deepEqual(order(),["B","C","A","D"]);
assert.equal(db.moveSelectedNotesByOne([b.id,c.id],"up"),0);
assert.equal(writes,beforeWrites+1,"No-op doesn't write");
assert.equal(db.moveSelectedNotesByOne([b.id,c.id],"down"),2);
assert.deepEqual(order(),["A","B","C","D"]);
assert.equal(db.moveSelectedNotesByOne([b.id,c.id],"down"),2);
assert.deepEqual(order(),["A","D","B","C"]);
assert.equal(db.moveSelectedNotesByOne([b.id,c.id],"down"),0);
assert.equal(db.moveSelectedNotesByOne([other.id],"up"),0);
assert.equal(db.moveSelectedNotesByOne([pinned.id],"down"),0);
assert.equal(db.moveSelectedNotesByOne([a.id],"sideways" as any),0);
const ui=readFileSync("src/routes/index.tsx","utf8");
for(const term of ["moveSelectedNotesByOne([...selected]","Выбранные на одну выше","Выбранные на одну ниже","Переместить на уровень выше"])
 assert.ok(ui.includes(term),term);
console.log("Multi-selection moves one position in own folder/pin group, atomically with rollback");

 // Interleaved folder slots must remain fixed, not regroup into contiguous
 // folders when reordering from the All Notes view.
 const between=db.createNote({title:"B middle",body:"Other",folderId:"home"});
 db.setSort("alpha");
 const allSorted=()=>db.sortNotes(JSON.parse(saved.get("sn.notes.v1")!),"manual");
 const baseline=db.sortNotes(JSON.parse(saved.get("sn.notes.v1")!),"alpha");
 const slots=baseline.map((n:any)=>n.folderId==="work"&&!n.pinned?"work":n.id);
 assert.ok(db.moveSelectedNotesByOne([c.id],"up")>0);
 assert.deepEqual(allSorted().map(n=>n.folderId==="work"&&!n.pinned?"work":n.id),slots);
 assert.ok(db.moveSelectedNotesToEdge([d.id],"top")>0);
 assert.deepEqual(allSorted().map(n=>n.folderId==="work"&&!n.pinned?"work":n.id),slots);
 assert.ok(allSorted().some(n=>n.id===between.id));

// Single-card reorder must also preserve interleaved folder slots.
 db.setSort("alpha");
 const singleBaseline=db.sortNotes(JSON.parse(saved.get("sn.notes.v1")!),"alpha");
 const singleSlots=singleBaseline.map(n=>n.folderId==="work"&&!n.pinned?"work":n.id);
 const singleWrites=writes;
 assert.equal(db.moveNoteBefore(a.id,b.id),false,"Already before the next sibling is a no-op");
 assert.equal(writes,singleWrites);
 assert.equal(db.moveNoteBefore(d.id,a.id),true);
 assert.deepEqual(allSorted().map(n=>n.folderId==="work"&&!n.pinned?"work":n.id),singleSlots);
 // Undo restores the exact old ranks and sort but preserves later text.
 db.setSort("alpha");
 const originalOrder=db.captureNoteOrder();
 assert.equal(db.moveNoteBefore(d.id,a.id),true);
 const changedOrder=db.captureNoteOrder();
 db.updateNote(a.id,{body:"edited later"});
 const historyWrites=writes;
 assert.equal(db.restoreNoteOrder(changedOrder,originalOrder),true);
 assert.equal(writes,historyWrites+1);
 assert.equal(saved.get("sn.sort.v1"),"alpha");
 assert.equal(db.getNote(a.id)?.body,"edited later");
 assert.equal(db.restoreNoteOrder(originalOrder,changedOrder),true);
 assert.equal(saved.get("sn.sort.v1"),"manual");
 assert.equal(db.getNote(a.id)?.body,"edited later");
 assert.deepEqual(db.captureNoteOrder(),changedOrder);
 db.setSelectedNotesPinned([a.id],true);
 const staleWrites=writes;
 assert.throws(()=>db.restoreNoteOrder(changedOrder,originalOrder),/Порядок заметок изменился/);
 assert.equal(writes,staleWrites);
 db.setSelectedNotesPinned([a.id],false);
 assert.ok(ui.includes("restoreNoteOrder(expected,target)"));
 // Sort undo/redo is a preference-only transaction and keeps manual ranks.
 const sortBytes=saved.get("sn.notes.v1"),sortWrites=writes;
 assert.equal(db.setSortIfCurrent("manual","created"),true);
 assert.equal(saved.get("sn.sort.v1"),"created");
 assert.equal(db.setSortIfCurrent("created","manual"),true);
 assert.equal(saved.get("sn.sort.v1"),"manual");
 assert.equal(db.setSortIfCurrent("manual","manual"),false);
 assert.throws(()=>db.setSortIfCurrent("created","alpha"),/Сортировка уже изменена/);
 assert.equal(saved.get("sn.notes.v1"),sortBytes);
 assert.equal(writes,sortWrites);
 assert.ok(ui.includes("onSort={changeSortWithHistory}"));
 assert.equal(ui.split("onChoose={onSort}").length-1,4,"Every sort item receives the parent callback");
 // Restore the original failure scenario: A must have a following sibling.
 // A failed durable write is intentionally terminal for this store session.
const oldBytes=saved.get("sn.notes.v1"),oldSort=saved.get("sn.sort.v1");
refuseSort=true;
assert.throws(()=>db.moveSelectedNotesByOne([a.id],"down"),/Unable to save notes/);
assert.equal(saved.get("sn.notes.v1"),oldBytes,"Failed preference write must roll back saved rank order");
assert.equal(saved.get("sn.sort.v1"),oldSort,"A failed move must leave sort preference intact");

assert.throws(()=>db.createNote({title:"Blocked",body:"must not write"}),/Writes are blocked/);
assert.equal(saved.get("sn.notes.v1"),oldBytes);
