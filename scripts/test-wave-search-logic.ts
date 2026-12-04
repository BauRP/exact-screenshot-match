import {strict as assert} from "node:assert";
import {normalizeSearchText,noteSearchSnippet,noteMatchesSearch,readableText} from "../src/lib/note-search";
assert.equal(normalizeSearchText("Ёж  ПРИШЁЛ"),"еж пришел");
assert.equal(normalizeSearchText("  КАЗАХСТАН   "), "казахстан");
const note={id:"a",title:"Рабочие заметки",body:"<p>Большой жёлтый дневник о поездке.</p>",createdAt:1,updatedAt:1};
assert.equal(noteMatchesSearch(note,"желтый"),true);
assert.equal(noteMatchesSearch(note,"поездке большой"),true);
assert.equal(noteMatchesSearch(note,"неизвестное"),false);
assert.ok(noteSearchSnippet(note,"дневник").includes("дневник"));
assert.equal(noteSearchSnippet({...note,body:""},"дневник"),"");
const concealed='<p>Обычный текст <span data-wave-tape="true">Секретный ответ</span> открыт.</p>';
assert.equal(readableText(concealed).includes("Секретный ответ"),false);
assert.equal(noteMatchesSearch({...note,body:concealed},"Секретный"),false);
assert.equal(noteSearchSnippet({...note,body:concealed},"ответ").includes("Секретный"),false);
console.log("Cyrillic normalization, word-order-independent search and snippets passed");

// A long paragraph with collapsed whitespace must keep the visible match in
// the preview instead of cutting a completely different part of the text.
const noisy={...note,body:"<p>"+"a".repeat(220)+" ".repeat(800)+
 "ИСКОМАЯ-СТРОКА"+"z".repeat(400)+"</p>"};
const noisySnippet=noteSearchSnippet(noisy,"искомая");
assert.ok(noisySnippet.includes("ИСКОМАЯ-СТРОКА"),
 "Search snippet must map offsets through collapsed whitespace");

const rich={...note,body:'<p title="неиндексируемый > атрибут">По<strong>иск</strong> &#x41;&#66; &amp;lt;</p>'};
assert.equal(noteMatchesSearch(rich,"поиск AB"),true);
assert.equal(noteMatchesSearch(rich,"неиндексируемый"),false);
assert.ok(readableText(rich.body).includes("&lt;"));
const fake={...note,body:'<p title="data-wave-image data-audio-note data-wave-drawing data-wave-page-break">data-wave-image</p><!-- <img src="x"> -->'};
for(const filter of ["images","audio","drawings","pages","todo","pending"] as const)assert.equal(noteMatchesSearch(fake,"",filter),false,filter);
assert.equal(noteMatchesSearch({...note,body:'<div data-wave-image="true"></div>'},"@images"),true);
assert.equal(noteMatchesSearch({...note,body:'<div data-audio-note="true"></div>'},"@audio"),true);
assert.equal(noteMatchesSearch({...note,body:'<div data-wave-drawing="true"></div>'},"@drawings"),true);
assert.equal(noteMatchesSearch({...note,body:'<div data-wave-page-break="true"></div>'},"@pages"),true);
assert.equal(noteMatchesSearch({...note,body:'<div data-type=wave-check-item data-done=false>Task</div>'},"@pending"),true);
assert.equal(noteMatchesSearch({...note,body:'<span title="data-wave-tape">Visible</span>'},"Visible"),true);
assert.equal(noteMatchesSearch({...note,body:'<span data-wave-tape="true">Hidden</span>'},"Hidden"),false);
assert.equal(noteMatchesSearch(note,"@locked"),false);
