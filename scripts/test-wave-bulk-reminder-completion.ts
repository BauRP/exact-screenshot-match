import {strict as assert} from "node:assert";
const raw=new Map<string,string>();let writes=0,fail=false;
Object.defineProperty(globalThis,"window",{configurable:true,value:{localStorage:{
 getItem:(key:string)=>raw.get(key)??null,
 setItem:(key:string,value:string)=>{if(key==="sn.notes.v1"){if(fail)throw Error("quota");writes++;}raw.set(key,value);}
}}});
const db=await import("../src/lib/notes-store");
const now=new Date(2026,10,3,12,0).getTime();
const due=new Date(2026,10,2,9,0).getTime();
const once=db.createNote({title:"Once",body:"important",folderId:"work",reminderAt:due});
const repeat=db.createNote({title:"Repeat",body:"still here",folderId:"work",reminderAt:due,reminderRepeat:"daily"});
const future=db.createNote({title:"Future",body:"future",folderId:"work",reminderAt:now+20000});
const other=db.createNote({title:"Other",body:"private",folderId:"other",reminderAt:due});
const before=writes;
assert.equal(db.completeOverdueReminders("work",now),2);
assert.equal(writes,before+1);
assert.equal(db.getNote(once.id)?.reminderAt,undefined);
assert.equal(db.getNote(repeat.id)?.reminderRepeat,"daily");
assert.ok((db.getNote(repeat.id)?.reminderAt||0)>now);
assert.equal(db.getNote(repeat.id)?.body,"still here");
assert.equal(db.getNote(future.id)?.reminderAt,now+20000);
assert.equal(db.getNote(other.id)?.reminderAt,due);
assert.equal(db.completeOverdueReminders("work",now),0);

// Reminder history does not overwrite unrelated edits and checks the entire batch.
const originalSchedules=db.getAllSavedNotes();
const nextTime=now+3*3600000;
assert.equal(db.snoozeOverdueReminders("other",nextTime,now),1);
const scheduleChanges=db.reminderScheduleChanges(originalSchedules,db.getAllSavedNotes());
assert.equal(scheduleChanges.length,1);
assert.equal(scheduleChanges[0].id,other.id);
db.updateNote(other.id,{body:"later edit"});
const version=db.getNote(other.id)!.updatedAt;
assert.equal(db.undoReminderScheduleChanges(scheduleChanges),1);
assert.equal(db.getNote(other.id)?.reminderAt,due);
assert.equal(db.getNote(other.id)?.body,"later edit");
assert.ok(db.getNote(other.id)!.updatedAt>version);
assert.equal(db.undoReminderScheduleChanges(db.reverseReminderScheduleChanges(scheduleChanges)),1);
assert.equal(db.getNote(other.id)?.reminderAt,nextTime);
db.updateNote(other.id,{reminderRepeat:"weekly"});
const beforeConflict=writes;
assert.throws(()=>db.undoReminderScheduleChanges(scheduleChanges),/уже изменено/);
assert.equal(writes,beforeConflict);
assert.throws(()=>db.changeReminderIfCurrent(other.id,{at:nextTime,repeat:undefined},due),/уже изменено/);
assert.equal(db.changeReminderIfCurrent(other.id,{at:nextTime,repeat:"weekly"},due),true);
assert.equal(db.getNote(other.id)?.reminderAt,due);
const beforeTwo=db.getAllSavedNotes();
assert.equal(db.snoozeOverdueReminders("all",nextTime,now),1);
const undoTwo=db.reminderScheduleChanges(beforeTwo,db.getAllSavedNotes());
assert.equal(db.undoReminderScheduleChanges(undoTwo),1);
assert.equal(db.completeNoteReminder(other.id,NaN),false);

// Multi-selection edits the exact reminder snapshots once, with atomic
// conflict protection even when an unreminded note is part of the selection.
const selected=[repeat.id,future.id,once.id].map(id=>{
 const note=db.getNote(id)!;
 return {id,schedule:{at:note.reminderAt,repeat:note.reminderRepeat}};
});
const beforeSelected=db.getAllSavedNotes(),beforeSelectedWrites=writes;
assert.equal(db.changeReminderBatchIfCurrent(selected,nextTime),2);
assert.equal(writes,beforeSelectedWrites+1);
assert.equal(db.getNote(once.id)?.reminderAt,undefined);
assert.equal(db.getNote(repeat.id)?.reminderRepeat,"daily");
assert.equal(db.getNote(repeat.id)?.body,"still here");
assert.throws(()=>db.changeReminderBatchIfCurrent(selected,undefined),/уже изменились/);
assert.equal(writes,beforeSelectedWrites+1);
const selectedHistory=db.reminderScheduleChanges(beforeSelected,db.getAllSavedNotes());
assert.equal(db.undoReminderScheduleChanges(selectedHistory),2);
assert.equal(db.getNote(future.id)?.reminderAt,now+20000);
assert.throws(()=>db.changeReminderBatchIfCurrent([...selected,selected[0]],nextTime),/уже изменились/);
assert.throws(()=>db.changeReminderBatchIfCurrent([{id:"missing",schedule:{at:due,repeat:undefined}}],nextTime),/уже изменились/);
// Complete only the selected due schedules, not other overdue notes or future reminders.
const dueOne=db.createNote({title:"Due one",body:"keep",folderId:"work",reminderAt:due});
const dueRepeat=db.createNote({title:"Due repeat",body:"keep repeat",folderId:"work",reminderAt:due,reminderRepeat:"daily"});
const untouched=db.createNote({title:"Untouched",body:"keep other",folderId:"work",reminderAt:due});
const completion=[dueOne.id,dueRepeat.id,future.id].map(id=>{
 const n=db.getNote(id)!;return {id,schedule:{at:n.reminderAt,repeat:n.reminderRepeat}};
});
const beforeCompletion=db.getAllSavedNotes(),completionWrites=writes;
assert.equal(db.completeSelectedRemindersIfCurrent(completion,now),2);
assert.equal(writes,completionWrites+1);
assert.equal(db.getNote(dueOne.id)?.reminderAt,undefined);
assert.ok((db.getNote(dueRepeat.id)?.reminderAt??0)>now);
assert.equal(db.getNote(dueRepeat.id)?.reminderRepeat,"daily");
assert.equal(db.getNote(future.id)?.reminderAt,now+20000);
assert.equal(db.getNote(untouched.id)?.reminderAt,due);
assert.throws(()=>db.completeSelectedRemindersIfCurrent(completion,now),/уже изменились/);
assert.equal(writes,completionWrites+1);
assert.equal(db.undoReminderScheduleChanges(db.reminderScheduleChanges(beforeCompletion,db.getAllSavedNotes())),2);
assert.equal(db.getNote(dueRepeat.id)?.reminderAt,due);
assert.equal(db.getNote(dueOne.id)?.body,"keep");
// Recurrence is a separate setting: dates, unscheduled notes, unrelated
// notes and body remain unchanged, with a single durable write and Undo.
const repeatSelection=[dueOne.id,dueRepeat.id,future.id,once.id].map(id=>{
 const n=db.getNote(id)!;return {id,schedule:{at:n.reminderAt,repeat:n.reminderRepeat}};
});
const recurrenceBefore=db.getAllSavedNotes(),recurrenceWrites=writes;
assert.equal(db.changeSelectedReminderRepeatIfCurrent(repeatSelection,"weekly"),3);
assert.equal(writes,recurrenceWrites+1);
assert.equal(db.getNote(dueOne.id)?.reminderAt,due);
assert.equal(db.getNote(dueRepeat.id)?.reminderRepeat,"weekly");
assert.equal(db.getNote(future.id)?.reminderAt,now+20000);
assert.equal(db.getNote(once.id)?.reminderRepeat,undefined);
assert.equal(db.getNote(untouched.id)?.reminderRepeat,undefined);
assert.throws(()=>db.changeSelectedReminderRepeatIfCurrent(repeatSelection,undefined),/уже изменились/);
assert.equal(writes,recurrenceWrites+1);
const recurrenceHistory=db.reminderScheduleChanges(recurrenceBefore,db.getAllSavedNotes());
assert.equal(db.undoReminderScheduleChanges(recurrenceHistory),3);
assert.equal(db.getNote(dueRepeat.id)?.reminderRepeat,"daily");
assert.equal(db.getNote(dueOne.id)?.body,"keep");
// Assign an exact future date to both existing and previously unscheduled notes.
const scheduleTargets=[once.id,dueRepeat.id].map(id=>{
 const n=db.getNote(id)!;return {id,schedule:{at:n.reminderAt,repeat:n.reminderRepeat}};
});
const scheduleBefore=db.getAllSavedNotes(),scheduleWrites=writes;
assert.equal(db.setSelectedReminderScheduleIfCurrent(scheduleTargets,{at:nextTime,repeat:"weekly"},now),2);
assert.equal(writes,scheduleWrites+1);
assert.equal(db.getNote(once.id)?.reminderAt,nextTime);
assert.equal(db.getNote(dueRepeat.id)?.reminderRepeat,"weekly");
assert.equal(db.getNote(untouched.id)?.reminderAt,due);
assert.throws(()=>db.setSelectedReminderScheduleIfCurrent(scheduleTargets,{at:nextTime,repeat:undefined},now),/уже изменились/);
assert.throws(()=>db.setSelectedReminderScheduleIfCurrent(scheduleTargets,{at:due,repeat:undefined},now),/будущую дату/);
assert.equal(writes,scheduleWrites+1);
const newScheduleHistory=db.reminderScheduleChanges(scheduleBefore,db.getAllSavedNotes());
assert.equal(db.undoReminderScheduleChanges(newScheduleHistory),2);
assert.equal(db.getNote(once.id)?.reminderAt,undefined);
assert.equal(db.getNote(dueRepeat.id)?.reminderAt,due);
assert.equal(db.getNote(dueRepeat.id)?.reminderRepeat,"daily");
assert.equal(db.getNote(dueRepeat.id)?.body,"keep repeat");
assert.equal(db.undoReminderScheduleChanges(db.reverseReminderScheduleChanges(newScheduleHistory)),2);
assert.equal(db.undoReminderScheduleChanges(newScheduleHistory),2);
const prev=raw.get("sn.notes.v1");
fail=true;
assert.throws(()=>db.changeReminderBatchIfCurrent(selected,nextTime),/Unable to save notes/);
assert.equal(raw.get("sn.notes.v1"),prev);
assert.throws(()=>db.completeOverdueReminders("other",now),/Unable to save notes|Writes are blocked/);
assert.equal(raw.get("sn.notes.v1"),prev);
console.log("Bulk reminder completion respects folders, recurrence, and atomic storage failures");
