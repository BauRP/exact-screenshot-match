import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
const s=readFileSync("src/lib/notes-store.ts","utf8");
const c=readFileSync("src/components/NoteCard.tsx","utf8");
const h=readFileSync("src/routes/index.tsx","utf8");
assert.ok(s.includes("cardColor?: string"));
assert.ok(s.includes('cardColor: typeof input.cardColor === "string"'));
assert.ok(c.includes("backgroundColor:cardBg"));
assert.ok(c.includes("const muted = cardBg?"));
assert.ok(h.includes('aria-label="Цвет карточки"'));
assert.ok(h.includes('aria-label="Переместить в папку"'));
assert.ok(h.includes("updateNote(note.id,{cardColor:color||undefined})"));
assert.ok(h.includes("updateNote(note.id,{folderId:folder.id})"));
assert.ok(!h.includes('aria-label="Найти в заметке"'));
console.log("Card-only colors and existing-folder actions checked");

assert.ok(h.includes('aria-label="Свой цвет карточки"'));
assert.ok(h.includes("applySelectedCardColor(customCardColor.toUpperCase())"));
assert.ok(h.includes('assertNoteCardSelection("cardColor",expected)'));
assert.ok(h.includes("onClick={()=>applySelectedCardColor(color)}"));

import {noteCardColors} from "../src/lib/note-caret-color";
const luminance=(hex:string)=>{
 const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
 return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
};
for(const bg of ["#FFFFFF","#000000","#777777","#808080","#EF4444","#0EA5E9","#A1A1AA","#16A34A","#FDE68A"]){
 const colors=noteCardColors(bg),base=luminance(bg);
 for(const foreground of [colors.ink,colors.muted]){
  const ink=luminance(foreground);
  assert.ok((Math.max(base,ink)+.05)/(Math.min(base,ink)+.05)>=4.5,bg+" "+foreground);
 }
}
assert.deepEqual(noteCardColors("#FFFFFF"),{ink:"#18181B",muted:"#3F3F46"});
assert.deepEqual(noteCardColors("#000000"),{ink:"#FFFFFF",muted:"#E5E7EB"});

import {normalizedCardColor} from "../src/lib/note-appearance";
for(const [input,expected] of [["#abc","#AABBCC"],["abc","#AABBCC"],["123456","#123456"],["#ff00aa","#FF00AA"],["#000","#000000"]])assert.equal(normalizedCardColor(input),expected);
for(const input of ["","#abcd","#12345678","##abc","red","url(x)"])assert.equal(normalizedCardColor(input),null);
assert.ok(h.includes("normalizedCardColor(color)"));
assert.ok(h.includes('aria-label="Предпросмотр цвета карточки"'));
assert.ok(h.includes("noteCardColors(normalizedCardColor(customCardColor)!)"));

assert.ok(h.includes("cardColorState===color}"));
assert.ok(h.includes("normalizedCardColor(customCardColor)===cardColorState"));
assert.ok(h.includes('if(event.key!=="Enter"||event.nativeEvent.isComposing||event.keyCode===229)return;'));
assert.ok(h.includes("if(next&&next!==cardColorState&&!copyBusy&&!transferBusy&&selectedNotes.length)applySelectedCardColor(next)"));

// Legacy short HEX is rendered exactly as the same full HEX selection.
assert.ok(c.includes('normalizedCardColor(note.cardColor??"")??undefined'));
assert.deepEqual(noteCardColors(normalizedCardColor("#abc")!),noteCardColors("#AABBCC"));
