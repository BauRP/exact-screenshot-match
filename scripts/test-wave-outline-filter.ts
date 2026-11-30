import {strict as assert} from "node:assert";
import {filterNoteOutline,outlineOnPage,currentOutlinePosition,type OutlineItem} from "../src/lib/note-outline";
import {readFileSync} from "node:fs";
const items:OutlineItem[]=[
 {pos:0,depth:1,title:"Рабочий план",type:"heading"},
 {pos:10,depth:2,title:"Мой раздел",type:"fold"},
 {pos:20,depth:1,title:"Страница 2",type:"page"}];
assert.equal(filterNoteOutline(items,"раздел").length,1);
assert.deepEqual(filterNoteOutline(items,"", "page").map(x=>x.pos),[20]);
assert.deepEqual(filterNoteOutline(items,"ПЛАН","heading").map(x=>x.pos),[0]);
assert.equal(filterNoteOutline(items,"", "all").length,3);
const ui=readFileSync("src/routes/editor.$id.tsx","utf8");
for(const x of ["Поиск по оглавлению","Тип элемента оглавления","filterNoteOutline(collectNoteOutline(editor.state.doc),outlineQuery,outlineFilter)"])assert.ok(ui.includes(x),x);
console.log("Offline outline filters and editor integration passed");

assert.equal(filterNoteOutline([{pos:42,depth:2,title:"Ёлка и заметки",type:"fold"}],"елка")[0]?.pos,42,
 "Russian Ё and Е should find the same outline heading");
assert.deepEqual(filterNoteOutline(items,"  РАБОЧИЙ   ПЛАН  ","heading").map(i=>i.pos),[0]);

assert.deepEqual(filterNoteOutline([
 {pos:100,depth:2,title:"Проект 2026 Android",type:"heading"},
 {pos:200,depth:1,title:"Заметки 2026",type:"heading"}
],"android проект","heading").map(x=>x.pos),[100],
 "Several words can match a heading in either order");
assert.deepEqual(filterNoteOutline(items,"  план   рабочий  ","heading").map(x=>x.pos),[0]);
assert.deepEqual(filterNoteOutline(items,"страница 2","page").map(x=>x.pos),[20]);
assert.equal(filterNoteOutline(items,"неизвестный термин").length,0);

import {Schema} from "@tiptap/pm/model";
const schema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"text*"},wavePageBreak:{group:"block",atom:true},text:{group:"inline"}}});
const paragraph=schema.nodes.paragraph.create(null,schema.text("abc"));
const doc=schema.nodes.doc.create(null,[paragraph,schema.nodes.wavePageBreak.create(),paragraph]);
const divider=paragraph.nodeSize;
const pageItems:OutlineItem[]=[{pos:0,depth:1,title:"First",type:"heading"},{pos:divider,depth:1,title:"Second",type:"page"},{pos:divider+1,depth:1,title:"Second heading",type:"heading"}];
assert.deepEqual(outlineOnPage(pageItems,doc,1).map(x=>x.pos),[0]);
assert.deepEqual(outlineOnPage(pageItems,doc,2).map(x=>x.pos),[divider,divider+1]);
assert.deepEqual(outlineOnPage(pageItems,doc,3),[]);
assert.ok(ui.includes("Только текущая страница"));

assert.equal(currentOutlinePosition(doc,1),undefined);
assert.equal(currentOutlinePosition(doc,divider),divider);
assert.equal(currentOutlinePosition(doc,divider+2),divider);
assert.equal(currentOutlinePosition(doc,-1),undefined);
const nestedSchema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"text*"},heading:{group:"block",content:"text*"},waveFold:{group:"block",content:"block+"},text:{group:"inline"}}});
const nestedHeading=nestedSchema.nodes.heading.create(null,nestedSchema.text("Title"));
const nestedParagraph=nestedSchema.nodes.paragraph.create(null,nestedSchema.text("Body"));
const nestedFold=nestedSchema.nodes.waveFold.create(null,[nestedHeading,nestedParagraph]);
const nestedDoc=nestedSchema.nodes.doc.create(null,[nestedFold]);
assert.equal(currentOutlinePosition(nestedDoc,0),0);
assert.equal(currentOutlinePosition(nestedDoc,2),1);
assert.equal(currentOutlinePosition(nestedDoc,2+nestedHeading.nodeSize),0);
assert.ok(ui.includes('aria-current={item.pos===activeOutlinePos?"location":undefined}'));
