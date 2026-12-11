import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {safeImageDescription,MAX_WAVE_IMAGE_DESCRIPTION} from "../src/lib/wave-image-description";
const files=readFileSync("src/lib/image-files.ts","utf8");
const node=readFileSync("src/components/editor/WaveImage.tsx","utf8");
const editor=readFileSync("src/routes/editor.$id.tsx","utf8");
const transfer=readFileSync("src/lib/note-transfer.ts","utf8");
const home=readFileSync("src/routes/index.tsx","utf8");
const store=readFileSync("src/lib/notes-store.ts","utf8");
const backup=readFileSync("src/lib/backup.ts","utf8");
for(const term of ["saveImageFile","loadImageFile","deleteImageFile","imageIdsInHtml","saveNewImageFile","createIndexedDbOpener","12*1024*1024","store.add(blob,id)"])assert.ok(files.includes(term),term);
for(const term of ["addNodeView","ReactNodeViewRenderer(ImageView)","insertWaveImage","data-image-id","Ширина фотографии","URL.revokeObjectURL"])assert.ok(node.includes(term),term);
for(const term of ["WaveImage,","addImage","Добавить фотографию из галереи","createdImageIdsRef","await saveImageFile(valid)","imageIdsInHtml(body)"])assert.ok(editor.includes(term),term);
for(const term of ["audioIds=audioIdsInHtml(note.body)","imageIds=imageIdsInHtml(note.body)","audioTypes,imageIds,hasPdf","stageReceivedNote(","stageWaveAttachment(created.images,fresh,()=>saveNewImageFile(fresh","created.images.map(id=>deleteImageFile(id))","loadImageFile(id)"])assert.ok(transfer.includes(term),term);
const staging=transfer.slice(transfer.indexOf("export async function stageWaveAttachment"),transfer.indexOf("async function stageReceivedNote"));
assert.ok(staging.indexOf("await write();")>=0&&staging.indexOf("ids.push(id);")>staging.indexOf("await write();"),"Import tracks only committed writes for cleanup");
assert.ok(transfer.includes("await cleanupStagedNotes(created);"),"Any failed import cleans newly staged binaries");
for(const term of ["addedImageIds","stageWaveAttachment(addedImageIds,fresh,()=>image.saveNewImageFile(fresh,file))","rewriteNoteAttachmentIds(original.body,audioMap,imageMap)","id=>image.deleteImageFile(id)"])assert.ok(home.includes(term),term);
assert.ok(!home.includes("addedImageIds.push(fresh)"),"Copy uses the same committed-write ownership rule as import");
for(const term of ["latestImages=new Set(state.notes.flatMap(note=>imageIdsInHtml(note.body)))","staleImages.filter(id=>!latestImages.has(id)).map(id=>deleteImageFile(id))"])assert.ok(store.includes(term),term);
for(const term of ["imageBlobFromBytes","rewrittenImages","imageIds = uniqueIds","newImageIds","saveNewImageFile(destinationId","for (const [sourceId,destinationId] of rewrittenImages)"])assert.ok(backup.includes(term),term);
assert.ok(files.includes("export function imageBlobFromBytes"));
console.log("Offline photo storage, editor insert, safe copy/exchange and attachment cleanup wiring verified");

assert.equal(safeImageDescription("  Горы\nна закате  "),"Горы на закате");
assert.equal(safeImageDescription("Фото\u0000\t!"),"Фото !");
assert.equal(safeImageDescription("A".repeat(500)).length,MAX_WAVE_IMAGE_DESCRIPTION);
assert.equal(safeImageDescription(null),"");
assert.ok(node.includes('aria-label="Описание фотографии"'),"Description editor is visible");
assert.ok(node.includes('maxLength={MAX_WAVE_IMAGE_DESCRIPTION}'),"Description length bounded");
assert.ok(node.includes('commitPhoto({alt:next},expected)'),"Descriptions persist within the image node");
assert.ok(node.includes('safeImageDescription(el.getAttribute("data-alt"))'),"Description survives save and reopen");


import {commitLivePhotoAttributes} from "../src/lib/wave-photo-actions";
import {Schema} from "@tiptap/pm/model";
import {EditorState,NodeSelection} from "@tiptap/pm/state";
import {history,undo,redo} from "@tiptap/pm/history";
{
 const schema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"text*"},waveImage:{group:"block",atom:true,attrs:{imageId:{default:""},ink:{default:"[]"},width:{default:320},align:{default:"center"},alt:{default:"Фото в заметке"}}},text:{group:"inline"}}});
 const original=schema.nodes.waveImage.create({imageId:"A",width:320,ink:"original ink"});
 const outside=schema.nodes.paragraph.create(null,schema.text("keep"));
 const doc=schema.nodes.doc.create(null,[original,outside]);
 let state=EditorState.create({schema,doc,selection:NodeSelection.create(doc,0),plugins:[history()]});
 const fake={isEditable:true,isDestroyed:false,get state(){return state;},view:{dispatch(tr:any){state=state.apply(tr);}}} as any;
 assert.equal(commitLivePhotoAttributes(fake,()=>0,original,{width:480}),true);
 assert.equal(state.doc.child(0).attrs.width,480);
 assert.equal(state.doc.child(0).attrs.ink,"original ink");assert.ok(state.doc.child(1).eq(outside));
 assert.ok(state.selection instanceof NodeSelection);
 const edited=state.doc;
 assert.equal(commitLivePhotoAttributes(fake,()=>0,original,{width:640}),false,"Stale resize rejected");
 assert.equal(commitLivePhotoAttributes(fake,()=>0,original,{width:721}),false);
 assert.equal(commitLivePhotoAttributes(fake,()=>-1,original,{align:"right"}),false);
 assert.equal(commitLivePhotoAttributes(fake,()=>0,original,{align:"invalid"} as any),false);
 assert.equal(state.doc,edited);
 assert.equal(undo(state,tr=>{state=state.apply(tr);}),true);assert.ok(state.doc.eq(doc));
 assert.equal(redo(state,tr=>{state=state.apply(tr);}),true);assert.ok(state.doc.eq(edited));
 assert.equal(commitLivePhotoAttributes(fake,()=>0,original,{alt:"  mountains  "}),true);
 assert.equal(state.doc.child(0).attrs.alt,"mountains");assert.equal(state.doc.child(0).attrs.width,480);
 assert.equal(commitLivePhotoAttributes(fake,()=>0,original,{alt:"stale"}),false);
 const aligned=state.doc.child(0);
 assert.equal(commitLivePhotoAttributes(fake,()=>0,aligned,{align:"right"}),true);
 assert.equal(commitLivePhotoAttributes(fake,()=>0,aligned,{width:600}),false,"Alignment changed mid-drag");
 const replaced=schema.nodes.doc.create(null,[schema.nodes.waveImage.create({imageId:"B",width:480,align:"right"}),outside]);
 state=EditorState.create({schema,doc:replaced});
 assert.equal(commitLivePhotoAttributes(fake,()=>0,aligned,{alt:"wrong photo"}),false);
 assert.equal(state.doc,replaced);
}

assert.equal(safeImageDescription("a".repeat(158)+"😀"),"a".repeat(158)+"😀");
assert.equal(safeImageDescription("a".repeat(159)+"😀"),"a".repeat(159));
assert.equal(safeImageDescription("a\uD800b"),"a\uFFFDb");
assert.ok(node.includes("descriptionStart.current=null;\n              event.currentTarget.value=currentDescription;"));

{
 const schema=new Schema({nodes:{doc:{content:"block+"},waveFold:{group:"block",content:"block+",attrs:{collapsed:{default:false}}},waveImage:{group:"block",atom:true,attrs:{imageId:{default:"A"},width:{default:320},align:{default:"center"},ink:{default:"[]"}}},text:{}}});
 const image=schema.nodes.waveImage.create();
 for(const collapsed of [true,false]){
  const doc=schema.nodes.doc.create(null,[schema.nodes.waveFold.create({collapsed},[image])]);
  let state=EditorState.create({schema,doc});let writes=0;
  const fake={isEditable:true,isDestroyed:false,get state(){return state;},view:{dispatch(tr:any){writes++;state=state.apply(tr);}}} as any;
  assert.equal(commitLivePhotoAttributes(fake,()=>1,image,{width:480}),!collapsed);
  assert.equal(writes,collapsed?0:1);
 }
}

// Image descriptions are visible plain text; bidi overrides must not spoof
// their displayed order. Ordinary RTL letters and emoji joiners are preserved.
assert.equal(safeImageDescription("Фото\u202eabc\u202c"),"Фотоabc");
assert.equal(safeImageDescription("שלום مرحبا"),"שלום مرحبا");
assert.equal(safeImageDescription("👩‍💻"),"👩‍💻");

{
 const schema=new Schema({nodes:{doc:{content:"block+"},waveImage:{group:"block",atom:true,attrs:{imageId:{default:"A"},width:{default:320},align:{default:"center"}}},text:{}}});
 const photo=schema.nodes.waveImage.create(),doc=schema.nodes.doc.create(null,[photo]);
 const st=EditorState.create({schema,doc});
 const fake={isEditable:true,isDestroyed:false,state:st,view:{dispatch(){throw Error("invalid patch dispatched");}}} as any;
 for(const patch of [null,undefined,[],Object.assign(Object.create({width:480}),{unexpected:true})])assert.equal(commitLivePhotoAttributes(fake,()=>0,photo,patch as any),false);
}

// A late photo gesture must not interrupt a composing text input.
{
 const schema=new Schema({nodes:{doc:{content:"waveImage+"},waveImage:{atom:true,attrs:{imageId:{default:"photo"},width:{default:320},align:{default:"left"},alt:{default:""}}},text:{}}});
 const photo=schema.nodes.waveImage.create(),doc=schema.nodes.doc.create(null,[photo]);
 const state=EditorState.create({schema,doc,selection:NodeSelection.create(doc,0)});
 const fake={isEditable:true,isDestroyed:false,state,view:{composing:true,dispatch(){throw Error("No edits during composition");}}} as any;
 assert.equal(commitLivePhotoAttributes(fake,()=>0,photo,{width:480}),false);
 assert.equal(commitLivePhotoAttributes(fake,()=>0,photo,{align:"right"}),false);
 assert.equal(commitLivePhotoAttributes(fake,()=>0,photo,{alt:"caption"}),false);
}
