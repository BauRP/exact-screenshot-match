import {strict as assert} from "node:assert";
import {Schema} from "@tiptap/pm/model";
import {EditorState,TextSelection,NodeSelection} from "@tiptap/pm/state";
import {moveWaveBlocksToAdjacentPage,moveSelectedWaveBlock,duplicateSelectedWaveBlock,nestSelectedWaveBlock,selectedWaveBlockPos,selectedWaveSiblingRange,moveContainingWaveSection,duplicateContainingWaveSection} from "../src/lib/wave-block-motion";
import {readFileSync} from "node:fs";
const schema=new Schema({nodes:{
 doc:{content:"block+"},
 paragraph:{group:"block",content:"inline*"},
 table:{group:"block",content:"tableRow+"},
 tableRow:{content:"tableCell+"},
 tableCell:{content:"paragraph+"},
 wavePageBreak:{group:"block",atom:true},
 waveImage:{group:"block",atom:true,attrs:{imageId:{default:""}}},
 waveFold:{group:"block",content:"block+",attrs:{collapsed:{default:false}}},
 bulletList:{group:"block",content:"listItem+"},
 orderedList:{group:"block",content:"listItem+",attrs:{start:{default:1}}},
 listItem:{content:"paragraph block*"},
 blockquote:{group:"block",content:"block+"},
 waveCallout:{group:"block",content:"block+",attrs:{kind:{default:"tip"}}},
 text:{group:"inline"}
},marks:{strong:{}}});
const p=(value:string)=>schema.nodes.paragraph.create(null,schema.text(value,[schema.marks.strong.create()]));
const divider=()=>schema.nodes.wavePageBreak.create();
const picture=schema.nodes.waveImage.create({imageId:"local-photo-id"});
let state=EditorState.create({schema,doc:schema.nodes.doc.create(null,[
 p("one"),p("two"),divider(),p("three"),picture,p("four"),divider(),p("five")
])});
let edits=0;
const editor={isEditable:true,isDestroyed:false,get state(){return state;},
 view:{dispatch(tr:any){edits++;state=state.apply(tr)}}} as any;
const top=()=>Array.from({length:state.doc.childCount},(_,i)=>{
 const n=state.doc.child(i);
 return n.type.name==="paragraph"?n.textContent:n.type.name==="waveImage"?"photo":n.type.name==="wavePageBreak"?"|":n.type.name;
});
const pos=(name:string)=>{
 let found:number|undefined;
 state.doc.descendants((node,at)=>{if(node.type.name==="paragraph"&&node.textContent===name)found=at+1;});
 assert.notEqual(found,undefined);
 return found!;
};
const select=(name:string)=>{state=state.apply(state.tr.setSelection(TextSelection.create(state.doc,pos(name))));};
select("two");
assert.equal(moveWaveBlocksToAdjacentPage(editor,"next"),true);
assert.deepEqual(top(),["one","|","two","three","photo","four","|","five"]);
assert.equal(state.doc.child(2).firstChild?.marks[0].type.name,"strong");
select("two");
assert.equal(moveWaveBlocksToAdjacentPage(editor,"previous"),true);
assert.deepEqual(top(),["one","two","|","three","photo","four","|","five"]);
select("one");
assert.equal(moveWaveBlocksToAdjacentPage(editor,"previous"),false);
select("four");
assert.equal(moveWaveBlocksToAdjacentPage(editor,"next"),true);
assert.deepEqual(top(),["one","two","|","three","photo","|","four","five"]);
select("four");
assert.equal(moveWaveBlocksToAdjacentPage(editor,"next"),false);
const start=pos("three"), end=pos("four");
state=state.apply(state.tr.setSelection(TextSelection.create(state.doc,start,end)));
assert.equal(moveWaveBlocksToAdjacentPage(editor,"next"),false,"Cannot cross page dividers");
assert.equal(state.doc.check(),undefined);
assert.equal(state.doc.child(4).attrs.imageId,"local-photo-id");
assert.equal(edits,3,"Rejected actions must not dispatch");
const source=readFileSync("src/routes/editor.$id.tsx","utf8");
assert.ok(source.includes('moveWaveBlocksToAdjacentPage(editor,"previous")'));
assert.ok(source.includes('moveWaveBlocksToAdjacentPage(editor,"next")'));
// Moving a block from inside a folded section transfers the entire section,
// including nested media references, instead of quietly refusing the action.
let nested=EditorState.create({schema,doc:schema.nodes.doc.create(null,[
 p("start"),
 schema.nodes.waveFold.create(null,[p("inside fold"),schema.nodes.waveImage.create({imageId:"inside-photo"})]),
 divider(),p("next page")
])});
let foldEdits=0;
const nestedEditor={isEditable:true,isDestroyed:false,get state(){return nested;},
 view:{dispatch(tr:any){foldEdits++;nested=nested.apply(tr);}}} as any;
const locateInside=()=>{
 let found:number|undefined;
 nested.doc.descendants((node,at)=>{
  if(node.type.name==="paragraph"&&node.textContent==="inside fold")found=at+2;
 });
 assert.notEqual(found,undefined);
 return found!;
};
nested=nested.apply(nested.tr.setSelection(TextSelection.create(nested.doc,locateInside())));
assert.equal(moveWaveBlocksToAdjacentPage(nestedEditor,"next"),true);
assert.equal(nested.doc.child(1).type.name,"wavePageBreak");
assert.equal(nested.doc.child(2).type.name,"waveFold");
assert.equal(nested.doc.child(2).child(1).attrs.imageId,"inside-photo");
assert.equal(nested.doc.child(2).child(0).firstChild?.marks[0].type.name,"strong");
nested=nested.apply(nested.tr.setSelection(TextSelection.create(nested.doc,locateInside())));
assert.equal(moveWaveBlocksToAdjacentPage(nestedEditor,"previous"),true);
assert.equal(nested.doc.child(1).type.name,"waveFold");
assert.equal(nested.doc.child(1).child(1).attrs.imageId,"inside-photo");
assert.equal(nested.doc.check(),undefined);
assert.equal(foldEdits,2);
// Entering a cell is not permission to silently move/duplicate its table.
const table=schema.nodes.table.create(null,[
 schema.nodes.tableRow.create(null,[schema.nodes.tableCell.create(null,[p("cell-text")])])
]);
let tableState=EditorState.create({schema,doc:schema.nodes.doc.create(null,[p("before"),table,p("after")])});
let tableEdits=0;
const tableEditor={isEditable:true,isDestroyed:false,get state(){return tableState;},
 view:{dispatch(tr:any){tableEdits++;tableState=tableState.apply(tr);}}} as any;
let cellPos:number|undefined;
tableState.doc.descendants((node,at)=>{if(node.type.name==="paragraph"&&node.textContent==="cell-text")cellPos=at+1;});
assert.notEqual(cellPos,undefined);
tableState=tableState.apply(tableState.tr.setSelection(TextSelection.create(tableState.doc,cellPos!)));
assert.equal(selectedWaveBlockPos(tableEditor),undefined);
assert.equal(moveSelectedWaveBlock(tableEditor,"up"),false);
assert.equal(duplicateSelectedWaveBlock(tableEditor),false);
tableState=tableState.apply(tableState.tr.setSelection(TextSelection.create(tableState.doc,cellPos!,cellPos!+3)));
assert.equal(selectedWaveSiblingRange(tableEditor),undefined);
assert.equal(moveSelectedWaveBlock(tableEditor,"down"),false);
assert.equal(tableEdits,0);
assert.equal(tableState.doc.child(1).type.name,"table");
assert.equal(tableState.doc.child(1).child(0).child(0).textContent,"cell-text");
assert.equal(tableState.doc.check(),undefined);
// An uneven selection from a top-level paragraph into a table is never
// permission to move/duplicate only its first paragraph.
tableState=tableState.apply(tableState.tr.setSelection(TextSelection.create(tableState.doc,1,cellPos!+2)));
const beforeMixed=JSON.stringify(tableState.doc.toJSON());
assert.equal(selectedWaveBlockPos(tableEditor),undefined);
assert.equal(moveSelectedWaveBlock(tableEditor,"down"),false);
assert.equal(duplicateSelectedWaveBlock(tableEditor),false);
assert.equal(moveWaveBlocksToAdjacentPage(tableEditor,"next"),false);
assert.equal(tableEdits,0);
assert.equal(JSON.stringify(tableState.doc.toJSON()),beforeMixed);
// Explicitly selected page dividers are never ordinary blocks, even if
// this schema would permit a divider to be placed inside a folded section.
let dividerState=EditorState.create({schema,doc:schema.nodes.doc.create(null,[
 schema.nodes.waveFold.create(null,[p("fold")]),divider(),p("next page")
])});
let dividerEdits=0;
const dividerEditor={isEditable:true,isDestroyed:false,get state(){return dividerState;},
 view:{dispatch(tr:any){dividerEdits++;dividerState=dividerState.apply(tr);}}} as any;
const markerPos=dividerState.doc.child(0).nodeSize;
dividerState=dividerState.apply(dividerState.tr.setSelection(NodeSelection.create(dividerState.doc,markerPos)));
assert.equal(duplicateSelectedWaveBlock(dividerEditor),false);
assert.equal(nestSelectedWaveBlock(dividerEditor),false);
assert.equal(moveSelectedWaveBlock(dividerEditor,"up"),false);
assert.equal(dividerEdits,0);
assert.equal(dividerState.doc.child(1).type.name,"wavePageBreak");
assert.equal(dividerState.doc.check(),undefined);
// Moving one section while text spans two logical pages must do nothing.
let pageSections=EditorState.create({schema,doc:schema.nodes.doc.create(null,[
 schema.nodes.waveFold.create(null,[p("section page one")]),divider(),
 schema.nodes.waveFold.create(null,[p("section page two")])
])});
let pageSectionEdits=0;
const pageSectionEditor={isEditable:true,isDestroyed:false,get state(){return pageSections;},
 view:{dispatch(tr:any){pageSectionEdits++;pageSections=pageSections.apply(tr);}}} as any;
const findSectionText=(value:string):number=>{
 let found:number|undefined;
 pageSections.doc.descendants((node,pos)=>{if(node.type.name==="paragraph"&&node.textContent===value)found=pos+1;});
 assert.notEqual(found,undefined);return found!;
};
pageSections=pageSections.apply(pageSections.tr.setSelection(TextSelection.create(
 pageSections.doc,findSectionText("section page one"),findSectionText("section page two")+1)));
const savedPageSections=JSON.stringify(pageSections.doc.toJSON());
assert.equal(moveContainingWaveSection(pageSectionEditor,"down"),false);
assert.equal(duplicateContainingWaveSection(pageSectionEditor),false);
assert.equal(pageSectionEdits,0);
assert.equal(JSON.stringify(pageSections.doc.toJSON()),savedPageSections);
assert.equal(pageSections.doc.check(),undefined);
console.log("Nested and multi-block selections never mutate unrelated blocks or page boundaries");

let duplicateState=EditorState.create({schema,doc:schema.nodes.doc.create(null,[p("first"),p("second")])});
let duplicateEdits=0;
const duplicateEditor={isEditable:true,isDestroyed:false,get state(){return duplicateState;},
 view:{dispatch(tr:any){duplicateEdits++;duplicateState=duplicateState.apply(tr);}}} as any;
duplicateState=duplicateState.apply(duplicateState.tr.setSelection(TextSelection.create(duplicateState.doc,2)));
assert.equal(duplicateSelectedWaveBlock(duplicateEditor),true);
assert.equal(duplicateState.doc.childCount,3);
assert.equal(duplicateState.selection.$from.parent.textContent,"first");
assert.ok(duplicateState.selection.from>=duplicateState.doc.child(0).nodeSize);
assert.equal(duplicateSelectedWaveBlock(duplicateEditor),true);
assert.equal(duplicateState.doc.childCount,4);
assert.equal(duplicateEdits,2);
let duplicateSectionState=EditorState.create({schema,doc:schema.nodes.doc.create(null,[
 schema.nodes.waveFold.create(null,[p("inside")]),p("outside")
])});
const duplicateSectionEditor={isEditable:true,isDestroyed:false,get state(){return duplicateSectionState;},
 view:{dispatch(tr:any){duplicateSectionState=duplicateSectionState.apply(tr);}}} as any;
duplicateSectionState=duplicateSectionState.apply(duplicateSectionState.tr.setSelection(TextSelection.create(duplicateSectionState.doc,3)));
assert.equal(duplicateContainingWaveSection(duplicateSectionEditor),true);
assert.equal(duplicateSectionState.doc.childCount,3);
assert.equal(duplicateSectionState.selection.$from.parent.textContent,"inside");
assert.ok(duplicateSectionState.selection.from>duplicateSectionState.doc.child(0).nodeSize);
assert.equal(duplicateSectionState.doc.check(),undefined);

const selectedSection=schema.nodes.waveFold.create(null,[p("selected header"),picture]);
duplicateSectionState=EditorState.create({schema,doc:schema.nodes.doc.create(null,[p("before"),selectedSection,p("after")])});
const sectionAt=duplicateSectionState.doc.child(0).nodeSize;
duplicateSectionState=duplicateSectionState.apply(duplicateSectionState.tr.setSelection(NodeSelection.create(duplicateSectionState.doc,sectionAt)));
assert.equal(moveContainingWaveSection(duplicateSectionEditor,"up"),true);
assert.equal(duplicateSectionState.doc.child(0).type.name,"waveFold");
assert.ok(duplicateSectionState.selection instanceof NodeSelection);
assert.equal(duplicateSectionState.selection.from,0);
assert.equal(duplicateContainingWaveSection(duplicateSectionEditor),true);
assert.equal(duplicateSectionState.doc.child(1).child(1).attrs.imageId,"local-photo-id");
assert.equal(duplicateSectionState.doc.child(2).textContent,"before");
assert.equal(duplicateSectionState.doc.check(),undefined);
// The same immutable node object can be inserted twice: identity alone
// must not authorize operations on a selection spanning its two copies.
const shared=schema.nodes.waveFold.create(null,[p("same")]);
duplicateSectionState=EditorState.create({schema,doc:schema.nodes.doc.create(null,[shared,shared])});
duplicateSectionState=duplicateSectionState.apply(duplicateSectionState.tr.setSelection(TextSelection.create(duplicateSectionState.doc,2,shared.nodeSize+3)));
const sharedBefore=duplicateSectionState.doc.toJSON();
assert.equal(duplicateContainingWaveSection(duplicateSectionEditor),false);
assert.equal(moveContainingWaveSection(duplicateSectionEditor,"down"),false);
assert.deepEqual(duplicateSectionState.doc.toJSON(),sharedBefore);

import {copyWaveBlocksToPage,moveWaveBlocksToPage,moveWaveBlocksToPageEdge} from "../src/lib/wave-block-motion";
import {history,undo} from "@tiptap/pm/history";
for(const kind of ["orderedList","bulletList","blockquote","waveCallout"]){
 const body=kind.endsWith("List")?[schema.nodes.listItem.create(null,[p("alpha")]),schema.nodes.listItem.create(null,[p("beta")])]:[p("alpha"),picture,p("beta")];
 const rich=schema.nodes[kind].create(kind==="orderedList"?{start:7}:null,body);
 const original=schema.nodes.doc.create(null,[p("before"),rich,p("after"),divider(),p("target")]);
 state=EditorState.create({schema,doc:original,plugins:[history()]});
 select("alpha");
 assert.equal(moveSelectedWaveBlock(editor,"down"),false);
 assert.equal(moveWaveBlocksToPageEdge(editor,"start"),true);
 assert.ok(state.doc.firstChild!.eq(rich));
 assert.equal(state.selection.$from.parent.textContent,"alpha");
 assert.equal(undo(state,tr=>{state=state.apply(tr);}),true);
 assert.ok(state.doc.eq(original));
 select("alpha");
 assert.equal(copyWaveBlocksToPage(editor,2,"start"),true);
 assert.ok(state.doc.child(4).eq(rich));
 assert.equal(state.selection.$from.parent.textContent,"alpha");
 assert.equal(undo(state,tr=>{state=state.apply(tr);}),true);
 select("beta");
 assert.equal(moveWaveBlocksToPage(editor,2),true);
 assert.ok(state.doc.lastChild!.eq(rich));
 assert.equal(state.selection.$from.parent.textContent,"beta");
 assert.equal(undo(state,tr=>{state=state.apply(tr);}),true);
 assert.ok(state.doc.eq(original));
 select("alpha");
 assert.equal(moveWaveBlocksToAdjacentPage(editor,"next"),true);
 assert.ok(state.doc.child(3).eq(rich));
 assert.equal(undo(state,tr=>{state=state.apply(tr);}),true);
 assert.ok(state.doc.eq(original));
}
const hiddenSection=schema.nodes.waveFold.create({collapsed:true},[p("hidden"),p("other")]);
state=EditorState.create({schema,doc:schema.nodes.doc.create(null,[hiddenSection,divider(),p("target")])});
select("hidden");
const hiddenBefore=state.doc;
assert.equal(moveSelectedWaveBlock(editor,"down"),false);
assert.equal(duplicateSelectedWaveBlock(editor),false);
assert.equal(moveWaveBlocksToAdjacentPage(editor,"next"),false);
assert.equal(copyWaveBlocksToPage(editor,2),false);
assert.ok(state.doc.eq(hiddenBefore));

import {transferWaveBlocksToNewPage} from "../src/lib/wave-block-motion";
for(const kind of ["orderedList","bulletList","blockquote","waveCallout"]){
 const body=kind.endsWith("List")?[schema.nodes.listItem.create(null,[p("alpha")]),schema.nodes.listItem.create(null,[p("beta")])]:[p("alpha"),picture,p("beta")];
 const rich=schema.nodes[kind].create(kind==="orderedList"?{start:7}:null,body);
 for(const mode of ["move","copy"] as const){
  const original=schema.nodes.doc.create(null,[rich,divider(),p("target")]);
  state=EditorState.create({schema,doc:original,plugins:[history()]});
  select("beta");
  const before=edits;
  assert.equal(transferWaveBlocksToNewPage(editor,mode),true);
  assert.equal(edits,before+1);
  assert.ok(state.doc.child(2).eq(rich));
  assert.equal(state.doc.child(1).type.name,"wavePageBreak");
  assert.equal(state.doc.child(3).type.name,"wavePageBreak");
  assert.equal(state.doc.child(4).textContent,"target");
  assert.equal(state.selection.$from.parent.textContent,"beta");
  if(mode==="copy")assert.ok(state.doc.firstChild!.eq(rich));
  else assert.equal(state.doc.firstChild!.textContent,"");
  assert.equal(undo(state,tr=>{state=state.apply(tr);}),true);
  assert.ok(state.doc.eq(original));
 }
}
state=EditorState.create({schema,doc:schema.nodes.doc.create(null,[schema.nodes.waveFold.create(null,[p("inside"),picture]),divider(),p("target")])});
select("inside");
const beforeNewFold=state.doc;
assert.equal(transferWaveBlocksToNewPage(editor,"move"),false);
assert.equal(transferWaveBlocksToNewPage(editor,"copy"),false);
assert.ok(state.doc.eq(beforeNewFold));

import {captureWaveBlockDrag,validWaveBlockDrop,moveDraggedWaveBlocks,waveBlockDropTarget} from "../src/lib/wave-block-motion";
{
 const original=schema.nodes.doc.create(null,[p("first"),picture,p("second"),p("last"),divider(),p("other")]);
 state=EditorState.create({schema,doc:original,plugins:[history()]});
 state=state.apply(state.tr.setSelection(TextSelection.create(state.doc,pos("second")+2,pos("first")+1)));
 const drag=captureWaveBlockDrag(editor)!;
 assert.ok(drag);
 assert.equal(drag.start,0);assert.equal(drag.end,3);assert.equal(drag.last,4);
 for(const slot of [-1,0,1,2,3,5,6,NaN,1.5])assert.equal(validWaveBlockDrop(drag,slot),false);
 assert.equal(validWaveBlockDrop(drag,4),true);
 const before=edits;
 assert.equal(moveDraggedWaveBlocks(editor,drag,4),true);
 assert.equal(edits,before+1);
 assert.deepEqual(top(),["last","first","photo","second","|","other"]);
 assert.equal(state.selection.$anchor.parent.textContent,"second");
 assert.equal(state.selection.$head.parent.textContent,"first");
 assert.equal(state.doc.child(2).attrs.imageId,"local-photo-id");
 assert.equal(state.doc.child(1).firstChild!.marks[0].type.name,"strong");
 assert.equal(moveDraggedWaveBlocks(editor,drag,4),false);
 assert.equal(undo(state,tr=>{state=state.apply(tr);}),true);
 assert.ok(state.doc.eq(original));
 select("last");
 const up=captureWaveBlockDrag(editor)!;
 assert.equal(moveDraggedWaveBlocks(editor,up,0),true);
 assert.deepEqual(top(),["last","first","photo","second","|","other"]);
 assert.equal(undo(state,tr=>{state=state.apply(tr);}),true);
 assert.ok(state.doc.eq(original));
 select("first");
 const stale=captureWaveBlockDrag(editor)!;
 select("second");
 assert.equal(moveDraggedWaveBlocks(editor,stale,4),false);
 assert.ok(state.doc.eq(original));
 select("first");
 const source=captureWaveBlockDrag(editor)!;
 const hitEditor={...editor,get state(){return state;},view:{...editor.view,dom:{getBoundingClientRect:()=>({left:0,right:200,top:0,bottom:400})},posAtCoords:()=>({pos:pos("last"),inside:-1}),nodeDOM:()=>({nodeType:1,getBoundingClientRect:()=>({left:10,top:120,bottom:160,width:180})})}} as any;
 assert.deepEqual(waveBlockDropTarget(hitEditor,source,50,155),{slot:4,left:10,top:160,width:180});
 assert.equal(waveBlockDropTarget(hitEditor,source,250,155),null);
}
{
 const section=schema.nodes.waveFold.create(null,[p("a"),picture,p("b")]);
 const original=schema.nodes.doc.create(null,[section,p("outside")]);
 state=EditorState.create({schema,doc:original,plugins:[history()]});
 select("b");
 const drag=captureWaveBlockDrag(editor)!;
 assert.equal(drag.depth,1);
 assert.equal(moveDraggedWaveBlocks(editor,drag,0),true);
 assert.deepEqual(state.doc.child(0).content.content.map(n=>n.type.name==="waveImage"?"photo":n.textContent),["b","a","photo"]);
 assert.equal(state.doc.child(1).textContent,"outside");
 assert.equal(undo(state,tr=>{state=state.apply(tr);}),true);
 assert.ok(state.doc.eq(original));
}
const dragUi=readFileSync("src/components/editor/WaveBlockDrag.tsx","utf8");
assert.ok(source.includes("<WaveBlockDrag editor={editor}/>"));
assert.ok(dragUi.includes("setPointerCapture(event.pointerId)"));
assert.ok(dragUi.includes("onPointerCancel"));
assert.ok(dragUi.includes('event.key==="Escape"'));
assert.ok(dragUi.includes("moveDraggedWaveBlocks(editor,current.source,drop.slot)"));
