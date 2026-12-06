import {strict as assert} from "node:assert";
import {validSpellcheckLanguage,editorSpellcheckLang} from "../src/lib/editor-preferences";
import {readFileSync} from "node:fs";
const pref=readFileSync("src/lib/editor-preferences.ts","utf8");
const editor=readFileSync("src/routes/editor.$id.tsx","utf8");
const settings=readFileSync("src/routes/settings.tsx","utf8");
for(const m of ["EDITOR_PREFS_CHANGED","window.dispatchEvent(new Event(EDITOR_PREFS_CHANGED))"])assert.ok(pref.includes(m),m);
for(const m of ["window.addEventListener(EDITOR_PREFS_CHANGED,refresh)","window.addEventListener(\"storage\",refresh)","setPrefs(readEditorPreferences())","setSearchDecoration(findQuery,findActive)",'targetPos=item.type==="fold"?item.pos:Math.min(editor.state.doc.content.size'])assert.ok(editor.includes(m),m);
assert.ok(settings.includes("saveEditorPreferences(patch)"));
assert.ok(!editor.includes("editor.view.domAtPos(item.pos+1)"));
console.log("Live editor preferences, search highlight and page navigation wiring passed");

const liveSpellcheck=readFileSync("src/routes/editor.$id.tsx","utf8");
assert.ok(liveSpellcheck.includes('editor.view.dom.setAttribute("spellcheck",prefs.spellcheck?"true":"false")'));
assert.ok(liveSpellcheck.includes("observer.observe(document.documentElement"));

for(const lang of ["ru","kk","en","ar","he","fa","ur"] as const)assert.equal(validSpellcheckLanguage(lang),lang);
assert.equal(validSpellcheckLanguage("xx"),"auto");
assert.ok(editor.includes('editorSpellcheckLang(prefs.spellcheckLanguage,document.documentElement.lang)'));
assert.ok(settings.includes('aria-label="Язык проверки правописания"'));

// Spellcheck uses OS dictionaries; selecting a script does not enable
// a proprietary dictionary or automatic word replacement.
for(const script of ["العربية","עברית","فارسی","اردو"])
 assert.ok(pref.includes(script),"Language must be visible in the existing picker");

assert.ok(editor.includes('aria-label="Язык правописания в редакторе"'));
assert.ok(editor.includes("saveEditorPreferences({spellcheckLanguage:validSpellcheckLanguage(event.target.value)})"));

assert.equal(editorSpellcheckLang("auto","kk-kz"),"kk-KZ");
assert.equal(editorSpellcheckLang("auto","en-gb"),"en-GB");
assert.equal(editorSpellcheckLang("auto",""),"ru");
assert.equal(editorSpellcheckLang("auto","bad_tag"),"ru");
assert.equal(editorSpellcheckLang("ar","ru-RU"),"ar");

import {readEditorPreferences,saveEditorPreferences,toolbarPreset} from "../src/lib/editor-preferences";
const storedPrefs=new Map<string,string>();
const previousWindow=Object.getOwnPropertyDescriptor(globalThis,"window");
Object.defineProperty(globalThis,"window",{configurable:true,value:{localStorage:{getItem:(key:string)=>storedPrefs.get(key)??null,setItem:(key:string,value:string)=>storedPrefs.set(key,value)},dispatchEvent:()=>true}});
try{
 assert.equal(readEditorPreferences().livePageSplit,false);
 saveEditorPreferences({livePageSplit:true});
 assert.equal(readEditorPreferences().livePageSplit,true);
 saveEditorPreferences(toolbarPreset("writing"));
 assert.equal(readEditorPreferences().livePageSplit,true);
 saveEditorPreferences({spellcheck:false});
 assert.equal(readEditorPreferences().livePageSplit,true);
 saveEditorPreferences({livePageSplit:false});
 assert.equal(readEditorPreferences().livePageSplit,false);
 storedPrefs.set("wave.editor.preferences.v1",JSON.stringify({livePageSplit:"true"}));
 assert.equal(readEditorPreferences().livePageSplit,false);
}finally{if(previousWindow)Object.defineProperty(globalThis,"window",previousWindow);else Reflect.deleteProperty(globalThis,"window");}
assert.ok(editor.includes("const livePageSplit=prefs.livePageSplit"));
assert.ok(settings.includes("changePref({livePageSplit:v})"));

{
 const previous=Object.getOwnPropertyDescriptor(globalThis,"window");
 let blocked=true,stored:string|null=null;
 Object.defineProperty(globalThis,"window",{configurable:true,value:{
  localStorage:{getItem:()=>{if(blocked)throw Error("blocked read");return stored;},
   setItem:(_key:string,value:string)=>{if(blocked)throw Error("blocked write");stored=value;}},
  dispatchEvent:()=>true
 }});
 try{
  const saved=saveEditorPreferences({spellcheck:false,spellcheckLanguage:"kk",livePageSplit:true,hiddenToolbar:["audio"],toolbarOrder:["camera","audio"]});
  saved.hiddenToolbar.push("gallery");saved.toolbarOrder.reverse();
  const read=readEditorPreferences();
  assert.deepEqual(read.hiddenToolbar,["audio"]);
  assert.equal(read.toolbarOrder[0],"camera");
  read.hiddenToolbar.length=0;read.toolbarOrder.length=0;
  assert.deepEqual(readEditorPreferences().hiddenToolbar,["audio"]);
  assert.equal(readEditorPreferences().toolbarOrder[0],"camera");
  assert.equal(readEditorPreferences().spellcheckLanguage,"kk");
  assert.equal(readEditorPreferences().livePageSplit,true);
  blocked=false;
  saveEditorPreferences({caseSensitive:true});
  assert.deepEqual(readEditorPreferences().hiddenToolbar,["audio"]);
  assert.equal(readEditorPreferences().spellcheck,false);
  assert.equal(readEditorPreferences().caseSensitive,true);
 }finally{if(previous)Object.defineProperty(globalThis,"window",previous);else Reflect.deleteProperty(globalThis,"window");}
}

{
 const previous=Object.getOwnPropertyDescriptor(globalThis,"window");
 let blocked=false,stored=JSON.stringify({spellcheck:false,spellcheckLanguage:"he",hiddenToolbar:["camera"],toolbarOrder:["gallery","audio"],livePageSplit:true});
 Object.defineProperty(globalThis,"window",{configurable:true,value:{localStorage:{
  getItem:()=>{if(blocked)throw Error("read blocked");return stored;},
  setItem:(_key:string,value:string)=>{stored=value;}
 },dispatchEvent:()=>true}});
 try{
  assert.equal(readEditorPreferences().toolbarOrder[0],"gallery");
  blocked=true;
  const cached=readEditorPreferences();
  assert.equal(cached.spellcheckLanguage,"he");assert.equal(cached.livePageSplit,true);
  cached.hiddenToolbar.length=0;
  assert.deepEqual(readEditorPreferences().hiddenToolbar,["camera"]);
  saveEditorPreferences({caseSensitive:true});
  blocked=false;
  assert.equal(readEditorPreferences().spellcheck,false);
  assert.equal(readEditorPreferences().spellcheckLanguage,"he");
  assert.equal(readEditorPreferences().caseSensitive,true);
  assert.equal(readEditorPreferences().toolbarOrder[0],"gallery");
 }finally{if(previous)Object.defineProperty(globalThis,"window",previous);else Reflect.deleteProperty(globalThis,"window");}
}

// A failed local toolbar write must not erase another window's spelling changes.
{
 const previous=Object.getOwnPropertyDescriptor(globalThis,"window");
 let fail=true,stored=JSON.stringify({spellcheck:true,spellcheckLanguage:"ru",hiddenToolbar:[]});
 Object.defineProperty(globalThis,"window",{configurable:true,value:{localStorage:{getItem:()=>stored,setItem:(_key:string,value:string)=>{if(fail)throw Error("blocked");stored=value;}},dispatchEvent:()=>true}});
 try{
  saveEditorPreferences({hiddenToolbar:["audio"]});
  stored=JSON.stringify({spellcheck:false,spellcheckLanguage:"kk",hiddenToolbar:[]});
  fail=false;
  saveEditorPreferences({caseSensitive:true});
  const current=readEditorPreferences();
  assert.deepEqual(current.hiddenToolbar,["audio"]);
  assert.equal(current.spellcheck,false);
  assert.equal(current.spellcheckLanguage,"kk");
  assert.equal(current.caseSensitive,true);
 }finally{if(previous)Object.defineProperty(globalThis,"window",previous);else Reflect.deleteProperty(globalThis,"window");}
}

// Malformed JSON is readable storage, not a permanent storage outage.
{
 const previous=Object.getOwnPropertyDescriptor(globalThis,"window");
 let stored="{broken";
 Object.defineProperty(globalThis,"window",{configurable:true,value:{localStorage:{getItem:()=>stored,setItem:(_key:string,value:string)=>{stored=value;}},dispatchEvent:()=>true}});
 try{
  saveEditorPreferences({spellcheckLanguage:"kk",hiddenToolbar:["camera"]});
  assert.equal(JSON.parse(stored).spellcheckLanguage,"kk");
  assert.deepEqual(JSON.parse(stored).hiddenToolbar,["camera"]);
 }finally{if(previous)Object.defineProperty(globalThis,"window",previous);else Reflect.deleteProperty(globalThis,"window");}
}

// Invalid boolean and unknown keys must not become pending overrides.
{
 const previous=Object.getOwnPropertyDescriptor(globalThis,"window");
 let fail=true,stored=JSON.stringify({spellcheck:true,spellcheckLanguage:"ru"});
 Object.defineProperty(globalThis,"window",{configurable:true,value:{localStorage:{getItem:()=>stored,setItem:(_key:string,value:string)=>{if(fail)throw Error("blocked");stored=value;}},dispatchEvent:()=>true}});
 try{
  saveEditorPreferences({spellcheck:"invalid",hiddenToolbar:["audio"],unexpected:1} as any);
  stored=JSON.stringify({spellcheck:false,spellcheckLanguage:"kk"});
  fail=false;saveEditorPreferences({});
  const current=readEditorPreferences();
  assert.equal(current.spellcheck,false);assert.equal(current.spellcheckLanguage,"kk");
  assert.deepEqual(current.hiddenToolbar,["audio"]);
  assert.equal(Object.prototype.hasOwnProperty.call(current,"unexpected"),false);
 }finally{if(previous)Object.defineProperty(globalThis,"window",previous);else Reflect.deleteProperty(globalThis,"window");}
}
