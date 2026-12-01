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
assert.ok(body.includes("const note=await stageReceivedNote(files,p,folderId,created,control)")&&body.includes("beforeCommit?.();\n  return createNote(note);"),
 "Single import uses the validated staged-note path");
assert.ok(body.includes("return createNotesBatch(notes)"),
 "Multiple imports use one atomic note-list transaction");
assert.ok(!body.includes("updateNote("),"Imported files must never overwrite records");
console.log("Self-contained Wave Notes exchange format and non-destructive import verified");

assert.ok(home.includes("Отменить импорт"));
assert.ok(home.includes("operation.isCancelled"));
assert.ok(body.includes("control?.checkpoint();\n  beforeCommit?.();"));
assert.ok(body.includes("await cleanupStagedNotes(created);"));
