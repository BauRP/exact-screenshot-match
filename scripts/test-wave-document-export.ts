import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
const exp=readFileSync("src/lib/note-export.ts","utf8");
const home=readFileSync("src/routes/index.tsx","utf8");
for(const marker of ["plainNoteText","noteHtmlDocument","docxBlob","[Content_Types].xml","_rels/.rels","word/document.xml","escapeXml","sanitizedBody","shareNoteExport","buildNoteExport","pngBlob","image/png","maxHeight=12000","canvas.toBlob","paintInk","loadExportImage","data-wave-image","data-wave-drawing","Directory.Cache","Share.share"]){
 assert.ok(exp.includes(marker),marker);
}
for(const marker of ['doExportSelected("txt")','doExportSelected("html")','doExportSelected("docx")','doExportSelected("png")','aria-label="Дополнительные действия с заметкой"','Экспорт в файл','setExportDialog','shareNoteExport(sources[0],format,control)']){
 assert.ok(home.includes(marker),marker);
}
assert.ok(exp.includes("if(note.kind===\"pdf\")throw"),"PDF notes should not be incorrectly exported as text");
assert.ok(home.includes("exportDialog || Boolean(incomingWave)"),"Native ads must not obstruct dialogs");
console.log("Offline document export files, Android share and UI wiring verified");

import {noteExportBundleEntryName,validateNoteExportBundle,noteExportBlockLabel} from "../src/lib/note-export";
import type {Note} from "../src/lib/notes-store";
const sample=(id:string):Note=>({id,title:"Заметка",body:"<p>Текст</p>",createdAt:1,updatedAt:1,kind:"note"});
const a=noteExportBundleEntryName(0,"../папка\\файл","txt");
const b=noteExportBundleEntryName(1,"../папка\\файл","txt");
assert.ok(a.startsWith("01-")&&a.endsWith(".txt")&&!a.includes("/")&&!a.includes("\\"));
assert.ok(b.startsWith("02-")&&a!==b);
assert.throws(()=>noteExportBundleEntryName(-1,"Заметка","txt"));
assert.doesNotThrow(()=>validateNoteExportBundle([sample("a"),sample("b")]));
assert.throws(()=>validateNoteExportBundle([sample("a"),sample("a")]),/повторяются/);
assert.throws(()=>validateNoteExportBundle([sample("a"),{...sample("b"),kind:"pdf"}]),/PDF/);
assert.throws(()=>validateNoteExportBundle([sample("a")]),/от 2 до 10/);
assert.ok(exp.includes("await buildNoteExport(notes[i],format)"));
assert.ok(exp.includes("EXPORT_BUNDLE_LIMIT-total"));
assert.ok(home.includes("shareNoteExportBundle(sources,format,control)"));

assert.equal(noteExportBlockLabel(true,"  План работы  ",null),"План работы");
assert.equal(noteExportBlockLabel(true,"   ","warning"),"Раздел");
for(const [kind,label] of [["important","Важно"],["tip","Совет"],["warning","Предупреждение"],["info","Информация"]]){
 assert.equal(noteExportBlockLabel(false,null,kind),label);
}
assert.equal(noteExportBlockLabel(false,null,"invalid"),"Важно");
assert.ok(exp.includes('heading.textContent=label'));
assert.ok(exp.includes('docxRun(label,{bold:true})'));
assert.ok(exp.includes('items.push({kind:"text",text:label,heading:true})'));
assert.ok(exp.includes('const inner=(label?label+"\\n":"")'));
assert.ok(exp.includes('out.setAttribute("start",String(start))'));

import {splitExportContent} from "../src/lib/wave-export-content";
const nested=[{type:"text",value:"before"},{type:"inline",value:"bold"},{type:"photo",value:"id"},{type:"list",value:"nested"},{type:"text",value:"after"}];
assert.deepEqual(splitExportContent(nested,n=>n.type==="photo"||n.type==="list"),[
 {kind:"inline",nodes:nested.slice(0,2)},{kind:"block",node:nested[2]},{kind:"block",node:nested[3]},{kind:"inline",nodes:nested.slice(4)}
]);
assert.deepEqual(splitExportContent([],()=>false),[]);
assert.ok(exp.includes('const parts=directExportParts(el)'));
assert.ok(exp.includes('traverse(part.node,pending)'));
assert.ok(exp.includes('visit(part.node,pending)'));
assert.ok(exp.includes('const hex=exportColorHex(v)'));
assert.ok(exp.includes('xmlSafeExportText(s)'));

import {buildNoteExportBundle} from "../src/lib/note-export";
import {NoteCopyOperation} from "../src/lib/note-copy";
{
 const operation=new NoteCopyOperation();
 operation.cancel();
 await assert.rejects(buildNoteExportBundle([sample("a"),sample("b")],"txt",{checkpoint:()=>operation.checkpoint()}),/отменено/);
 assert.ok(!operation.isPublished);
}
assert.ok(exp.includes("control?.onProgress?.(i+1,notes.length)"));
assert.ok(exp.includes("control?.onHandoff?.();"));
assert.ok(exp.includes("Filesystem.deleteFile({directory:Directory.Cache,path:name})"));
assert.ok(home.includes('aria-label="Подготовка экспорта"'));
assert.ok(home.includes("Отменить экспорт"));
