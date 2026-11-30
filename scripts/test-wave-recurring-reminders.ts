import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {nextRecurringReminder} from "../src/lib/note-reminders";
const now=new Date(2026,10,2,14,0).getTime();
const due=new Date(2026,10,1,9,30).getTime();
const daily=nextRecurringReminder(due,"daily",now)!;
assert.ok(daily>now);assert.equal(new Date(daily).getHours(),9);
assert.equal(new Date(daily).getMinutes(),30);
const weekly=nextRecurringReminder(due,"weekly",now)!;
assert.equal(new Date(weekly).getDate(),8);
const storage=new Map<string,string>();let writes=0;
Object.defineProperty(globalThis,"window",{configurable:true,value:{localStorage:{getItem(k:string){return storage.get(k)??null},setItem(k:string,v:string){storage.set(k,v);if(k==="sn.notes.v1")writes++;}}}});
const db=await import("../src/lib/notes-store");
const note=db.createNote({title:"Repeat",body:"body",reminderAt:due,reminderRepeat:"daily"});
const before=writes;
assert.equal(db.completeNoteReminder(note.id,now),true);
assert.equal(writes,before+1);
assert.equal(db.getNote(note.id)?.reminderAt,daily);
assert.equal(db.getNote(note.id)?.reminderRepeat,"daily");
assert.equal(db.completeNoteReminder(note.id,now),false);
const single=db.createNote({title:"Once",body:"body",reminderAt:due});
assert.equal(db.completeNoteReminder(single.id,now),true);
assert.equal(db.getNote(single.id)?.reminderAt,undefined);
console.log("Offline recurring reminder completion and persisted state passed");

const editorSource=readFileSync("src/routes/editor.$id.tsx","utf8");
assert.ok((editorSource.match(/reminderRepeat:reminderRepeat==="none"\?undefined:reminderRepeat/g)||[]).length>=2,
 "Both new and existing notes must save the selected recurrence");

const changing=db.createNote({title:"Stop repeats",body:"unchanged",reminderAt:due,reminderRepeat:"weekly"});
const previousModified=changing.updatedAt;
db.updateNote(changing.id,{reminderRepeat:undefined});
assert.equal(db.getNote(changing.id)?.reminderRepeat,undefined);
assert.equal(db.getNote(changing.id)?.body,"unchanged");
assert.ok((db.getNote(changing.id)?.updatedAt||0)>=previousModified);
const trackedFields=readFileSync("src/lib/notes-store.ts","utf8");
assert.ok(trackedFields.includes('field === "reminderAt" || field === "reminderRepeat"'));

const originalTZ=process.env.TZ;
try{
 process.env.TZ="America/New_York";
 const springDue=new Date(2026,2,7,2,30).getTime();
 const springNow=new Date(2026,2,8,4,0).getTime();
 const following=nextRecurringReminder(springDue,"daily",springNow);
 assert.ok(following!==undefined);
 assert.equal(new Date(following).getDate(),9);
 assert.equal(new Date(following).getHours(),2);
 assert.equal(new Date(following).getMinutes(),30);
}finally{if(originalTZ===undefined)delete process.env.TZ;else process.env.TZ=originalTZ;}
