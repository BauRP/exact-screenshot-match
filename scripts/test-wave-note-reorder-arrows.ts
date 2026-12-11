import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
const card=readFileSync("src/components/NoteCard.tsx","utf8");
const home=readFileSync("src/routes/index.tsx","utf8");
for(const term of ["onMoveUp","onMoveDown","canMoveUp","canMoveDown","Переместить заметку выше","Переместить заметку ниже"])assert.ok(card.includes(term),term);
for(const term of ["onMoveUp={()=>","onMoveDown={()=>","noteOrderNeighborIndex(orderNotes)","neighbourIndex.get(note.id)","canMoveUp={!!neighbours.previous}","canMoveDown={!!neighbours.next}","moveNoteBefore(id,target)"])assert.ok(home.includes(term),term);
console.log("Accessible reorder controls use same-folder, same-pin saved note order");

assert.ok(card.includes("dragging.current!==e.pointerId"));
assert.ok(card.includes('dropTarget.current=id&&id!==note.id?id:null'));
assert.ok(card.includes("onLostPointerCapture={e=>"));
assert.ok(card.includes("if(dest&&dest!==note.id)onMove(dest)"));

import {noteOrderNeighbors,type Note} from "../src/lib/notes-store";
const make=(id:string,folderId:string,pinned?:boolean):Note=>({id,title:id,body:"",createdAt:1,updatedAt:1,folderId,pinned});
const interleaved=[make("a","work"),make("x","home"),make("b","work",false),make("p","work",true),make("c","work")];
assert.deepEqual(noteOrderNeighbors(interleaved,"b"),{previous:"a",next:"c"});
assert.deepEqual(noteOrderNeighbors(interleaved,"p"),{previous:undefined,next:undefined});
assert.deepEqual(noteOrderNeighbors(interleaved,"missing"),{});
assert.ok(card.includes('if(e.target!==e.currentTarget)return;'));
assert.ok(card.includes('Boolean(note.pinned)||Boolean(isPdf&&note.pdf?.favorite)'));

{
 const all=Array.from({length:30},(_,index)=>make("note-"+index,"work"));
 const firstPage=all.slice(0,12);
 assert.equal(noteOrderNeighbors(firstPage,"note-11").next,undefined);
 assert.equal(noteOrderNeighbors(all,"note-11").next,"note-12");
 assert.equal(noteOrderNeighbors(all,"note-12").previous,"note-11");
 assert.ok(home.includes("orderNotes={searchOpen?pagedNotes.items:filteredNotes}"));
}

assert.ok(home.includes("onMove(neighbours.next,note.id,note.id)"),"Down swaps with the next card but follows the originally clicked card");
assert.ok(home.includes("onMove(note.id,neighbours.previous,note.id)"));
assert.ok(home.includes("folderPageForNote(filteredNotes,pending.id,folderPageSize)"));
assert.ok(home.includes("if(!changed)movedCardPageRef.current=null"));
assert.ok(home.includes("pending.folder!==activeFolder"));

import {validateReorderCards} from "../src/lib/note-list-history";
{
 const shown=[make("a","work"),make("b","work"),make("c","home")];
 assert.equal(validateReorderCards(["a","b"],shown,shown),true);
 assert.equal(validateReorderCards(["a","b"],shown,shown.filter(n=>n.id!=="b")),false);
 assert.equal(validateReorderCards(["a","b"],shown,shown.map(n=>n.id==="a"?{...n,folderId:"home"}:n)),false);
 assert.equal(validateReorderCards(["a","b"],shown,shown.map(n=>n.id==="b"?{...n,pinned:true}:n)),false);
 assert.equal(validateReorderCards(["a","b"],shown,shown.map(n=>({...n,title:"Changed"}))),true);
 assert.equal(validateReorderCards(["a","a"],shown,shown),false);
 assert.equal(validateReorderCards([],shown,shown),false);
}
assert.ok(home.includes("validateReorderCards(ids,notes,live)"));
assert.ok(home.includes("if(before.sort!==sort)"));

assert.ok(card.includes("if(pressPointer.current!==e.pointerId)return;"));
assert.ok(card.includes("if(pressPointer.current===e.pointerId)clearPress();"));
assert.ok(card.includes("try{e.currentTarget.setPointerCapture(e.pointerId);}catch{return;}"));
assert.ok(card.includes("if(!e.isPrimary||dragging.current!==null"));
assert.ok(card.includes("try{navigator.vibrate?.(15);}catch"));

import {selectedFolderReorderAnchor,folderPageForNote} from "../src/lib/folder-note-pages";
{
 const visible=Array.from({length:12},(_,index)=>make("note-"+index,"work"));
 const selected=new Set(["note-23","note-11","note-4"]);
 assert.equal(selectedFolderReorderAnchor(visible,selected),"note-4");
 assert.equal(selectedFolderReorderAnchor(visible,new Set(["note-23"])),null);
 assert.equal(selectedFolderReorderAnchor([],selected),null);
 const moved=[...Array.from({length:12},(_,index)=>make("other-"+index,"work")),...visible];
 assert.equal(folderPageForNote(moved,selectedFolderReorderAnchor(visible,selected)!,12),2);
 assert.deepEqual([...selected],["note-23","note-11","note-4"]);
 assert.ok(home.includes("searchOpen?null:selectedFolderReorderAnchor(pagedNotes.items,selected)"));
 assert.ok(home.includes('reorderSelectedWithHistory(()=>moveSelectedNotesToEdge([...selected],"top")'));
 assert.ok(home.includes('reorderSelectedWithHistory(()=>moveSelectedNotesByOne([...selected],"down")'));
}

import {selectedReorderGroup,reorderCardsAtPosition} from "../src/lib/note-list-history";
{
 const source=[make("a","work"),make("x","home"),make("b","work"),make("p","work",true),make("c","work"),make("d","work")];
 const ids=["c","a"],group=["a","b","c","d"];
 const info=selectedReorderGroup(source,ids)!;
 assert.deepEqual(info.group.map(note=>note.id),group);assert.equal(info.max,3);
 assert.deepEqual(reorderCardsAtPosition(source,ids,3,group)?.map(note=>note.id),["b","x","d","p","a","c"]);
 assert.deepEqual(reorderCardsAtPosition(source,ids,1,group)?.map(note=>note.id),["a","x","c","p","b","d"]);
 assert.equal(reorderCardsAtPosition(source,["a"],1,group),null);
 for(const invalid of [0,4,1.5,NaN])assert.equal(reorderCardsAtPosition(source,ids,invalid,group),null);
 assert.equal(reorderCardsAtPosition(source,["a","p"],1,group),null);
 assert.equal(reorderCardsAtPosition(source,["a","missing"],1,group),null);
 assert.equal(reorderCardsAtPosition(source,ids,2,["a","c","b","d"]),null);
 assert.equal(reorderCardsAtPosition(source,ids,2,group,{folder:"home",pinned:false}),null);
 assert.equal(reorderCardsAtPosition(source,ids,2,group,{folder:"work",pinned:true}),null);
 assert.ok(reorderCardsAtPosition(source,ids,2,group,{folder:"work",pinned:false}));
 assert.deepEqual(source.map(note=>note.id),["a","x","b","p","c","d"]);
 assert.ok(home.includes("moveSelectedNotesToPosition(target.ids,position,target.group,target.groupFolder,target.pinned)"));
 assert.ok(home.includes("setPositionTarget(null);setSelected(new Set())"));
}

import {noteOrderNeighborIndex} from "../src/lib/notes-store";
{
 const source=[...interleaved,{...make("root-a","all"),folderId:undefined},make("root-b","all"),make("root-p","all",true)];
 const index=noteOrderNeighborIndex(source);
 for(const note of source)assert.deepEqual(index.get(note.id),noteOrderNeighbors(source,note.id));
 assert.deepEqual([...noteOrderNeighborIndex([])],[]);
 assert.equal(index.has("missing"),false);
 assert.ok(home.includes("useMemo(()=>noteOrderNeighborIndex(orderNotes),[orderNotes])"));
}

 {
  const invalid=[make("a","work"),make("b","work"),make("a","home")];
  assert.equal(selectedReorderGroup(invalid,["a"]),null);
  assert.equal(reorderCardsAtPosition(invalid,["a"],2,["a","b"]),null);
  assert.deepEqual(invalid.map(note=>note.id),["a","b","a"]);
 }

 {
  const clean=[make("a","work"),make("b","work"),make("x","home")];
  const duplicate=[...clean,make("x","work")];
  assert.equal(validateReorderCards(["a"],clean,duplicate),false);
  assert.equal(validateReorderCards(["a"],duplicate,clean),false);
  assert.equal(validateReorderCards(["a"],clean,clean),true);
 }

// Reordering relative to the visible group must reject changed siblings,
// while unrelated folders and content-only edits remain independent.
{
 const source=[make("a","work"),make("b","work"),make("x","home"),make("c","work")];
 assert.equal(validateReorderCards(["a"],source,[source[1],source[0],source[2],source[3]]),false);
 assert.equal(validateReorderCards(["a"],source,source.filter(n=>n.id!=="b")),false);
 assert.equal(validateReorderCards(["a"],source,[...source,make("new","work")]),false);
 assert.equal(validateReorderCards(["a"],source,source.map(n=>n.id==="b"?{...n,pinned:true}:n)),false);
 assert.equal(validateReorderCards(["a"],source,[make("other","home"),...source.filter(n=>n.id!=="x")]),true);
 assert.equal(validateReorderCards(["a"],source,source.map(n=>({...n,body:"changed"}))),true);
 assert.ok(home.includes("sortNotes([...getAllSavedNotes()],before.sort)"));
}
