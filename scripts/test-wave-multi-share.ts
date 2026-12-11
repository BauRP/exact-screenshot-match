import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {unzipSync,strFromU8} from "fflate";
import {makeWaveNotesBundle} from "../src/lib/note-transfer";
import type {Note} from "../src/lib/notes-store";
import {noteCopySourceMatches} from "../src/lib/note-copy";
const now=Date.now();
const note=(id:string,title:string):Note=>({id,title,body:"<p>"+title+"</p>",
 createdAt:now,updatedAt:now,pinned:false,folderId:"all",kind:"note"});
const first=note("a","Первая"),second=note("b","Вторая");
const archive=await makeWaveNotesBundle([first,second]);
assert.equal(archive.type,"application/zip");
const outer=unzipSync(new Uint8Array(await archive.arrayBuffer()));
assert.deepEqual(Object.keys(outer).sort(),["WaveNotes-01.wnote","WaveNotes-02.wnote"]);
const one=JSON.parse(strFromU8(unzipSync(outer["WaveNotes-01.wnote"])["manifest.json"]));
const two=JSON.parse(strFromU8(unzipSync(outer["WaveNotes-02.wnote"])["manifest.json"]));
assert.equal(one.note.title,"Первая");
assert.equal(two.note.title,"Вторая");
assert.equal(one.originId,"a");assert.equal(two.originId,"b");
assert.equal(one.format,"wave-notes-single");assert.equal(two.format,"wave-notes-single");
await assert.rejects(makeWaveNotesBundle([first]),/2 до 10/);
await assert.rejects(makeWaveNotesBundle(Array.from({length:11},(_,i)=>note("n"+i,"X"))),/2 до 10/);
const ui=readFileSync("src/routes/index.tsx","utf8");
assert.ok(ui.includes("const sources=[...selectedNotes]"));
assert.ok(ui.includes("shareWaveNotes(sources,control)"));
assert.ok(ui.includes("shareWaveNote(sources[0],control)"));
assert.ok(ui.includes("checkpoint:()=>operation.checkpoint()"));
assert.ok(ui.includes("onHandoff:()=>{operation.publish(()=>{})"));
const progressEvents:number[]=[];
const progressArchive=await makeWaveNotesBundle([first,second],{checkpoint:()=>{},onProgress:(done,total)=>{assert.equal(total,2);progressEvents.push(done);}});
assert.deepEqual(progressEvents,[1,2]);
assert.deepEqual(Object.keys(unzipSync(new Uint8Array(await progressArchive.arrayBuffer()))).sort(),Object.keys(outer).sort());
assert.ok(ui.includes("Поделиться выбранными (.zip)"));
console.log("ZIP bundles preserve independently importable editable .wnote files");

await assert.rejects(makeWaveNotesBundle([first,first]),/повторно/);
assert.ok(ui.includes("copyLock.current=true;setCopyBusy(true)"));
assert.ok(ui.includes("noteCopySourceMatches(original,live)"));
assert.ok(noteCopySourceMatches(first,{...first}));
assert.equal(noteCopySourceMatches(first,{...first,updatedAt:first.updatedAt+1}),false);
assert.equal(noteCopySourceMatches(first,{...first,body:"<p>changed</p>"}),false);
assert.equal(noteCopySourceMatches(first,{...first,style:{background:"#112233"}}),false);
assert.equal(noteCopySourceMatches(first,{...first,pinned:true}),false);
assert.equal(noteCopySourceMatches(first,undefined),false);
assert.ok(ui.includes('!folderExists(original.folderId??"all")'));
assert.ok(ui.includes("copyLock.current=false;setCopyBusy(false)"));

import {independentCopyFields} from "../src/lib/note-copy";
const received:Note={...first,originId:"remote",manualOrder:15,style:{background:"#112233",paperRule:"grid"}};
const independent:Note={...received,...independentCopyFields(received),id:"local-copy"};
assert.equal(independent.originId,undefined);
assert.equal(independent.manualOrder,undefined);
assert.notEqual(independent.style,received.style);
assert.deepEqual(independent.style,received.style);
assert.equal(received.originId,"remote");
const copiedArchive=await makeWaveNotesBundle([independent,second]);
const copiedManifest=JSON.parse(strFromU8(unzipSync(unzipSync(new Uint8Array(await copiedArchive.arrayBuffer()))["WaveNotes-01.wnote"])["manifest.json"]));
assert.equal(copiedManifest.originId,"local-copy");
assert.ok(ui.includes("...independentCopyFields(original)"));
assert.ok(ui.includes("selectedNotes.length!==selected.size"));

import {remainingWaveBundleBytes} from "../src/lib/note-transfer";
const bundleLimit=80*1024*1024;
assert.equal(remainingWaveBundleBytes(bundleLimit,bundleLimit),0);
assert.equal(remainingWaveBundleBytes(remainingWaveBundleBytes(bundleLimit,30*1024*1024),50*1024*1024),0);
assert.throws(()=>remainingWaveBundleBytes(1,2),/80 МБ/);
assert.throws(()=>remainingWaveBundleBytes(bundleLimit,NaN),/80 МБ/);
const transferSource=readFileSync("src/lib/note-transfer.ts","utf8");
assert.ok(transferSource.includes("buildWaveNote(notes[i],control,remaining)"));
assert.ok(transferSource.includes("remainingWaveBundleBytes(remaining,expandedBytes)"));
assert.ok(transferSource.includes("if(blob.size>budget-totalBytes)"));

import {withWaveShareCache} from "../src/lib/note-transfer";
const originalShareFailure=new Error("partial cache write");
let cacheCleanup=0,cacheHandoff=0;
await assert.rejects(withWaveShareCache(async()=>{throw originalShareFailure;},async()=>{cacheHandoff++;},async()=>{cacheCleanup++;}),error=>error===originalShareFailure);
assert.equal(cacheCleanup,1);assert.equal(cacheHandoff,0);
await assert.rejects(withWaveShareCache(async()=>({uri:"cache://temporary"}),async()=>{cacheHandoff++;throw originalShareFailure;},async()=>{cacheCleanup++;throw Error("cleanup failed");}),error=>error===originalShareFailure);
assert.equal(cacheCleanup,2);assert.equal(cacheHandoff,1);
await withWaveShareCache(async()=>({uri:"cache://temporary"}),async output=>{assert.equal(output.uri,"cache://temporary");cacheHandoff++;},async()=>{cacheCleanup++;});
assert.equal(cacheCleanup,2,"Successful handoff keeps the temporary file available to its recipient");
assert.equal(cacheHandoff,2);

import {withWaveDownloadUrl} from "../src/lib/note-transfer";
{
 const previous=Object.getOwnPropertyDescriptor(globalThis,"document");
 const originalCreate=URL.createObjectURL,originalRevoke=URL.revokeObjectURL;
 let removed=0,revoked=0;
 const failure=new Error("download unavailable");
 URL.createObjectURL=()=>"blob:wave-test";
 URL.revokeObjectURL=(url:string)=>{assert.equal(url,"blob:wave-test");revoked++;};
 Object.defineProperty(globalThis,"document",{configurable:true,value:{
  createElement:()=>({click(){throw failure;},remove(){removed++;}}),
  body:{append(){}}
 }});
 try{
  await assert.rejects(withWaveDownloadUrl(new Blob(["data"]),"WaveNotes.wnote"),error=>error===failure);
  assert.equal(removed,1);assert.equal(revoked,1);
 }finally{
  URL.createObjectURL=originalCreate;URL.revokeObjectURL=originalRevoke;
  if(previous)Object.defineProperty(globalThis,"document",previous);else Reflect.deleteProperty(globalThis,"document");
 }
}
assert.ok(transferSource.includes("reader.onabort=()=>reject("));

import {prepareWaveAudioShare,storedWaveAudioId} from "../src/lib/note-transfer";
assert.equal(storedWaveAudioId("audiodb:record-1"),"record-1");
for(const value of ["audiodb:","audiodb:../other","audiodb:a/b","https://example.org/audio.mp4","data:audio/mp4;base64,AAAA","audiodb:"+"a".repeat(129)])assert.equal(storedWaveAudioId(value),null);
{
 const bytes=new Uint8Array([0,0,0,12,102,116,121,112,0,0,0,0]);
 const original=new Blob([bytes],{type:"application/octet-stream"});
 const prepared=await prepareWaveAudioShare(original);
 assert.equal(prepared.extension,"m4a");assert.equal(prepared.blob.type,"audio/mp4");
 assert.deepEqual(new Uint8Array(await prepared.blob.arrayBuffer()),bytes);
 assert.equal(original.type,"application/octet-stream");
 const ogg=await prepareWaveAudioShare(new Blob(["OggS"]));
 assert.equal(ogg.extension,"ogg");assert.equal(ogg.blob.type,"audio/ogg");
 const aac=await prepareWaveAudioShare(new Blob(["sample"],{type:"audio/aac"}));
 assert.equal(aac.extension,"aac");
 await assert.rejects(prepareWaveAudioShare(new Blob()),/пуста/);
 await assert.rejects(prepareWaveAudioShare(new Blob(["unknown"],{type:"text/html"})),/Неизвестный формат/);
}

const singleAudioShare=transferSource.slice(transferSource.indexOf("export async function shareStoredWaveAudio"),transferSource.indexOf("async function shareWaveBlob"));
assert.ok(singleAudioShare.includes("control?.onProgress?.(1,1)"));
assert.ok(singleAudioShare.indexOf("control?.checkpoint()",singleAudioShare.indexOf("control?.onProgress"))<singleAudioShare.indexOf("return shareWaveBlob"));

 // All three independent copy attachment types use committed ownership.
 for(const token of ["stageWaveAttachment(addedAudioIds,fresh,()=>audio.saveNewAudioFile(fresh,file))",
 "stageWaveAttachment(addedImageIds,fresh,()=>image.saveNewImageFile(fresh,file))",
 "stageWaveAttachment(addedPdfIds,copyId,()=>pdf.saveNewPdfFile(copyId,bytes))"]){
  assert.ok(ui.includes(token),token);
 }

// Preserve 3GPP recordings' media type and extension on separate sharing.
{
 const bytes=new Uint8Array([0,0,0,20,102,116,121,112,51,103,112,54]);
 const original=new Blob([bytes],{type:"application/octet-stream"});
 const prepared=await prepareWaveAudioShare(original);
 assert.equal(prepared.extension,"3gp");assert.equal(prepared.blob.type,"audio/3gpp");
 assert.deepEqual(new Uint8Array(await prepared.blob.arrayBuffer()),bytes);
 assert.equal(original.type,"application/octet-stream");
}
