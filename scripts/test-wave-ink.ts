import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {copyWaveInk,pasteWaveInk} from "../src/lib/wave-ink-transfer";
import {serializeInk,parseInk,duplicateLastInkStroke} from "../src/lib/wave-ink";
const ink=readFileSync("src/lib/wave-ink.ts","utf8");
const canvas=readFileSync("src/components/editor/WaveInkCanvas.tsx","utf8");
const drawing=readFileSync("src/components/editor/WaveDrawing.tsx","utf8");
const image=readFileSync("src/components/editor/WaveImage.tsx","utf8");
const editor=readFileSync("src/routes/editor.$id.tsx","utf8");
const mover=readFileSync("src/lib/wave-block-motion.ts","utf8");
for(const x of ["serializeInk","parseInk","inkStrokeAt","120000","strokes.length>120"])assert.ok(ink.includes(x),x);
for(const x of ["onPointerDown={start}","onPointerMove={move}","onPointerUp={stop}","onPointerCancel={cancel}","onLostPointerCapture={cancel}","Ручка","Маркер","Ластик","emit(current.current)","onChange(encoded,previousEmission??value)","Отменить штрих","Вернуть штрих"])assert.ok(canvas.includes(x),x);
assert.ok(canvas.includes("replace(before.strokes)"),"Interrupted gesture must restore the previous saved drawing");
assert.ok(canvas.includes("past.current=before.past;future.current=before.future"),"Cancel must preserve Undo/Redo");
for(const x of ["data-wave-drawing","insertWaveDrawing","WaveInkCanvas",'commitLiveWaveInk(editor,getPos,"waveDrawing",expected,encoded)',"moveWaveBlock"])assert.ok(drawing.includes(x),x);
for(const x of ["Рисовать поверх","data-ink",'commitLiveWaveInk(editor,getPos,"waveImage",expected,ink,id)',"moveWaveBlock"])assert.ok(image.includes(x),x);
for(const x of ["WaveDrawing,","Добавить рисунок","insertWaveDrawing().run()"])assert.ok(editor.includes(x),x);
assert.ok(mover.includes('type Node as PMNode')&&mover.includes('type ResolvedPos'),"Block movement must inspect ProseMirror node boundaries");
assert.ok(mover.includes("state.tr.replaceWith(from,to,replacement)"));
console.log("Vector drawing, annotations and complete block moves connected");

const canvasSource=readFileSync("src/components/editor/WaveInkCanvas.tsx","utf8");
assert.ok(canvasSource.includes('tool==="line"?[point,point]'));
assert.ok(canvasSource.includes('tool==="rectangle"?[point,point,point,point,point]'));
assert.ok(canvasSource.includes('tool==="ellipse"?ellipseInkPoints(point,point)'));
assert.ok(canvasSource.includes('mode.current==="ellipse"'));
assert.ok(canvasSource.includes('"Овал"'));
assert.ok(canvasSource.includes('mode.current==="line"'));
assert.ok(canvasSource.includes('"Прямая"'));

assert.ok(canvasSource.includes('tool==="rectangle"?[point,point,point,point,point]'));
assert.ok(canvasSource.includes('mode.current==="rectangle"'));
assert.ok(canvasSource.includes('"Прямоугольник"'));

const ink1=serializeInk([{tool:"pen",color:"#161b22",width:3,points:[[0,0],[150,160]]}]);
const ink2=serializeInk([{tool:"marker",color:"#2563eb",width:8,points:[[200,240]]}]);
assert.equal(copyWaveInk(ink1),1);
const combined=pasteWaveInk(ink2);
assert.ok(combined);
assert.equal(parseInk(combined).length,2);
assert.equal(parseInk(ink2).length,1,"Original annotations are never overwritten");
assert.ok(readFileSync("src/components/editor/WaveImage.tsx","utf8").includes("pasteWaveInk(node.attrs.ink)"));
assert.ok(readFileSync("src/components/editor/WaveDrawing.tsx","utf8").includes("pasteWaveInk(strokes)"));

const originalStrokes=parseInk(ink1);
const repeated=duplicateLastInkStroke(originalStrokes);
assert.ok(repeated);
assert.equal(repeated!.length,2);
assert.deepEqual(repeated![0].points,[[0,0],[150,160]]);
assert.deepEqual(repeated![1].points,[[12,12],[162,172]]);
assert.notEqual(repeated![1].points,repeated![0].points,"Duplicate must not share editable point arrays");
assert.equal(parseInk(serializeInk(repeated!)).length,2);
assert.equal(originalStrokes.length,1,"Duplicating strokes must never mutate the original");
assert.equal(duplicateLastInkStroke([]),null);
assert.equal(duplicateLastInkStroke(Array(120).fill(originalStrokes[0])),null);
const atCorner=duplicateLastInkStroke([{...originalStrokes[0],points:[[995,995],[1000,1000]]}]);
assert.deepEqual(atCorner?.[1].points,[[983,983],[988,988]]);
assert.ok(canvas.includes('onClick={repeatLastStroke}'),"New button is shared by drawings and photo overlays");


import {isValidInkEncoding} from "../src/lib/wave-ink";
assert.equal(isValidInkEncoding("[]"),true);
assert.equal(isValidInkEncoding(" [ ] "),true);
for(const damaged of ["", "broken", "null", "{}", '[{"tool":"invalid"}]', " ".repeat(120001)+"[]",null,undefined])assert.equal(isValidInkEncoding(damaged),false);
const safeStroke={tool:"pen" as const,color:"#161b22",width:4,points:[[10,20],[30,40]] as [number,number][]};
const safeEncoding=serializeInk([safeStroke]);
assert.equal(isValidInkEncoding(safeEncoding),true);
assert.equal(isValidInkEncoding(safeEncoding.slice(0,-1)+',{"tool":"invalid"}]'),false);
assert.ok(canvas.includes("if(!sourceValid){setSaveError(true);return false;}"),"Every canvas write must reject damaged source data");
assert.ok(canvas.includes("if(!editable||!active||!sourceValid||gesture.current!==null"));
assert.ok(canvas.includes("editable&&active&&sourceValid&&"));


import {storedInkEncoding} from "../src/lib/wave-ink";
import {commitLiveWaveInk} from "../src/lib/wave-ink-actions";
import {Schema} from "@tiptap/pm/model";
import {EditorState,NodeSelection} from "@tiptap/pm/state";
import {history,undo,redo} from "@tiptap/pm/history";
for(const value of ["", "bad json", " [ ] ",safeEncoding," ".repeat(120001)])assert.equal(storedInkEncoding(value),value);
assert.equal(storedInkEncoding(null),"[]");assert.equal(storedInkEncoding(undefined),"[]");
assert.ok(drawing.includes('storedInkEncoding(element.getAttribute("data-wave-ink"))'));
assert.ok(image.includes('storedInkEncoding(el.getAttribute("data-ink"))'));
{
 const schema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"text*"},waveDrawing:{group:"block",atom:true,attrs:{strokes:{default:"[]"}}},waveImage:{group:"block",atom:true,attrs:{imageId:{default:""},ink:{default:"[]"},width:{default:320}}},text:{group:"inline"}}});
 const photo=schema.nodes.waveImage.create({imageId:"photo-A",ink:ink1,width:480});
 const d=schema.nodes.waveDrawing.create({strokes:ink2});
 const doc=schema.nodes.doc.create(null,[photo,d]);
 let state=EditorState.create({schema,doc,selection:NodeSelection.create(doc,0),plugins:[history()]});
 const fake={isEditable:true,isDestroyed:false,get state(){return state;},view:{dispatch(tr:any){state=state.apply(tr);}}} as any;
 assert.equal(commitLiveWaveInk(fake,()=>0,"waveImage",ink1,combined!,"photo-A"),true);
 assert.equal(state.doc.child(0).attrs.ink,combined);assert.equal(state.doc.child(0).attrs.width,480);
 assert.equal(state.doc.child(0).attrs.imageId,"photo-A");assert.ok(state.doc.child(1).eq(d));
 assert.ok(state.selection instanceof NodeSelection);
 const changed=state.doc;
 assert.equal(commitLiveWaveInk(fake,()=>0,"waveImage",ink1,ink2,"photo-A"),false,"Stale source cannot overwrite newer lines");
 assert.equal(commitLiveWaveInk(fake,()=>0,"waveImage",combined!,ink2,"photo-B"),false);
 assert.equal(commitLiveWaveInk(fake,()=>0,"waveDrawing",combined!,ink2),false);
 assert.equal(commitLiveWaveInk(fake,()=>-1,"waveImage",combined!,ink2,"photo-A"),false);
 assert.equal(commitLiveWaveInk(fake,()=>{throw Error("detached");},"waveImage",combined!,ink2,"photo-A"),false);
 assert.equal(commitLiveWaveInk(fake,()=>0,"waveImage",combined!,"bad","photo-A"),false);
 assert.equal(state.doc,changed);
 assert.equal(undo(state,tr=>{state=state.apply(tr);}),true);assert.ok(state.doc.eq(doc));
 assert.equal(redo(state,tr=>{state=state.apply(tr);}),true);assert.ok(state.doc.eq(changed));
 assert.equal(commitLiveWaveInk(fake,()=>photo.nodeSize,"waveDrawing",ink2,ink1),true);
 assert.equal(state.doc.child(1).attrs.strokes,ink1);
 const damaged=schema.nodes.doc.create(null,[schema.nodes.waveDrawing.create({strokes:"bad"})]);
 state=EditorState.create({schema,doc:damaged});
 assert.equal(commitLiveWaveInk(fake,()=>0,"waveDrawing","bad",ink1),false);
 assert.ok(state.doc.eq(damaged));
}

assert.ok(canvas.includes("synchronizedValue.current=value;"));
assert.ok(canvas.includes("lastEmitted.current=null;\n   // A genuine parent edit"));
assert.ok(canvas.includes("value!==synchronizedValue.current&&value!==lastEmitted.current"));

{
 const schema=new Schema({nodes:{doc:{content:"block+"},waveFold:{group:"block",content:"block+",attrs:{collapsed:{default:false}}},waveDrawing:{group:"block",atom:true,attrs:{strokes:{default:"[]"}}},waveImage:{group:"block",atom:true,attrs:{imageId:{default:"A"},ink:{default:"[]"}}},text:{}}});
 for(const collapsed of [true,false]){
  const doc=schema.nodes.doc.create(null,[schema.nodes.waveFold.create({collapsed},[schema.nodes.waveDrawing.create(),schema.nodes.waveImage.create()])]);
  let state=EditorState.create({schema,doc});let writes=0;
  const fake={isEditable:true,isDestroyed:false,get state(){return state;},view:{dispatch(tr:any){writes++;state=state.apply(tr);}}} as any;
  assert.equal(commitLiveWaveInk(fake,()=>1,"waveDrawing","[]",ink1),!collapsed);
  assert.equal(commitLiveWaveInk(fake,()=>2,"waveImage","[]",ink1,"A"),!collapsed);
  assert.equal(writes,collapsed?0:2);
 }
}

// Only JSON whitespace is valid around an empty drawing. Corrupted ink
// with non-JSON whitespace must not be silently replaced by pasted strokes.
for(const damaged of ["\u00a0[]","[\uFEFF]","[]\u2028"]){
 assert.equal(isValidInkEncoding(damaged),false);
 assert.equal(pasteWaveInk(damaged),null);
}
assert.equal(isValidInkEncoding(" \t[\r\n] "),true);

import {commitLivePhotoAttributes} from "../src/lib/wave-photo-actions";
{
 const schema=new Schema({nodes:{doc:{content:"block+"},waveDrawing:{group:"block",atom:true,attrs:{strokes:{default:"[]"}}},waveImage:{group:"block",atom:true,attrs:{imageId:{default:"A"},ink:{default:"[]"},width:{default:320},align:{default:"center"},alt:{default:"Фото"}}},text:{}}});
 const photo=schema.nodes.waveImage.create({ink:ink1}),drawingNode=schema.nodes.waveDrawing.create({strokes:ink1});
 const original=schema.nodes.doc.create(null,[photo,drawingNode]);
 let state=EditorState.create({schema,doc:original,selection:NodeSelection.create(original,0),plugins:[history()]});
 const fake={isEditable:true,isDestroyed:false,get state(){return state;},view:{dispatch(tr:any){state=state.apply(tr);}}} as any;
 assert.equal(commitLivePhotoAttributes(fake,()=>0,photo,{width:323}),true);
 assert.equal(commitLiveWaveInk(fake,()=>0,"waveImage",ink1,ink2,"A"),true);
 assert.equal(commitLiveWaveInk(fake,()=>0,"waveImage",ink2,combined!,"A"),true);
 assert.equal(state.doc.child(0).attrs.width,323);
 const apply=(tr:any)=>{state=state.apply(tr);};
 assert.equal(undo(state,apply),true);assert.equal(state.doc.child(0).attrs.ink,ink2);assert.equal(state.doc.child(0).attrs.width,323);
 assert.equal(undo(state,apply),true);assert.equal(state.doc.child(0).attrs.ink,ink1);assert.equal(state.doc.child(0).attrs.width,323);
 assert.equal(undo(state,apply),true);assert.ok(state.doc.eq(original));
 assert.equal(redo(state,apply),true);assert.equal(state.doc.child(0).attrs.width,323);
 assert.equal(redo(state,apply),true);assert.equal(state.doc.child(0).attrs.ink,ink2);
 assert.equal(redo(state,apply),true);assert.equal(state.doc.child(0).attrs.ink,combined);
 assert.ok(state.doc.child(1).eq(drawingNode));
 const beforeDrawing=state.doc;
 assert.equal(commitLiveWaveInk(fake,()=>photo.nodeSize,"waveDrawing",ink1,ink2),true);
 assert.equal(commitLiveWaveInk(fake,()=>photo.nodeSize,"waveDrawing",ink2,combined!),true);
 assert.equal(undo(state,apply),true);assert.equal(state.doc.child(1).attrs.strokes,ink2);
 assert.equal(undo(state,apply),true);assert.ok(state.doc.eq(beforeDrawing));
}

import {invertInkSelection} from "../src/lib/wave-ink";
assert.deepEqual(invertInkSelection(5,[1,3]),[0,2,4]);
assert.deepEqual(invertInkSelection(3,[]),[0,1,2]);
assert.deepEqual(invertInkSelection(3,[0,1,2]),[]);
assert.deepEqual(invertInkSelection(0,[]),[]);
for(const indices of [[1,1],[-1],[5],[NaN],Array(1)])assert.equal(invertInkSelection(5,indices),null);
assert.equal(invertInkSelection(121,[]),null);
assert.ok(canvas.includes("invertInkSelection(current.current.length,selectedGroup)"));
assert.ok(canvas.includes("selectedGroup.length===1&&selectedGroup[0]<current.current.length"));

import {toggleInkSelection} from "../src/lib/wave-ink";
{
 const initial=[0,3];
 assert.deepEqual(toggleInkSelection(5,initial,1),[0,1,3]);
 assert.deepEqual(toggleInkSelection(5,initial,0),[3]);
 assert.deepEqual(toggleInkSelection(5,[],4),[4]);
 assert.deepEqual(initial,[0,3]);
 for(const index of [-1,5,NaN,1.5])assert.equal(toggleInkSelection(5,initial,index),null);
 assert.equal(toggleInkSelection(5,[0,0],1),null);
 assert.equal(toggleInkSelection(0,[],0),null);
 assert.ok(canvas.includes('aria-label="Добавить или снять выбор отдельного слоя"'));
 assert.ok(canvas.includes("toggleInkSelection(current.current.length,selectedGroup,index)"));
}
