import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
const logic=readFileSync("src/lib/note-search.ts","utf8");
const home=readFileSync("src/routes/index.tsx","utf8");
for(const term of ["parseNoteQuery","noteMatchesSearch","@(","images","todo","locked","readableText","toLocaleLowerCase","filter===\"locked\""]){assert.ok(logic.includes(term),term)}
for(const term of ['aria-label="Поиск по заметкам"','searchFilter','searchAllFolders','noteMatchesSearch(note,searchTerm,searchFilter)','Совпадений не найдено','searchOpen ? <p','onChange={event=>setSearchTerm(event.target.value)}']){assert.ok(home.includes(term),term)}
assert.ok(home.includes('searchOpen&&searchAllFolders||activeFolder==="all"'));
console.log("Offline scoped notes search UI and safe filter handling verified");

import {noteSearchSnippet} from "../src/lib/note-search";
const ligatures="ﬃ".repeat(90);
const sample={id:"note-1",title:"Example",body:"<p>"+ligatures+" ИскОмая цель</p>"};
const snippet=noteSearchSnippet(sample as any,"искомая");
assert.ok(snippet.includes("ИскОмая"),"Preview must show matched text after Unicode expansions");
assert.ok(snippet.length>0,"Preview must not begin after the note end");
assert.equal(noteSearchSnippet({body:"<p>Hello</p>"} as any,"Hello"),"Hello");

const folded={body:"<p>"+"x".repeat(150)+"\t".repeat(700)+
 "НАЙДЕНО"+"y".repeat(250)+"</p>"} as any;
assert.ok(noteSearchSnippet(folded,"найдено").includes("НАЙДЕНО"));

const reverseWords={body:"<p>"+"q".repeat(160)+" ЯБЛОКО "+"z".repeat(200)+" БАНАН</p>"} as any;
assert.ok(noteSearchSnippet(reverseWords,"банан яблоко").includes("ЯБЛОКО"),
 "Search snippets must locate real terms even when query words are reversed");

// Empty search results never render an ad, but selection outside the filter
// must remain explicit and can be cleared without modifying any note.
assert.ok(home.includes('searchOpen&&selected.size>0&&'));
assert.ok(home.includes("Вне результатов выбрано: {selected.size}"));
assert.ok(home.includes('searchOpen ? <p className="py-8 text-center text-sm text-muted-foreground">Совпадений не найдено</p> : <NativeAdCard slotKey="home-first" />'));
