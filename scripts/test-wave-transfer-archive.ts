import {strict as assert} from "node:assert";
import {zipSync,strToU8} from "fflate";
import {inspectWaveFile,makeWaveNote,transferAudioMime,inspectWaveNotesBundle,selectedWaveBundleIndices,filterWaveBundleEntries,receiveWaveNote,receiveWaveNotesBundle} from "../src/lib/note-transfer";
import type {Note} from "../src/lib/notes-store";

const base={
 format:"wave-notes-single",version:1,originId:"original",
 note:{id:"original",title:"Заметка",body:"<p>Тест</p>",createdAt:1,updatedAt:1},
 audioIds:[],imageIds:[],hasPdf:false,
};
function make(changes:Record<string,unknown>,extra:Record<string,Uint8Array>={}):File{
 const files={"manifest.json":strToU8(JSON.stringify({...base,...changes})),...extra};
 return new File([zipSync(files)],"test.wnote",{type:"application/octet-stream"});
}
async function rejected(changes:Record<string,unknown>,extra:Record<string,Uint8Array>,name:string){
 await assert.rejects(inspectWaveFile(make(changes,extra)),undefined,name);
}
await rejected({},{"../outside.txt":strToU8("bad")},"unrecognized ZIP entry");
await rejected({audioIds:["a","a"]},{"audio/a.blob":strToU8("audio")},"duplicate audio ID");
await rejected({imageIds:["a","a"]},{"images/a.blob":strToU8("image")},"duplicate image ID");
await rejected({audioIds:["a"]},{"audio/a.blob":strToU8("audio")},"orphaned audio file");
await rejected({imageIds:["a"]},{"images/a.blob":strToU8("image")},"orphaned image file");
await rejected({hasPdf:true},{"document.pdf":strToU8("bad")},"PDF on a text note");
console.log("Rejected malformed, unreferenced and untrusted .wnote archive members");

const pdfNote={...base.note,kind:"pdf",pdf:{fileName:"document.pdf"}};
await rejected({note:pdfNote,hasPdf:true},{"document.pdf":strToU8("not a PDF")},"reject forged PDF payload");
const validPdf=strToU8("%PDF-1.7\\n1 0 obj\\n<<>>\\nendobj\\n%%EOF");
const checked=await inspectWaveFile(make({note:pdfNote,hasPdf:true},{"document.pdf":validPdf}));
assert.equal(checked.containsPdf,true);
assert.equal(checked.kind,"pdf");

await rejected({note:{...base.note,kind:"unexpected"}},{},"unknown note kind");
await rejected({audioTypes:{"other":"audio/mp4"}},{},"MIME for undeclared audio");
await rejected({audioTypes:{"other":"text/html"}},{},"unsafe MIME");
assert.equal(transferAudioMime(new Uint8Array([0,0,0,20,102,116,121,112,0,0,0,0])),"audio/mp4");
assert.equal(transferAudioMime(new Uint8Array([0x1a,0x45,0xdf,0xa3])),"audio/webm");
assert.equal(transferAudioMime(strToU8("random"),"audio/webm;codecs=opus"),"audio/webm;codecs=opus");
assert.equal(transferAudioMime(strToU8("random"),"text/html"),"",
 "Older unknown recordings must keep their original empty Blob type for browser sniffing");
const tooManyAudio=Array.from({length:51},(_,i)=>'<div data-audio="audiodb:a'+i+'"></div>').join("");
await assert.rejects(makeWaveNote({...base.note,body:tooManyAudio} as Note),/предел формата/);

const importer=(await import("node:fs")).readFileSync("src/lib/note-transfer.ts","utf8");
assert.ok(importer.includes("stageWaveAttachment(created.audio,fresh,()=>saveNewAudioFile("));
assert.ok(importer.includes("stageWaveAttachment(created.images,fresh,()=>saveNewImageFile("));
assert.ok(importer.includes("stageWaveAttachment(created.pdf,id,()=>saveNewPdfFile("));
assert.ok(importer.includes("async function cleanupStagedNotes(created:StagedIds)"));
assert.ok(importer.includes("created.audio.map(id=>deleteAudioFile(id))"));
assert.ok(importer.includes("created.images.map(id=>deleteImageFile(id))"));
assert.ok(importer.includes("created.pdf.map(id=>deletePdfFile(id))"));
assert.ok(importer.includes("await cleanupStagedNotes(created);"),"Both import modes reclaim staged media on failure");

await rejected({originId:123},{},"Reject numeric origin ID");
await rejected({note:{...base.note,id:123}},{},"Reject numeric note ID");
assert.deepEqual(selectedWaveBundleIndices(3),[0,1,2]);
assert.deepEqual(selectedWaveBundleIndices(3,[2,0]),[0,2]);
assert.deepEqual(selectedWaveBundleIndices(2,[1]),[1]);
for(const invalid of [[],[1,1],[-1],[3],[0.5],[NaN],Array<number>(1),Array<number>(2)])assert.throws(()=>selectedWaveBundleIndices(3,invalid),/Выберите/);
const sparseSelection=new Array<number>(2);sparseSelection[1]=1;
assert.throws(()=>selectedWaveBundleIndices(3,sparseSelection),/Выберите/);
const bundle=new File([zipSync({
 "WaveNotes-01.wnote":new Uint8Array(await make({}).arrayBuffer()),
 "WaveNotes-02.wnote":new Uint8Array(await make({note:{...base.note,title:"Second"}}).arrayBuffer())
})],"notes.zip");
const info=await inspectWaveNotesBundle(bundle);
assert.equal(info.count,2);
assert.deepEqual(info.entries.map(x=>x.title),["Заметка","Second"]);
assert.ok(info.entries.every(x=>x.kind==="note"&&x.audioCount===0&&x.imageCount===0));
assert.ok(info.entries.every(x=>!("body" in x)&&!("preview" in x)));
assert.ok(importer.includes("),remaining,control?.checkpoint);"));
assert.ok(importer.includes("actual>expandedLimit||Object.keys(files).length!==seen.size"));
assert.ok(importer.includes("selectedWaveBundleIndices(all.length,requested)"));

import {copyTitleWithSuffix} from "../src/lib/note-copy";
assert.equal(copyTitleWithSuffix("Название"," — получено"),"Название — получено");
assert.equal(copyTitleWithSuffix("Название — получено"," — получено"),"Название — получено");
const longTitle="Я".repeat(250);
assert.equal(copyTitleWithSuffix(longTitle," — получено"),longTitle);
const sharedAgain=await makeWaveNote({...base.note,title:copyTitleWithSuffix(longTitle," — получено")} as Note);
assert.equal((await inspectWaveFile(new File([sharedAgain],"again.wnote"))).title,longTitle);
assert.ok(importer.includes("parseManifest(files);"));
assert.ok(importer.includes("const normalized=parseStoredNotes(JSON.stringify([n]))[0]"));

const existingNote={...base.note,id:"existing",originId:"original"} as Note;
const manifestRows=[...info.entries,{title:"Фото PDF",originId:"pdf-origin",kind:"pdf" as const,audioCount:0,imageCount:1}];
assert.deepEqual(filterWaveBundleEntries(manifestRows,[existingNote],"second","existing").map(r=>r.index),[1]);
assert.deepEqual(filterWaveBundleEntries(manifestRows,[existingNote],"","new").map(r=>r.index),[2]);
assert.deepEqual(filterWaveBundleEntries(manifestRows,[existingNote],"фото","pdf").map(r=>r.index),[2]);
assert.deepEqual(filterWaveBundleEntries(manifestRows,[{...existingNote,kind:"pdf"}],"","existing"),[]);
assert.deepEqual(filterWaveBundleEntries(manifestRows,[existingNote],"missing","all"),[]);
assert.deepEqual(filterWaveBundleEntries(manifestRows,[existingNote],"","note").map(r=>r.index),[0,1]);

let reachedCommit=false,cancelled=false;
const check=()=>{if(cancelled)throw Error("cancel-test");};
const stagedCounts:number[]=[];
await assert.rejects(receiveWaveNotesBundle(bundle,"all",[0,1],()=>{reachedCommit=true;},{
 checkpoint:check,onProgress:(done,total)=>{assert.equal(total,2);stagedCounts.push(done);cancelled=true;}
}),/cancel-test/);
assert.deepEqual(stagedCounts,[1]);
assert.equal(reachedCommit,false);
cancelled=false;
await assert.rejects(receiveWaveNote(make({}),"all",()=>{reachedCommit=true;},{
 checkpoint:check,onProgress:(done,total)=>{assert.equal(done,1);assert.equal(total,1);cancelled=true;}
}),/cancel-test/);
assert.equal(reachedCommit,false);
await assert.rejects(receiveWaveNote(make({}),"all",()=>{reachedCommit=true;},{checkpoint:check}),/cancel-test/);
assert.equal(reachedCommit,false);

import {makeWaveNotesBundle} from "../src/lib/note-transfer";
let cancelledShare=false;
const shareCounts:number[]=[];
const sourceA={...base.note,id:"source-a"} as Note,sourceB={...base.note,id:"source-b"} as Note;
await assert.rejects(makeWaveNotesBundle([sourceA,sourceB],{
 checkpoint:()=>{if(cancelledShare)throw Error("cancel-share");},
 onProgress:(done,total)=>{assert.equal(total,2);shareCounts.push(done);cancelledShare=true;}
}),/cancel-share/);
assert.deepEqual(shareCounts,[1]);
await assert.rejects(makeWaveNote(sourceA,{checkpoint:()=>{throw Error("cancel-share");}}),/cancel-share/);

const unicodePreview=await inspectWaveFile(make({note:{...base.note,body:"<p>"+"a".repeat(179)+"😀</p>"}}));
assert.equal(unicodePreview.preview,"a".repeat(179));
assert.equal(unicodePreview.visibleLength,181);
const unicodeComparison=await inspectWaveFile(make({note:{...base.note,body:"<p>"+"b".repeat(11999)+"😀</p>"}}));
assert.equal(unicodeComparison.comparisonText.length,11999);
assert.equal(unicodeComparison.visibleLength,12001);

const styledPreview=await inspectWaveFile(make({note:{...base.note,style:{background:"#FDE68A",paperMood:"sage",paperRule:"grid",color:"#18181B"}}}));
assert.equal(styledPreview.paperStyle.paperRule,"grid");
assert.equal(styledPreview.paperStyle.background,"#FDE68A");

let stopPreview=false;
const previewCounts:number[]=[];
await assert.rejects(inspectWaveNotesBundle(bundle,{
 checkpoint:()=>{if(stopPreview)throw Error("preview-cancelled");},
 onProgress:(done,total)=>{assert.equal(total,2);previewCounts.push(done);stopPreview=true;}
}),/preview-cancelled/);
assert.deepEqual(previewCounts,[1]);
await assert.rejects(inspectWaveFile(make({}),{checkpoint:()=>{throw Error("preview-cancelled");}}),/preview-cancelled/);
const fullPreviewCounts:number[]=[];
await inspectWaveNotesBundle(bundle,{checkpoint:()=>{},onProgress:(done,total)=>{assert.equal(total,2);fullPreviewCounts.push(done);}});
assert.deepEqual(fullPreviewCounts,[1,2]);

let readCheckpoint=0;
await assert.rejects(inspectWaveFile(make({}),{checkpoint:()=>{if(++readCheckpoint===3)throw Error("read-cancelled");}}),/read-cancelled/);
assert.equal(readCheckpoint,3);

import {waveBundleSelectionSummary} from "../src/lib/note-transfer";
const mediaRows=[...manifestRows,{title:"Voice",originId:"voice",kind:"note" as const,audioCount:2,imageCount:1}];
assert.deepEqual(filterWaveBundleEntries(mediaRows,[],"","media").map(row=>row.index),[2,3]);
assert.deepEqual(filterWaveBundleEntries(mediaRows,[],"","plain").map(row=>row.index),[0,1]);
assert.deepEqual(waveBundleSelectionSummary(mediaRows,new Set([0,2,3,99])),{notes:2,pdf:1,photos:2,audio:2});
assert.deepEqual(waveBundleSelectionSummary(mediaRows,new Set()),{notes:0,pdf:0,photos:0,audio:0});

assert.deepEqual(info.entries.map(entry=>entry.modifiedAt),[1,1]);
assert.deepEqual(filterWaveBundleEntries(mediaRows,[],"","photos").map(row=>row.index),[2,3]);
assert.deepEqual(filterWaveBundleEntries(mediaRows,[],"","audio").map(row=>row.index),[3]);
assert.deepEqual(filterWaveBundleEntries(mediaRows,[],"","multiple").map(row=>row.index),[0,1]);
const twoLocal=[existingNote,{...existingNote,id:"another-local"}];
const lineageRows=filterWaveBundleEntries(mediaRows,twoLocal,"second","multiple");
assert.deepEqual(lineageRows.map(row=>[row.index,row.localVersions,row.archiveVersions]),[[1,2,2]]);
const otherKind={...mediaRows[0],kind:"pdf" as const};
assert.deepEqual(filterWaveBundleEntries([mediaRows[0],otherKind],[],"","multiple"),[]);
assert.deepEqual(filterWaveBundleEntries([mediaRows[0]],twoLocal,"","multiple").map(row=>row.index),[0]);

import {waveTransferDate} from "../src/lib/note-transfer";
assert.equal(waveTransferDate(1),1);
assert.equal(waveTransferDate(8640000000000000),8640000000000000);
for(const date of [null,0,-1,Infinity,NaN,8640000000000001,"123"])assert.equal(waveTransferDate(date),null);
const invalidDatePreview=await inspectWaveFile(make({note:{...base.note,updatedAt:8640000000000001}}));
assert.equal(invalidDatePreview.modifiedAt,null);
assert.ok(importer.includes("control?.onHandoff?.();await Share.share({title,url:output.uri});"));

const tailPreview=await inspectWaveFile(make({note:{...base.note,body:"<p>"+"a".repeat(12500)+"TAIL</p>"}}));
assert.equal(tailPreview.comparisonTail.length,512);
assert.ok(tailPreview.comparisonTail.endsWith("TAIL"));
assert.equal((await inspectWaveFile(make({}))).comparisonTail,"");

const concealedFull=await inspectWaveFile(make({note:{...base.note,body:"<p>"+"a".repeat(13000)+"<span data-wave-tape>PRIVATE-ANSWER</span>END</p>"}}));
assert.ok(concealedFull.comparisonFullText);
assert.equal(concealedFull.comparisonFullText!.length,concealedFull.visibleLength);
assert.ok(!concealedFull.comparisonFullText!.includes("PRIVATE-ANSWER"));
assert.ok(concealedFull.comparisonFullText!.endsWith("END"));
assert.equal((await inspectWaveFile(make({}))).comparisonFullText,undefined);

// Prototype-like attachment IDs are ordinary IDs, never object properties.
const specialAudioManifest=make({note:{...base.note,body:'<div data-audio="audiodb:__proto__"></div>'},audioIds:["__proto__"],audioTypes:JSON.parse('{"__proto__":"audio/webm"}')},{"audio/__proto__.blob":new Uint8Array([0x1a,0x45,0xdf,0xa3])});
assert.equal((await inspectWaveFile(specialAudioManifest)).audioCount,1);

// The progress callback can edit the next source note or change the selection.
// The archive must still contain the original selection and metadata.
{
 const first={...base.note,id:"snapshot-a",title:"Original A"} as Note;
 const second={...base.note,id:"snapshot-b",title:"Original B",style:{background:"#FDE68A"}} as Note;
 const selection=[first,second];
 const archived=await makeWaveNotesBundle(selection,{checkpoint:()=>{},onProgress:(done)=>{
  if(done===1){second.title="Changed B";second.style!.background="#FFFFFF";selection.pop();}
 }});
 const preview=await inspectWaveNotesBundle(archived);
 assert.deepEqual(preview.entries.map(entry=>entry.title),["Original A","Original B"]);
}

import {invertWaveBundleSelection} from "../src/lib/note-transfer";
{
 const selected=new Set([0,3]);
 const inverted=invertWaveBundleSelection(4,selected,[0,1,1,2,-1,4,NaN]);
 assert.deepEqual([...inverted].sort(),[1,2,3]);
 assert.deepEqual([...selected],[0,3]);
 assert.deepEqual([...invertWaveBundleSelection(4,inverted,[0,1,2])].sort(),[0,3]);
 assert.deepEqual([...invertWaveBundleSelection(0,selected,[0])],[0,3]);
}

 // Do not broaden the selection by clipping the search string.
 {
  const title="a".repeat(100),rows=[{title,originId:"long",kind:"note" as const,audioCount:0,imageCount:0}];
  assert.deepEqual(filterWaveBundleEntries(rows,[],title,"all").map(row=>row.index),[0]);
  assert.deepEqual(filterWaveBundleEntries(rows,[],title+"missing","all"),[]);
  const unicode=String.fromCodePoint(0x10428).repeat(100);
  assert.deepEqual(filterWaveBundleEntries([{...rows[0],title:unicode}],[],unicode,"all").map(row=>row.index),[0]);
  assert.deepEqual(filterWaveBundleEntries([{...rows[0],title:unicode}],[],unicode+"x","all"),[]);
 }

 // Rollback owns only committed create-only writes, never a duplicate ID
 // or an unacknowledged write. The original attachment survives failure.
 import {stageWaveAttachment} from "../src/lib/note-transfer";
 {
  const stored=new Map([["existing","original"]]),owned:string[]=[];
  const add=async(id:string,value:string)=>{if(stored.has(id))throw Error("ConstraintError");stored.set(id,value);};
  await stageWaveAttachment(owned,"fresh",()=>add("fresh","new"));
  await assert.rejects(stageWaveAttachment(owned,"existing",()=>add("existing","bad")),/ConstraintError/);
  await assert.rejects(stageWaveAttachment(owned,"timeout",async()=>{throw Error("timeout");}),/timeout/);
  assert.deepEqual(owned,["fresh"]);
  await assert.rejects(stageWaveAttachment(owned,"fresh",async()=>{throw Error("must not write");}),/ID/);
  owned.forEach(id=>stored.delete(id));
  assert.deepEqual([...stored],[["existing","original"]]);
 }
 {
  const requested=[1];let cancelled=false,progress=0;
  const pending=receiveWaveNotesBundle(bundle,"all",requested,()=>{cancelled=true;},{
   checkpoint:()=>{if(cancelled)throw Error("cancel-final");},
   onProgress:(done,total)=>{assert.equal(total,1);progress=done;}
  });
  requested.push(0);
  await assert.rejects(pending,/cancel-final/);
  assert.equal(progress,1);
  cancelled=false;
  await assert.rejects(receiveWaveNote(make({}),"all",()=>{cancelled=true;},{
   checkpoint:()=>{if(cancelled)throw Error("cancel-final");}
  }),/cancel-final/);
 }

// Combining-mark-only text normalizes to an empty string. This is not an
// explicit empty search and cannot broaden a bulk archive selection.
for(const query of ["\u0301","\u0301\u0300"," \u0301 "])assert.deepEqual(filterWaveBundleEntries(mediaRows,[],query,"all"),[]);
assert.equal(filterWaveBundleEntries(mediaRows,[],"  ","all").length,mediaRows.length);
