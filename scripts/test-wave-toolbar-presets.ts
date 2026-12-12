import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {toolbarPreset,TOOLBAR_TOOLS,validToolbarOrder} from "../src/lib/editor-preferences";
const writing=toolbarPreset("writing");
assert.ok(writing.hiddenToolbar.includes("camera"));
assert.ok(!writing.hiddenToolbar.includes("search"));
assert.equal(new Set(writing.toolbarOrder).size,TOOLBAR_TOOLS.length);
assert.equal(writing.toolbarOrder[0],"search");
const media=toolbarPreset("media");assert.equal(media.toolbarOrder[0],"camera");assert.equal(media.hiddenToolbar.length,0);
const full=toolbarPreset("all");assert.deepEqual(full.toolbarOrder,validToolbarOrder(null));
assert.equal(full.hiddenToolbar.length,0);
const settings=readFileSync("src/routes/settings.tsx","utf8");
assert.ok(settings.includes('changePref(toolbarPreset(mode))'));
assert.ok(settings.includes("Фото и звук"));
console.log("Writing/media/all toolbar presets retain a full safe permutation");

const tasks=toolbarPreset("tasks");
assert.equal(tasks.toolbarOrder[0],"checklist");
for(const hidden of ["audio","drawing","camera","gallery","paperMood","paperRule"] as const)
 assert.ok(tasks.hiddenToolbar.includes(hidden));
for(const shown of ["checklist","insert","search","formatting"] as const)
 assert.ok(!tasks.hiddenToolbar.includes(shown));
assert.equal(new Set(tasks.toolbarOrder).size,TOOLBAR_TOOLS.length);
assert.ok(settings.includes('"tasks"'));
const editor=readFileSync("src/routes/editor.$id.tsx","utf8");
assert.ok(editor.includes('mode==="tasks"'));
assert.ok(editor.includes('<option value="tasks">Для задач</option>'));

const pagesPreset=toolbarPreset("pages");
assert.equal(pagesPreset.toolbarOrder[0],"outline");
assert.ok(!pagesPreset.hiddenToolbar.includes("pageActions"));
assert.ok(!pagesPreset.hiddenToolbar.includes("direction"));
assert.ok(pagesPreset.hiddenToolbar.includes("camera"));
assert.equal(new Set(pagesPreset.toolbarOrder).size,TOOLBAR_TOOLS.length);
assert.ok(settings.includes('"pages"'));
assert.ok(editor.includes('mode==="pages"'));
assert.ok(editor.includes('<option value="pages">Для страниц</option>'));

import {toolbarToolMatches} from "../src/lib/editor-preferences";
assert.deepEqual(TOOLBAR_TOOLS.filter(tool=>toolbarToolMatches(tool,"  МИКРОФОН  ")).map(tool=>tool.id),["audio"]);
assert.deepEqual(TOOLBAR_TOOLS.filter(tool=>toolbarToolMatches(tool,"лист оформ")).map(tool=>tool.id),["paperMood"]);
assert.equal(TOOLBAR_TOOLS.filter(tool=>toolbarToolMatches(tool,"")).length,TOOLBAR_TOOLS.length);
assert.equal(TOOLBAR_TOOLS.filter(tool=>toolbarToolMatches(tool,"unknown")).length,0);
assert.ok(settings.includes("toolbarToolMatches(tool,toolbarQuery)"));

for(const [query,id] of [["диктофон","audio"],["кисть","drawing"],["клетка","paperRule"],["rtl","direction"],["шрифт","formatting"],["чеклист","checklist"],["фон тема","paperMood"],["page break","pageActions"]] as const){
 assert.ok(TOOLBAR_TOOLS.some(tool=>tool.id===id&&toolbarToolMatches(tool,query)),query);
}
assert.equal(TOOLBAR_TOOLS.filter(tool=>toolbarToolMatches(tool,"диктофон")).length,1);

for(const [query,id] of [["дыбыс жазу","audio"],["мазмұны","outline"],["істер тізімі","checklist"],["қағаз түсі","paperMood"],["торкөз","paperRule"],["мәтін бағыты","direction"],["қаріп","formatting"],["парақ","pageActions"],["бекіту","pin"]] as const)
 assert.ok(TOOLBAR_TOOLS.some(tool=>tool.id===id&&toolbarToolMatches(tool,query)),query);

import {moveToolbarTool} from "../src/lib/editor-preferences";
assert.equal(moveToolbarTool(validToolbarOrder(null),"drawing","up")[0],"drawing");
assert.ok(TOOLBAR_TOOLS.some(tool=>tool.id==="direction"&&toolbarToolMatches(tool,"мәтін бағыты")));

 // Search common hyphenated and localized names for existing tools.
 for(const [query,id] of [["to-do","checklist"],["чек-лист","checklist"],["check\u2011list","checklist"],["page\u2013break","pageActions"],["жаңа бет","pageActions"],["TEXT-FORMATTING","formatting"],["құсбелгі","checklist"]])
  assert.ok(TOOLBAR_TOOLS.some(tool=>tool.id===id&&toolbarToolMatches(tool,query)),query);

import {toolbarMatchingVisibilityPatch} from "../src/lib/editor-preferences";
assert.deepEqual(toolbarMatchingVisibilityPatch(["audio","paperMood"],"диктофон",true),{hiddenToolbar:["paperMood"]});
assert.deepEqual(toolbarMatchingVisibilityPatch(["paperMood"],"диктофон",false),{hiddenToolbar:["paperMood","audio"]});
assert.deepEqual(toolbarMatchingVisibilityPatch(["camera"],"no-such-tool",false),{hiddenToolbar:["camera"]});
assert.deepEqual(toolbarMatchingVisibilityPatch(["audio"],"",true),{hiddenToolbar:[]});
assert.equal(toolbarMatchingVisibilityPatch([],"",false).hiddenToolbar.length,TOOLBAR_TOOLS.length);
assert.ok(settings.includes("toolbarMatchingVisibilityPatch(latest.hiddenToolbar,toolbarQuery,true)"));
assert.ok(settings.includes("toolbarMatchingVisibilityPatch(latest.hiddenToolbar,toolbarQuery,false)"));

// A punctuation-only or overlong search must never silently match every tool.
assert.deepEqual(TOOLBAR_TOOLS.filter(tool=>toolbarToolMatches(tool,"—")),[]);
assert.deepEqual(toolbarMatchingVisibilityPatch(["audio"],"—",false),{hiddenToolbar:["audio"]});
assert.deepEqual(toolbarMatchingVisibilityPatch(["audio"],"диктофон"+" ".repeat(90)+"missing",false),{hiddenToolbar:["audio"]});
assert.ok(TOOLBAR_TOOLS.some(tool=>tool.id==="paperRule"&&toolbarToolMatches(tool,"notebook margins")));
assert.ok(TOOLBAR_TOOLS.some(tool=>tool.id==="formatting"&&toolbarToolMatches(tool,"выравнивание")));

// Search the existing controls by ordinary English terminology.
for(const [query,id] of [["microphone","audio"],["voice recorder","audio"],["collapsible section","insert"],["font family","formatting"],["font size","formatting"],["page background","paperMood"],["squared paper","paperRule"]]){
 assert.deepEqual(TOOLBAR_TOOLS.filter(tool=>toolbarToolMatches(tool,query)).map(tool=>tool.id),[id],query);
 assert.ok(toolbarMatchingVisibilityPatch([],query,false).hiddenToolbar.includes(id),query);
}
