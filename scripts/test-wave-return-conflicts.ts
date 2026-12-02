import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
const helper=readFileSync("src/lib/wave-note-conflicts.ts","utf8");
const home=readFileSync("src/routes/index.tsx","utf8");
const transfer=readFileSync("src/lib/note-transfer.ts","utf8");
const native=readFileSync("android-overlay/app/src/main/java/app/lovable/supernotes/NativeAudioRecorderPlugin.java","utf8");
for(const marker of ["findReturnedOriginal","n.id===originId","n.originId===originId","combineReturnedBodies","replacementBackup",'copyTitleWithSuffix(source.title," — до замены")',"local.body+","received.body"]){
 assert.ok(helper.includes(marker),marker);
}
for(const marker of ['doImportWave("copy")','doImportWave("replace")','doImportWave("combine")','acceptReturnedNote(original.id,incoming.id,mode,original.updatedAt,incoming.updatedAt)','receiveWaveNote(incomingWave.file','returnedOriginal?.kind!=="pdf"']){
 assert.ok(home.includes(marker),marker);
}
assert.ok(transfer.includes('kind:envelope.note.kind==="pdf"?"pdf":"note"'));
assert.ok(native.includes('started=SystemClock.elapsedRealtime();'));
assert.ok(native.includes('if(SystemClock.elapsedRealtime()-started<300){clean();'));
assert.ok(native.includes('if(total>MAX_AUDIO_BYTES)throw new IOException'));
assert.ok(native.includes('if(total!=size)throw new IOException'));
assert.ok(readFileSync("src/lib/notes-store.ts","utf8").includes("export function acceptReturnedNote"),"Atomic accept function must exist");
console.log("Safe note-return choices, audio release and version preservation verified");

import {findReturnedOriginal,returnedNoteCandidates} from "../src/lib/wave-note-conflicts";
import type {Note} from "../src/lib/notes-store";
const version=(id:string,updatedAt:number,originId?:string,kind:"note"|"pdf"="note"):Note=>({id,originId,title:id,body:"",createdAt:1,updatedAt,kind});
const copies=[version("older",2,"origin"),version("newer",3,"origin"),version("pdf",4,"origin","pdf")];
assert.deepEqual(returnedNoteCandidates(copies,"origin","note").map(n=>n.id),["newer","older"]);
assert.equal(findReturnedOriginal(copies,"origin","note"),undefined);
assert.equal(findReturnedOriginal([copies[0]],"origin","note")?.id,"older");
assert.equal(findReturnedOriginal([...copies,version("origin",1)],"origin","note")?.id,"origin");
assert.ok(home.includes('aria-label="Выбрать исходную версию"'));
assert.ok(home.includes("if(copySaved){setIncomingWave(null)"));

import {returnedMetadataDifferences} from "../src/lib/wave-note-conflicts";
assert.deepEqual(returnedMetadataDifferences(version("origin",1),{title:"origin",imageCount:0,audioCount:0}),[]);
assert.deepEqual(returnedMetadataDifferences(version("origin",1),{title:"Other",imageCount:2,audioCount:1}),["Название отличается","Фотографии: 0 → 2","Аудиозаписи: 0 → 1"]);
assert.ok(home.includes("returnedMetadataDifferences(returnedOriginal,incomingWave)"));

import {returnedVisibleDifference,returnedNoteComparison} from "../src/lib/wave-note-conflicts";
const diffSource={...version("origin",1),body:"<p>Привет мир</p><span data-wave-tape>SECRET</span>"};
const difference=returnedVisibleDifference(diffSource,{comparisonText:"Привет друг [Скрытый ответ]",visibleLength:28})!;
assert.ok(difference.local.includes("мир"));
assert.ok(difference.received.includes("друг"));
assert.ok(!difference.local.includes("SECRET"));
assert.equal(returnedVisibleDifference({...version("origin",1),body:"<p>same</p>"},{comparisonText:"same",visibleLength:4}),null);
assert.equal(returnedVisibleDifference({...version("origin",1),body:"<p>abcdef</p>"},{comparisonText:"abc",visibleLength:6}),null);
assert.ok(home.includes("returnedVisibleDifference(returnedOriginal,incomingWave)"));

const styledVersion={...version("origin",1),style:{background:"#000000",paperMood:"solid" as const,paperRule:"plain" as const,color:"#FFFFFF"}};
assert.deepEqual(returnedMetadataDifferences(styledVersion,{title:"origin",imageCount:0,audioCount:0,paperStyle:{}}),[]);
assert.deepEqual(returnedMetadataDifferences(styledVersion,{title:"origin",imageCount:0,audioCount:0,paperStyle:{background:"#FDE68A",paperMood:"sage",paperRule:"grid",color:"#18181B"}}),["Цвет листа отличается","Тема листа отличается","Разметка листа отличается","Основной цвет текста отличается"]);

assert.equal(returnedNoteComparison({...version("origin",1),body:"<p>abc</p>"},{comparisonText:"abd",visibleLength:3}),"Видимый текст отличается. Проверьте обе версии перед заменой.");
assert.ok(home.includes("paperStyle:info.paperStyle"));

assert.deepEqual(returnedMetadataDifferences({...version("origin",1),style:{fontSize:18,fontFamily:"Roboto"}},{title:"origin",imageCount:0,audioCount:0,paperStyle:{fontSize:22,fontFamily:"Tinos"}}),["Основной шрифт отличается","Основной размер текста отличается"]);

assert.equal(returnedNoteComparison({...version("origin",1),body:"<p>abcdef</p>"},{comparisonText:"abd",visibleLength:6}),"Видимый текст отличается. Проверьте обе версии перед заменой.");
assert.equal(returnedNoteComparison({...version("origin",1),body:"<p>abcdef</p>"},{comparisonText:"abc",visibleLength:6}),"Видимый текст может отличаться. Проверьте обе версии перед заменой.");

const nearEnd="a".repeat(11998);
const truncatedDiff=returnedVisibleDifference({...version("origin",1),body:"<p>"+nearEnd+"Xmore</p>"},{comparisonText:nearEnd+"Yz",visibleLength:12003});
assert.ok(truncatedDiff?.local.endsWith("…"));
assert.ok(truncatedDiff?.received.endsWith("…"));
assert.ok(truncatedDiff?.local.includes("X"));
assert.ok(truncatedDiff?.received.includes("Y"));

const longSamePrefix="a".repeat(12500);
const longLocal={...version("origin",1),body:"<p>"+longSamePrefix+"X</p>"};
assert.equal(returnedNoteComparison(longLocal,{comparisonText:longSamePrefix.slice(0,12000),comparisonTail:"Y",visibleLength:12501}),"Видимый текст отличается. Проверьте обе версии перед заменой.");
assert.equal(returnedNoteComparison(longLocal,{comparisonText:longSamePrefix.slice(0,12000),comparisonTail:"X",visibleLength:12501}),"Видимый текст может отличаться. Проверьте обе версии перед заменой.");

import {returnedTailDifference} from "../src/lib/wave-note-conflicts";
assert.equal(returnedTailDifference(longLocal,{comparisonTail:"X",visibleLength:12501}),null);
const tailDiff=returnedTailDifference(longLocal,{comparisonTail:"Y",visibleLength:12501});
assert.equal(tailDiff?.local,"…X");
assert.equal(tailDiff?.received,"…Y");
assert.equal(returnedTailDifference(longLocal,{comparisonTail:"Y",visibleLength:12502}),null);
assert.equal(returnedTailDifference({...longLocal,kind:"pdf"},{comparisonTail:"Y",visibleLength:12501}),null);
assert.ok(home.includes("returnedTailDifference(returnedOriginal,incomingWave)"));

const fullA="a".repeat(13000)+"X"+"b".repeat(1000),fullB="a".repeat(13000)+"Y"+"b".repeat(1000);
const fullLocal={...version("origin",1),body:"<p>"+fullA+"</p>"};
const fullPreview={comparisonText:fullB.slice(0,12000),comparisonTail:fullB.slice(-512),comparisonFullText:fullB,visibleLength:fullB.length};
assert.equal(returnedNoteComparison(fullLocal,fullPreview),"Видимый текст отличается. Проверьте обе версии перед заменой.");
const middle=returnedVisibleDifference(fullLocal,fullPreview);
assert.ok(middle?.local.includes("X"));assert.ok(middle?.received.includes("Y"));
assert.ok(middle!.local.length<=100&&middle!.received.length<=100);
assert.equal(returnedVisibleDifference(fullLocal,{...fullPreview,comparisonFullText:fullA}),null);
assert.equal(returnedNoteComparison(fullLocal,{...fullPreview,comparisonFullText:fullA}),"Видимый текст совпадает. Скрытые ответы и вложения могут отличаться.");
assert.ok(home.includes("comparisonFullText:info.comparisonFullText"));
