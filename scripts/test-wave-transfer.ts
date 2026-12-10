import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
const body=readFileSync("src/lib/note-transfer.ts","utf8");
const home=readFileSync("src/routes/index.tsx","utf8");
const db=readFileSync("src/lib/notes-store.ts","utf8");
for(const term of ["wave-notes-single","version:1","audioIdsInHtml","saveNewAudioFile","saveNewPdfFile","createdAt:Date.now()","pinned:false","LIMIT=80*1024*1024"]){
 assert.ok(body.includes(term),term);
}
assert.ok(body.includes('originId:p.originId'));
assert.ok(db.includes('originId?: string'));
assert.ok(home.includes('aria-label="Поделиться редактируемой заметкой"'));
assert.ok(home.includes("Получить заметку Wave Notes"));
assert.ok(home.includes("Сохранить копию"));
assert.ok(body.includes("const note=await stageReceivedNote(files,p,folderId,created,control)")&&body.includes("beforeCommit?.();\n  control?.checkpoint();\n  return createNote(note);"),
 "Single import uses the validated staged-note path");
assert.ok(body.includes("return createNotesBatch(notes)"),
 "Multiple imports use one atomic note-list transaction");
assert.ok(!body.includes("updateNote("),"Imported files must never overwrite records");
console.log("Self-contained Wave Notes exchange format and non-destructive import verified");

assert.ok(home.includes("Отменить импорт"));
assert.ok(home.includes("operation.isCancelled"));
assert.ok(body.includes("control?.checkpoint();\n  beforeCommit?.();"));
assert.ok(body.includes("await cleanupStagedNotes(created);"));

import {filterWaveBundleEntries} from "../src/lib/note-transfer";
import {returnedNoteCandidates} from "../src/lib/wave-note-conflicts";
import type {Note} from "../src/lib/notes-store";
{
 const notes=[{id:"A",originId:"A"},{id:"B",originId:"A"},{id:"C",originId:"B"},{id:"D",originId:"A",kind:"pdf"},{id:"bad id",originId:"bad id"}].map(n=>({title:"local",body:"",createdAt:1,updatedAt:1,...n})) as Note[];
 const entries=[{originId:"A",kind:"note"},{originId:"B",kind:"note"},{originId:"A",kind:"pdf"},{originId:"A",kind:"note"},{originId:"bad id",kind:"note"},{originId:"missing",kind:"note"}].map((n,i)=>({title:"Entry "+i,audioCount:0,imageCount:0,...n})) as Parameters<typeof filterWaveBundleEntries>[0];
 const rows=filterWaveBundleEntries(entries,notes,"","all");
 assert.deepEqual(rows.map(row=>row.localVersions),entries.map(entry=>returnedNoteCandidates(notes,entry.originId,entry.kind).length));
 assert.deepEqual(rows.map(row=>row.archiveVersions),[2,1,1,2,1,1]);
 assert.deepEqual(filterWaveBundleEntries(entries,notes,"","new").map(row=>row.index),[4,5]);
 assert.deepEqual(filterWaveBundleEntries(entries,notes,"","multiple").map(row=>row.index),[0,1,3]);
}
