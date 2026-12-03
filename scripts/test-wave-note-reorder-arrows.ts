import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
const card=readFileSync("src/components/NoteCard.tsx","utf8");
const home=readFileSync("src/routes/index.tsx","utf8");
for(const term of ["onMoveUp","onMoveDown","canMoveUp","canMoveDown","Переместить заметку выше","Переместить заметку ниже"])assert.ok(card.includes(term),term);
for(const term of ["onMoveUp={()=>","onMoveDown={()=>","noteOrderNeighbors(orderNotes,note.id)","canMoveUp={!!neighbours.previous}","canMoveDown={!!neighbours.next}","moveNoteBefore(id,target)"])assert.ok(home.includes(term),term);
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
