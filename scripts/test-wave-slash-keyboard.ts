import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {matchingSlashCommands,nextSlashIndex,jumpSlashIndex,slashCommandAtCaret,slashAtSelection,confirmedSlashDeletion} from "../src/lib/wave-slash-commands";
const list=[{id:"checklist",label:"Список дел"},{id:"heading",label:"Заголовок"},{id:"fold",label:"Сворачиваемый раздел"},{id:"date",label:"Дата"}];
assert.deepEqual(matchingSlashCommands(list,"список").map(x=>x.id),["checklist"]);
assert.deepEqual(matchingSlashCommands(list,"  ЗАГОЛОВОК  ").map(x=>x.id),["heading"]);
assert.deepEqual(matchingSlashCommands(list,"che").map(x=>x.id),["checklist"]);
const aliases=[{id:"checklist",label:"Список дел",keywords:["задача","чеклист"]},
 {id:"heading1",label:"Заголовок 1",keywords:["h1","главный"]}];
assert.deepEqual(matchingSlashCommands(aliases,"задача").map(x=>x.id),["checklist"]);
assert.deepEqual(matchingSlashCommands(aliases,"h1").map(x=>x.id),["heading1"]);
assert.deepEqual(matchingSlashCommands(list,"СвоРАчиваемый Раздел").map(x=>x.id),["fold"]);
assert.deepEqual(matchingSlashCommands(list,"нет совпадений"),[]);
assert.equal(nextSlashIndex(4,0,-1),3);
assert.equal(nextSlashIndex(4,3,1),0);
assert.equal(nextSlashIndex(0,0,1),0);
const editor=readFileSync("src/routes/editor.$id.tsx","utf8");
for(const token of ["matchingSlashCommands(blockChoices,slashText)","onKeyDownCapture={event=>","nextSlashIndex(","setSlashActive(","aria-selected={slashActive===index}","Команда не найдена"])
 assert.ok(editor.includes(token),token);
assert.ok(!editor.includes("window.prompt("),"Page labels should use an in-app dialog");
assert.ok(editor.includes("aria-label=\"Название страницы\""));
console.log("Slash commands keyboard support and in-app page naming checked");

const ranked=[{id:"other",label:"Предварительный список"},
 {id:"checklist",label:"Список дел",keywords:["задача"]},
 {id:"list",label:"Список избранных",keywords:["список"]}];
assert.deepEqual(matchingSlashCommands(ranked,"список").map(x=>x.id),["list","checklist","other"]);
assert.deepEqual(matchingSlashCommands(ranked,"пред").map(x=>x.id),["other"]);
assert.deepEqual(matchingSlashCommands(ranked,"список избранных").map(x=>x.id),["list"]);


// Media insertion is a first-class slash action, not only a toolbar button.
for(const command of ['id:"gallery"','id:"camera"','id:"drawing"']){
 assert.ok(editor.includes(command),command);
}
assert.ok(editor.includes('if(kind==="gallery")addImage(original);else addCameraImage(original);'));
assert.ok(!editor.includes('chain.run();addCameraImage()'));
assert.ok(editor.includes('if(kind==="drawing"){chain.insertWaveDrawing().run();return;}'));
assert.ok(editor.includes('if(kind==="tape"&&editor.state.selection.empty)'),
 "Tape must not delete the slash query when the selection is empty");
const media=[{id:"gallery",label:"Фотография из галереи",keywords:["фото","картинка"]},
 {id:"camera",label:"Сфотографировать",keywords:["камера","снимок"]},
 {id:"drawing",label:"Рисунок",keywords:["рисовать","полотно"]}];
assert.deepEqual(matchingSlashCommands(media,"камера").map(item=>item.id),["camera"]);
assert.deepEqual(matchingSlashCommands(media,"рисовать").map(item=>item.id),["drawing"]);
assert.deepEqual(matchingSlashCommands(media,"фото").map(item=>item.id),["gallery","camera"],
 "Both gallery and camera match a photo search; gallery is the first suggestion");

assert.deepEqual(slashCommandAtCaret("/"),{query:"",length:1});
assert.deepEqual(slashCommandAtCaret("Текст /задачи"),{query:"задачи",length:7});
assert.deepEqual(slashCommandAtCaret("План\n/задачи"),{query:"задачи",length:7});
assert.deepEqual(slashCommandAtCaret("План /заголовок"),{query:"заголовок",length:10});
for(const invalid of ["https://example.com","a/b","text /задачи!","x/heading","//задача"]){
 assert.equal(slashCommandAtCaret(invalid),null,invalid);
}
assert.deepEqual(matchingSlashCommands([{id:"x",label:"Ёлка"}],"елка").map(v=>v.id),["x"]);
assert.ok(editor.includes("slashAtSelection(currentEditor.state.selection)?.query??null"));
assert.ok(editor.includes("slashAtSelection(editor.state.selection)?.length"));
assert.ok(editor.includes('id:"checklist3"'));
assert.ok(editor.includes('id:"checklist5"'));

assert.ok(editor.includes("setSlashText(editor.isEditable?slashAtSelection(currentSelection)?.query??null:null)"),
 "Moving the cursor must close the stale slash palette");
assert.ok(editor.includes("setSlashText(currentEditor.isEditable?slashAtSelection(currentEditor.state.selection)"),
 "Text selections must never leave an active insertion command");

assert.ok(editor.includes('id:"checklist10"'),"Menu offers ten checkboxes at once");
assert.ok(editor.includes('kind==="checklist10"'),"Ten-task command is dispatched");
assert.ok(editor.includes('kind==="checklist5"?5:10'),
 "Bounded ten-row insertion reuses the same undoable editor chain");

assert.ok(editor.includes('id:"code"'),"Slash palette supports a code block");
assert.ok(editor.includes('chain.toggleCodeBlock().run()'),"Code block uses existing Tiptap command");

// Combining marks and horizontal Unicode spaces are valid in multilingual commands.
assert.deepEqual(slashCommandAtCaret("/е\u0308лка"),{query:"е\u0308лка",length:6});
assert.deepEqual(matchingSlashCommands([{id:"x",label:"Новая страница"}],"новая\u00a0  страница").map(v=>v.id),["x"]);
assert.equal(slashCommandAtCaret("text /page\n"),null);
assert.equal(slashCommandAtCaret("text /page\uFFFC"),null);
assert.ok(editor.includes("!selection.empty||slashText===null||!actual||actual.query!==slashText"));
assert.ok(editor.includes("chooseBlock(item.id,true)"));
assert.ok(editor.includes("const slashLength=fromSlash?"));

import {Schema} from "@tiptap/pm/model";
import {TextSelection,EditorState} from "@tiptap/pm/state";
const schema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"inline*"},codeBlock:{group:"block",content:"text*",code:true,marks:""},text:{group:"inline"}},marks:{waveTape:{},link:{},code:{code:true},strong:{}}});
const atEnd=(node:any)=>{
 const doc=schema.nodes.doc.create(null,[node]);
 return EditorState.create({schema,doc,selection:TextSelection.create(doc,node.nodeSize-1)}).selection;
};
const paragraph=(text:string,marks:any[]=[])=>schema.nodes.paragraph.create(null,schema.text(text,marks));
assert.deepEqual(slashAtSelection(atEnd(paragraph("текст /h6"))),{query:"h6",length:3});
assert.equal(slashAtSelection(atEnd(schema.nodes.codeBlock.create(null,schema.text("/page")))),null);
for(const name of ["waveTape","link","code"])assert.equal(slashAtSelection(atEnd(paragraph("/page",[schema.marks[name].create()]))),null);
const mixed=schema.nodes.paragraph.create(null,[schema.text("/pa",[schema.marks.waveTape.create()]),schema.text("ge")]);
assert.equal(slashAtSelection(atEnd(mixed)),null);
assert.deepEqual(slashAtSelection(atEnd(paragraph("a".repeat(300)+" /h6"))),{query:"h6",length:3});
assert.equal(slashAtSelection(atEnd(paragraph("a".repeat(300)+"/h6"))),null);
for(const level of [4,5,6])assert.ok(editor.includes('chain.setHeading({level:'+level+'}).run()'));
assert.ok(editor.includes("editor.view.composing"));
assert.ok(editor.includes("event.keyCode===229"));

// A caret within a literal command-like word or URL must not remove a prefix.
const inside=(value:string,offset:number)=>{
 const node=paragraph(value),doc=schema.nodes.doc.create(null,[node]);
 return EditorState.create({schema,doc,selection:TextSelection.create(doc,offset+1)}).selection;
};
assert.equal(slashAtSelection(inside("/page",3)),null);
assert.equal(slashAtSelection(inside("/page/path",5)),null);
assert.deepEqual(slashAtSelection(inside("/page later",5)),{query:"page",length:5});

assert.equal(jumpSlashIndex(30,0,"next"),5);
assert.equal(jumpSlashIndex(30,28,"next"),29);
assert.equal(jumpSlashIndex(30,2,"previous"),0);
assert.equal(jumpSlashIndex(0,9,"next"),0);
assert.equal(jumpSlashIndex(3,NaN,"next"),2);
assert.ok(editor.includes("ref={slashListRef}"));
assert.ok(editor.includes('event.key==="PageUp"||event.key==="PageDown"'));

assert.ok(editor.includes('event.key==="Home"||event.key==="End"'));
assert.ok(editor.includes('setSlashActive(event.key==="Home"?0:visibleSlashChoices.length-1)'));
assert.ok(editor.includes("event.ctrlKey||event.metaKey||event.altKey||event.shiftKey"));

const localizedCommands=[{id:"quote",label:"Цитата"},{id:"page",label:"Новая страница"},{id:"checklist",label:"Список дел"},{id:"drawing",label:"Рисунок"}];
assert.deepEqual(matchingSlashCommands(localizedCommands,"дәйексөз").map(x=>x.id),["quote"]);
assert.deepEqual(matchingSlashCommands(localizedCommands,"парақ").map(x=>x.id),["page"]);
assert.deepEqual(matchingSlashCommands(localizedCommands,"сурет салу").map(x=>x.id),["drawing"]);
assert.deepEqual(matchingSlashCommands(localizedCommands,"task").map(x=>x.id),["checklist"]);

const allLocalized=[{id:"checklist3",label:"Три задачи"},{id:"checklist5",label:"Пять задач"},{id:"checklist10",label:"Десять задач"},{id:"heading4",label:"Заголовок 4"},{id:"code",label:"Блок кода"}];
assert.deepEqual(matchingSlashCommands(allLocalized,"бес тапсырма").map(x=>x.id),["checklist5"]);
assert.deepEqual(matchingSlashCommands(allLocalized,"он тапсырма").map(x=>x.id),["checklist10"]);
assert.deepEqual(matchingSlashCommands(allLocalized,"төртінші тақырып").map(x=>x.id),["heading4"]);
assert.deepEqual(matchingSlashCommands(allLocalized,"код блогы").map(x=>x.id),["code"]);
const foldSlashSchema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"text*"},waveFold:{group:"block",content:"block+",attrs:{collapsed:{default:false}}},text:{}}});
for(const collapsed of [true,false]){
 const doc=foldSlashSchema.nodes.doc.create(null,[foldSlashSchema.nodes.waveFold.create({collapsed},[foldSlashSchema.nodes.paragraph.create(null,foldSlashSchema.text("/page"))])]);
 const sel=TextSelection.create(doc,7);
 assert.deepEqual(slashAtSelection(sel),collapsed?null:{query:"page",length:5});
}

{
 const choices=[{id:"page3",label:"Три новые страницы"},{id:"page5",label:"Пять новых страниц"},{id:"paragraph",label:"Обычный текст"},{id:"page",label:"Новая страница"},{id:"separator",label:"Разделитель"}];
 for(const [query,id] of [["three pages","page3"],["бес парақ","page5"],["plain text","paragraph"],["page break","page"],["horizontal rule","separator"]])
  assert.deepEqual(matchingSlashCommands(choices,query).map(x=>x.id),[id]);
}

assert.equal(nextSlashIndex(4,NaN,1),1);
assert.equal(nextSlashIndex(4,99,1),0);
assert.equal(nextSlashIndex(4,-2,-1),3);
assert.equal(nextSlashIndex(4,2,NaN as any),2);
assert.equal(jumpSlashIndex(10,4,"invalid" as any),4);
const supplementary="𐐨".repeat(40);
assert.deepEqual(slashCommandAtCaret("/"+supplementary),{query:supplementary,length:81});
assert.deepEqual(matchingSlashCommands([{id:"x",label:supplementary}],supplementary).map(x=>x.id),["x"]);
assert.equal(slashCommandAtCaret("/"+supplementary+"𐐨"),null);
assert.deepEqual(matchingSlashCommands([{id:"x",label:supplementary+"𐐨"}],supplementary+"𐐨"),[]);
assert.deepEqual(matchingSlashCommands([{id:"heading",label:"Заголовок"},{id:"heading1",label:"Заголовок 1"}],"екінші тақырып").map(x=>x.id),["heading"]);

// Hyphenated searches are equivalent to the space-separated existing commands.
const hyphenChoices=[{id:"page",label:"Новая страница"},{id:"heading",label:"Заголовок 2"},{id:"code",label:"Блок кода"}];
assert.deepEqual(matchingSlashCommands(hyphenChoices,"page-break").map(x=>x.id),["page"]);
assert.deepEqual(matchingSlashCommands(hyphenChoices,"heading-2").map(x=>x.id),["heading"]);
assert.deepEqual(matchingSlashCommands(hyphenChoices,"блок-кода").map(x=>x.id),["code"]);
assert.deepEqual(slashCommandAtCaret("/page-break"),{query:"page-break",length:11});

 // Localized keyboards can insert non-breaking or typographic hyphens.
 // Normalize search but preserve the exact typed deletion range.
 for(const query of ["page\u2011break","page\u2013break","page\u2010break"]){
  assert.deepEqual(matchingSlashCommands(hyphenChoices,query).map(x=>x.id),["page"]);
  assert.deepEqual(slashCommandAtCaret("/"+query),{query,length:query.length+1});
 }

// The raw limit applies to detection and matching; matching additionally
// rejects terms that expand past 40 normalized code points.
const ligatureQuery="ﬃ".repeat(20);
assert.deepEqual(slashCommandAtCaret("/"+ligatureQuery),{query:ligatureQuery,length:21});
assert.deepEqual(matchingSlashCommands([{id:"ligature",label:"ffi".repeat(20)}],ligatureQuery).map(x=>x.id),[]);
for(const [raw,expected] of [["ﬃ".repeat(13)+"a",["ligature"]],["ﬃ".repeat(13)+"ab",[]],["ﬃ".repeat(14),[]]] as const){
 assert.deepEqual(slashCommandAtCaret("/"+raw),{query:raw,length:raw.length+1});
 assert.deepEqual(matchingSlashCommands([{id:"ligature",label:raw.normalize("NFKC")}],raw).map(x=>x.id),expected);
}
assert.equal(slashCommandAtCaret("/"+" ".repeat(41)),null);
assert.deepEqual(matchingSlashCommands(list," ".repeat(41)),[]);

 // Existing commands remain discoverable with common English/Kazakh wording and digits.
 const additionalAliases=[{id:"checklist",label:"Список дел"},{id:"checklist3",label:"Три задачи"},{id:"checklist5",label:"Пять задач"},{id:"checklist10",label:"Десять задач"},{id:"fold",label:"Раздел"},{id:"gallery",label:"Фото"},{id:"tape",label:"Скрыть ответ"},{id:"page3",label:"Три страницы"},{id:"page5",label:"Пять страниц"}];
 for(const [query,id] of [["checkbox","checklist"],["3 tasks","checklist3"],["5 тапсырма","checklist5"],["10 тапсырма","checklist10"],["collapsible section","fold"],["IMAGE","gallery"],["жауапты жасыру","tape"],["3 бет","page3"],["5 парақ","page5"]])
  assert.equal(matchingSlashCommands(additionalAliases,query)[0]?.id,id,query);
 assert.deepEqual(matchingSlashCommands([{id:"constructor",label:"Example"}],"example").map(x=>x.id),["constructor"]);

 // The existing recorder is also reachable through the insertion palette.
 const audioChoice=[{id:"audio",label:"Записать аудио"}];
 for(const query of ["диктофон","record audio","voice recording","дыбыс жазу","дауыс жазу"])
  assert.equal(matchingSlashCommands(audioChoice,query)[0]?.id,"audio");
 assert.ok(editor.includes('id:"audio",label:"Записать аудио"'));
 assert.ok(editor.includes("void startRecording().then(started=>"));
 assert.ok(editor.includes("confirmedSlashDeletion(original,editor.state.selection)"));
 {
  const schema=foldSlashSchema;
  const para=(value:string)=>schema.nodes.paragraph.create(null,schema.text(value));
  const doc=schema.nodes.doc.create(null,[para("note /audio")]);
  const at=TextSelection.create(doc,12);
  assert.deepEqual(confirmedSlashDeletion(at,at),{from:6,to:12});
  assert.equal(confirmedSlashDeletion(at,TextSelection.create(doc,5)),null);
  const different=schema.nodes.doc.create(null,[para("note /audio")]);
  assert.equal(confirmedSlashDeletion(at,TextSelection.create(different,12)),null);
  const folded=schema.nodes.doc.create(null,[schema.nodes.waveFold.create({collapsed:true},[para("/audio")])]);
  const hidden=TextSelection.create(folded,8);
  assert.equal(confirmedSlashDeletion(hidden,hidden),null);
 }

const imageInsert=editor.slice(editor.indexOf("const enqueueImage="),editor.indexOf("const attachAudio ="));
assert.ok(imageInsert.includes("original?confirmedSlashDeletion(original,editor.state.selection):null"));
assert.ok(imageInsert.indexOf("await saveImageFile(valid)")<imageInsert.indexOf("if(range)chain.deleteRange(range)"));
assert.ok(imageInsert.includes("if(original&&!range)throw Error"));
assert.ok(imageInsert.includes("if(!chain.insertWaveImage(imageId).run())throw Error"));
assert.ok(imageInsert.includes("await deleteImageFile(imageId)"));
assert.ok(imageInsert.includes('picker.addEventListener("cancel",()=>picker.remove()'));

// Reordered partial words still prioritise command word beginnings over arbitrary substrings.
assert.deepEqual(matchingSlashCommands([
 {id:"a",label:"Представление пересчёт"},
 {id:"b",label:"Счёт представления"},
 {id:"c",label:"Предварительный подсчёт"}
],"счёт пред").map(item=>item.id),["b","a","c"]);

assert.deepEqual(matchingSlashCommands(list,"—"),[]);
assert.deepEqual(matchingSlashCommands(list,"- -"),[]);
assert.deepEqual(matchingSlashCommands(list," "),list);
const headingShortcuts=[{id:"heading1",label:"Заголовок первого уровня"},{id:"heading",label:"Заголовок второго уровня"},{id:"heading3",label:"Заголовок третьего уровня"},{id:"heading4",label:"Заголовок четвёртого уровня"},{id:"heading5",label:"Заголовок пятого уровня"},{id:"heading6",label:"Заголовок шестого уровня"}];
for(let n=1;n<=6;n++){
 const id=n===2?"heading":"heading"+n;
 assert.equal(matchingSlashCommands(headingShortcuts,"h"+n)[0]?.id,id);
 assert.equal(matchingSlashCommands(headingShortcuts,"заголовок "+n)[0]?.id,id);
}

// Compact, spaced and typographic shortcuts must select the exact heading level.
{
 const headings=[{id:"heading",label:"Заголовок"},{id:"heading1",label:"Заголовок 1"},{id:"heading3",label:"Заголовок 3"},{id:"heading4",label:"Заголовок 4"},{id:"heading5",label:"Заголовок 5"},{id:"heading6",label:"Заголовок 6"}];
 for(const [query,id] of [["h 1","heading1"],["h-2","heading"],["heading3","heading3"],["заголовок4","heading4"],["тақырып 5","heading5"],["h６","heading6"]]){
  assert.deepEqual(matchingSlashCommands(headings,query).map(item=>item.id),[id]);
  assert.deepEqual(slashCommandAtCaret("/"+query),{query,length:query.length+1});
 }
}

 // Numeric shortcuts for existing bulk actions must not choose another count.
 {
  const choices=[{id:"checklist",label:"Список дел"},{id:"checklist3",label:"Три задачи"},{id:"checklist5",label:"Пять задач"},{id:"checklist10",label:"Десять задач"},{id:"page",label:"Страница"},{id:"page3",label:"Три страницы"},{id:"page5",label:"Пять страниц"}];
  for(const [query,id] of [["3tasks","checklist3"],["задач 10","checklist10"],["5-тапсырма","checklist5"],["1 task","checklist"],["страниц3","page3"],["5pages","page5"],["бет 5","page5"],["1 парақ","page"]]){
   assert.deepEqual(matchingSlashCommands(choices,query).map(item=>item.id),[id]);
   assert.deepEqual(slashCommandAtCaret("/"+query),{query,length:query.length+1});
  }
  for(const query of ["2 tasks","10 pages","0 задач","4 бет"])assert.deepEqual(matchingSlashCommands(choices,query),[]);
 }

{
 const choices=[{id:"heading",label:"Заголовок 2"},{id:"heading3",label:"Заголовок 3"},{id:"checklist5",label:"Пять задач"},{id:"page3",label:"Три страницы"}];
 for(const [query,id] of [["h٣","heading3"],["۵ задач","checklist5"],["٣ бет","page3"],["5 задачами","checklist5"]]){
  assert.deepEqual(matchingSlashCommands(choices,query).map(item=>item.id),[id]);
  assert.deepEqual(slashCommandAtCaret("/"+query),{query,length:query.length+1});
 }
 assert.deepEqual(matchingSlashCommands(choices,"heading1"),[]);
 assert.deepEqual(matchingSlashCommands(choices,"٢ бет"),[]);
}

{
 const choices=[{id:"heading",label:"Заголовок 2"},{id:"heading1",label:"Заголовок 1"},{id:"heading3",label:"Заголовок 3"}];
 for(const q of ["h7","heading 0","заголовок 10","тақырып ٧","h99999999999999999999"])assert.deepEqual(matchingSlashCommands(choices,q),[]);
 assert.deepEqual(matchingSlashCommands(choices,"h03").map(c=>c.id),["heading3"]);
}

 // Localised checklist names and page-break shortcuts resolve exact counts.
 {
  const choices=[{id:"checklist",label:"Список дел"},{id:"checklist3",label:"Три задачи"},{id:"checklist5",label:"Пять задач"},{id:"checklist10",label:"Десять задач"},{id:"page",label:"Страница"},{id:"page3",label:"Три страницы"},{id:"page5",label:"Пять страниц"}];
  for(const [query,id] of [["checklist03","checklist3"],["чек-лист 5","checklist5"],["10 check lists","checklist10"],["page break 3","page3"],["5 page breaks","page5"],["1 странице","page"]]){
   assert.deepEqual(matchingSlashCommands(choices,query).map(item=>item.id),[id],query);
  }
  for(const query of ["checklist4","чек лист 2","page break 10"])assert.deepEqual(matchingSlashCommands(choices,query),[]);
 }

 {
  const choices=[{id:"checklist",label:"Список дел"},{id:"checklist3",label:"Три задачи"},{id:"checklist5",label:"Пять задач"},{id:"checklist10",label:"Десять задач"}];
  for(const [q,id] of [["3 to-do lists","checklist3"],["to do 5","checklist5"],["10 списков дел","checklist10"],["список дел 1","checklist"],["істер тізімі 5","checklist5"]])
   assert.deepEqual(matchingSlashCommands(choices,q).map(c=>c.id),[id],q);
  for(const q of ["2 to-do lists","4 списка дел","істер тізімі 7"])assert.deepEqual(matchingSlashCommands(choices,q),[]);
 }

 // Compatibility expansion must not bypass the command query budget.
 {
  const ligature=String.fromCodePoint(0xFB03);
  const query=ligature.repeat(14);
  const commands=[{id:"example",label:"ffi".repeat(14)}];
  assert.equal(slashCommandAtCaret("/"+query)?.query,query);
  assert.deepEqual(matchingSlashCommands(commands,query),[]);
  assert.deepEqual(matchingSlashCommands(commands,ligature.repeat(13)),commands);
 }

// Common inflected heading names still resolve exactly one existing level.
{
 const choices=[{id:"heading",label:"Заголовок 2"},{id:"heading3",label:"Заголовок 3"},{id:"heading6",label:"Заголовок 6"}];
 for(const [q,id] of [["заголовки 3","heading3"],["заголовка 2","heading"],["тақырыптар 6","heading6"],["headings 3","heading3"]])assert.deepEqual(matchingSlashCommands(choices,q).map(c=>c.id),[id],q);
 for(const q of ["заголовки 7","headings 9","тақырыптар 0"])assert.deepEqual(matchingSlashCommands(choices,q),[]);
}

{
 const choices=[{id:"checklist",label:"Список дел"},{id:"checklist3",label:"Три задачи"},{id:"checklist5",label:"Пять задач"},{id:"page",label:"Страница"},{id:"page3",label:"Три страницы"},{id:"page5",label:"Пять страниц"}];
 for(const [query,id] of [["3 checkboxes","checklist3"],["check box 5","checklist5"],["new pages 3","page3"],["5 новых страниц","page5"],["новая страница 1","page"]])assert.deepEqual(matchingSlashCommands(choices,query).map(c=>c.id),[id],query);
 for(const query of ["2 checkboxes","4 new pages","10 новых страниц"])assert.deepEqual(matchingSlashCommands(choices,query),[]);
}

// Natural number-first heading queries select the exact existing level.
{
 const choices=[{id:"heading1",label:"Заголовок 1"},{id:"heading",label:"Заголовок 2"},{id:"heading3",label:"Заголовок 3"},{id:"heading6",label:"Заголовок 6"}];
 for(const [q,id] of [["2 заголовок","heading"],["3 headings","heading3"],["６ тақырып","heading6"],["١ heading","heading1"]])assert.deepEqual(matchingSlashCommands(choices,q).map(c=>c.id),[id],q);
 for(const q of ["0 заголовок","7 headings","4 тақырып"])assert.deepEqual(matchingSlashCommands(choices,q),[]);
}
