import {strict as assert} from "node:assert";
import {validToolbarOrder,moveToolbarTool,moveToolbarToolToPosition,toolbarVisibilityPatch,TOOLBAR_TOOLS} from "../src/lib/editor-preferences";
import {readFileSync} from "node:fs";
const original=TOOLBAR_TOOLS.map(x=>x.id);
assert.deepEqual(validToolbarOrder(null),original);
assert.deepEqual(validToolbarOrder(["gallery","audio","gallery","unknown"]),["gallery","audio",...original.filter(x=>x!=="gallery"&&x!=="audio")]);
const moved=moveToolbarTool(original,"gallery","up");
assert.equal(moved[2],"gallery");
assert.equal(moved[3],"camera");
assert.deepEqual(moveToolbarTool(original,"audio","up"),original);
const settings=readFileSync("src/routes/settings.tsx","utf8"),editor=readFileSync("src/routes/editor.$id.tsx","utf8");
assert.ok(settings.includes("moveToolbarTool(latest.toolbarOrder,id"));
for(const id of original.filter(id=>id!=="pageActions"))
 assert.ok(editor.includes('prefs.toolbarOrder.indexOf("'+id+'")'),id);
assert.ok(editor.includes('toolVisible("pageActions")'));
assert.ok(settings.includes("toolbarOrderingRows(editorPrefs.toolbarOrder,editorPrefs.hiddenToolbar,toolbarQuery)"));
assert.deepEqual(moveToolbarTool(original,"pageActions","up"),original);
console.log("Toolbar ordering saved, backward-compatible and applied to editor");

const first=moveToolbarTool(original,"gallery","first");
assert.deepEqual(first,["gallery",...original.filter(id=>id!=="gallery")]);
const last=moveToolbarTool(original,"audio","last");
assert.deepEqual(last,[...original.filter(id=>id!=="audio"&&id!=="pageActions"),"audio","pageActions"]);
assert.deepEqual(moveToolbarTool(original,"pageActions","first"),original);
assert.ok(settings.includes("Сбросить порядок"));

assert.deepEqual(toolbarVisibilityPatch(["audio","camera"],"audio",true),{hiddenToolbar:["camera"]});
assert.deepEqual(toolbarVisibilityPatch(["audio"],"camera",false),{hiddenToolbar:["audio","camera"]});
assert.deepEqual(toolbarVisibilityPatch(["audio"],"audio",false),{hiddenToolbar:["audio"]});
assert.deepEqual(toolbarVisibilityPatch([],"pageActions",false),{hiddenToolbar:["pageActions"]});
assert.ok(editor.includes('aria-label="Показать или скрыть инструмент"'));
assert.ok(editor.includes("toolbarVisibilityPatch(latest.hiddenToolbar"));

assert.ok(editor.includes('aria-label="Инструмент для изменения порядка"'));
assert.ok(editor.includes("moveToolbarTool(latest.toolbarOrder,toolbarMoveTarget,direction)"));
assert.ok(settings.includes("window.addEventListener(EDITOR_PREFS_CHANGED,refresh)"));
assert.ok(settings.includes("window.removeEventListener(EDITOR_PREFS_CHANGED,refresh)"));

import {matchesToolbarPreset,toolbarPreset} from "../src/lib/editor-preferences";
for(const mode of ["writing","media","tasks","pages","all"] as const){
 const preset=toolbarPreset(mode);
 assert.ok(matchesToolbarPreset(preset,mode));
 assert.ok(matchesToolbarPreset({...preset,hiddenToolbar:[...preset.hiddenToolbar].reverse()},mode));
 const changed=moveToolbarTool(preset.toolbarOrder,preset.toolbarOrder[0],"down");
 assert.equal(matchesToolbarPreset({...preset,toolbarOrder:changed},mode),false);
}
assert.equal(matchesToolbarPreset(toolbarPreset("writing"),"all"),false);
assert.ok(settings.includes("toolbarVisibilityPatch(latest.hiddenToolbar"));

const direct=moveToolbarToolToPosition(original,"audio",4);
assert.deepEqual(direct,["drawing","camera","gallery","audio",...original.slice(4)]);
assert.deepEqual(moveToolbarToolToPosition(direct,"audio",1),original);
for(const invalid of [0,original.length,NaN,1.5])assert.deepEqual(moveToolbarToolToPosition(original,"audio",invalid),original);
assert.deepEqual(moveToolbarToolToPosition(original,"pageActions",1),original);
assert.ok(settings.includes("moveToolbarToolToPosition(latest.toolbarOrder,id,position)"));
assert.ok(editor.includes("moveToolbarToolToPosition(latest.toolbarOrder,toolbarMoveTarget,position)"));

import {readEditorPreferences,saveEditorPreferences} from "../src/lib/editor-preferences";
const oldWindowPref=Object.getOwnPropertyDescriptor(globalThis,"window");
let notified=0;
Object.defineProperty(globalThis,"window",{configurable:true,value:{localStorage:{getItem:()=>null,setItem:()=>{throw Error("quota");}},dispatchEvent:()=>{notified++;return true;}}});
assert.equal(saveEditorPreferences({spellcheck:false}).spellcheck,false);
assert.equal(readEditorPreferences().spellcheck,false);
assert.deepEqual(saveEditorPreferences({hiddenToolbar:["audio"]}).hiddenToolbar,["audio"]);
assert.equal(readEditorPreferences().spellcheck,false);
assert.deepEqual(readEditorPreferences().hiddenToolbar,["audio"]);
assert.equal(notified,2);
Object.defineProperty(globalThis,"window",{configurable:true,value:{localStorage:{getItem:()=>null,setItem:()=>{}},dispatchEvent:()=>true}});
saveEditorPreferences({spellcheck:true,hiddenToolbar:[]});
if(oldWindowPref)Object.defineProperty(globalThis,"window",oldWindowPref);else Reflect.deleteProperty(globalThis,"window");

import {toolbarOrderingRows} from "../src/lib/editor-preferences";
{
 const order=moveToolbarToolToPosition(original,"gallery",1);
 const rows=toolbarOrderingRows(order,["gallery"],"фото");
 assert.equal(rows.find(row=>row.id==="gallery")?.position,1);
 assert.equal(rows.find(row=>row.id==="gallery")?.visible,false);
 assert.equal(rows.find(row=>row.id==="camera")?.position,order.indexOf("camera")+1);
 assert.deepEqual(toolbarOrderingRows(order,[],"—"),[]);
 assert.ok(toolbarOrderingRows(order,[],"فارسی").some(row=>row.id==="direction"));
 assert.equal(toolbarOrderingRows(order,[],"").length,original.length-1);
 assert.ok(settings.includes("orderingRows.map"));
}

import {toolbarMatchVisibility} from "../src/lib/editor-preferences";
assert.deepEqual(toolbarMatchVisibility(["camera"],"фото"),{total:2,visible:1,hidden:1});
assert.deepEqual(toolbarMatchVisibility(["camera","gallery"],"фото"),{total:2,visible:0,hidden:2});
assert.deepEqual(toolbarMatchVisibility([],"—"),{total:0,visible:0,hidden:0});
assert.ok(settings.includes("disabled={matchedToolbarVisibility.hidden===0}"));
assert.ok(settings.includes("disabled={matchedToolbarVisibility.visible===0}"));

assert.ok(toolbarOrderingRows(original,[],"полужирный").some(row=>row.id==="formatting"));
assert.deepEqual(toolbarMatchVisibility([],"пагинация"),{total:1,visible:1,hidden:0});
assert.deepEqual(toolbarMatchVisibility(["pageActions"],"pagination"),{total:1,visible:0,hidden:1});

 // Failed toolbar writes recover automatically when settings are read
 // again, preserving other settings changed in another window.
 {
  const previous=Object.getOwnPropertyDescriptor(globalThis,"window");
  let stored=JSON.stringify({spellcheck:true,caseSensitive:false}),blocked=true;
  Object.defineProperty(globalThis,"window",{configurable:true,value:{localStorage:{
   getItem:()=>stored,setItem:(_key:string,value:string)=>{if(blocked)throw Error("blocked");stored=value;}
  },dispatchEvent:()=>true}});
  try{
   saveEditorPreferences({hiddenToolbar:["camera"],toolbarOrder:moveToolbarToolToPosition(original,"gallery",1)});
   stored=JSON.stringify({spellcheck:false,caseSensitive:true});
   blocked=false;
   const recovered=readEditorPreferences();
   assert.equal(recovered.spellcheck,false);assert.equal(recovered.caseSensitive,true);
   assert.deepEqual(recovered.hiddenToolbar,["camera"]);assert.equal(recovered.toolbarOrder[0],"gallery");
   assert.deepEqual(JSON.parse(stored),recovered);
  }finally{if(previous)Object.defineProperty(globalThis,"window",previous);else Reflect.deleteProperty(globalThis,"window");}
 }

 // NFKC expansion is bounded as well as the original query.
 {
  const expanded=String.fromCodePoint(0xFB03).repeat(30);
  assert.equal(expanded.normalize("NFKC").length,90);
  assert.deepEqual(toolbarMatchVisibility([],expanded),{total:0,visible:0,hidden:0});
  assert.deepEqual(toolbarOrderingRows(original,[],expanded),[]);
 }

// Search the existing toolbar by the labels users see in the editor.
for(const [query,id] of [["список дел","checklist"],["to-do list","checklist"],["тапсырма","checklist"],["в клетку","paperRule"],["в линейку","paperRule"],["в точку","paperRule"],["новая страница","pageActions"]] as const){
 // "новая страница" is also an existing slash command label.
 assert.ok(TOOLBAR_TOOLS.some(tool=>tool.id===id),id);
 assert.ok(toolbarMatchVisibility([],query).total>=1,query);
 assert.ok(toolbarMatchingVisibilityPatch([],query,false).hiddenToolbar.includes(id),query);
}
import {toolbarMatchingVisibilityPatch} from "../src/lib/editor-preferences";

for(const [query,id] of [["цвет текста","formatting"],["text color","formatting"],["мәтін түсі","formatting"],["скрыть ответ","insert"],["callout","insert"],["кесте","insert"]] as const){
 assert.ok(toolbarMatchingVisibilityPatch([],query,false).hiddenToolbar.includes(id),query);
}
import {editorSpellcheckLang} from "../src/lib/editor-preferences";
assert.equal(editorSpellcheckLang("auto","kk_KZ"),"kk-KZ");
assert.equal(editorSpellcheckLang("auto","en_US"),"en-US");
assert.equal(editorSpellcheckLang("auto","ru_RU"),"ru-RU");
assert.equal(editorSpellcheckLang("en","kk_KZ"),"en");
assert.equal(editorSpellcheckLang("auto","bad__locale"),"ru");

// Mixed OS/app locale separators retain the complete valid language tag.
for(const [locale,canonical] of [["kk_Latn-KZ","kk-Latn-KZ"],["sr-Latn_RS","sr-Latn-RS"],["en_US-u-nu-latn","en-US-u-nu-latn"]])assert.equal(editorSpellcheckLang("auto",locale),canonical);
assert.equal(editorSpellcheckLang("auto","kk_-KZ"),"ru");
assert.equal(editorSpellcheckLang("ru","kk_Latn-KZ"),"ru");
