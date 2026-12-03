import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
const index=readFileSync("src/routes/index.tsx","utf8");
assert.ok(index.includes('aria-label="Дополнительные действия с заметкой"'));
assert.ok(index.includes("Создать копию"));
assert.ok(index.includes("Поделиться заметкой"));
assert.ok(index.includes("Цвет карточки"));
assert.ok(index.includes("Переместить в папку"));
assert.ok(index.includes("setNativeAdDialogBlocked("));
const editor=readFileSync("src/routes/editor.$id.tsx","utf8");
for(const item of ["Маркированный список","Нумерованный список","Список дел","Заголовок","toggleBulletList()","toggleOrderedList()","toggleHeading({level:2})"]){
 assert.ok(editor.includes(item),item);
}
const checklist=readFileSync("src/lib/wave-checklist.ts","utf8");
assert.ok(checklist.includes("addKeyboardShortcuts()"));
assert.ok(checklist.includes("return continueSelectedChecklistItem(this.editor);"));
const actions=readFileSync("src/lib/wave-checklist-actions.ts","utf8");
assert.ok(actions.includes("tr.setNodeMarkup($pos.before(),paragraph,sharedAttrs)"),"An empty task becomes a normal paragraph without losing RTL or alignment");
assert.ok(checklist.includes("insertUncheckedChecklistAfter(this.editor)"),"Shortcut must use the validated command");
assert.ok(actions.includes("tr.setSelection(TextSelection.create(tr.doc,at+1))"),
 "The validated command still places the cursor in the newly inserted task");
console.log("Compact selected actions and Android list continuation wiring verified");

assert.ok(editor.includes("saved.doc === editor.state.doc"),"Toolbar ranges must belong to the current document");
assert.ok(editor.includes("selectionRef.current = { from, to, doc: editor.state.doc }"));

assert.ok(editor.includes('saved.doc!==editor.state.doc||saved.from<0||saved.to>size||saved.from>saved.to'),"Stale formatting range must fail closed");
assert.ok(editor.includes('transaction.docChanged&&saved&&saved.doc===transaction.before'),"Mark-only edits refresh the range snapshot");
assert.ok(editor.includes('if(!positional)selectionRef.current={...saved,doc:editor.state.doc}'));
