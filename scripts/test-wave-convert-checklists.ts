import {strict as assert} from "node:assert";
import {Schema} from "@tiptap/pm/model";
import {EditorState,TextSelection} from "@tiptap/pm/state";
import {history,undo,redo} from "@tiptap/pm/history";
import {convertSelectedChecklistBlocks,convertSelectedListItemsToTasks,convertSelectedTasksToList,insertEmptyListItems,continueSelectedListItem} from "../src/lib/wave-checklist-actions";
import {readFileSync} from "node:fs";
const schema=new Schema({nodes:{
 doc:{content:"block+"},paragraph:{group:"block",content:"inline*",attrs:{textDirection:{default:"ltr"}}},
 waveChecklistItem:{group:"block",content:"inline*",attrs:{shape:{default:"square"},done:{default:false},textDirection:{default:"ltr"}}},
 waveCallout:{group:"block",content:"block+"},blockquote:{group:"block",content:"block+"},
 waveFold:{group:"block",content:"block+",attrs:{collapsed:{default:false}}},
 bulletList:{group:"block",content:"listItem+"},orderedList:{group:"block",content:"listItem+",attrs:{start:{default:1}}},
 listItem:{content:"paragraph block*"},
 wavePageBreak:{group:"block",atom:true},
 waveImage:{group:"block",atom:true,attrs:{imageId:{default:""}}},
 text:{group:"inline"}
},marks:{strong:{}}});
const bold=schema.marks.strong.create();
const paragraph=(txt:string,dir:"ltr"|"rtl"="ltr")=>schema.nodes.paragraph.create({textDirection:dir},schema.text(txt,[bold]));
const divider=schema.nodes.wavePageBreak.create();
let state=EditorState.create({schema,doc:schema.nodes.doc.create(null,[
 paragraph("первая"),paragraph("مرحبا","rtl"),divider,paragraph("третья")
])});
let edits=0;
const mock={isEditable:true,isDestroyed:false,get state(){return state;},
 view:{composing:false,dispatch(tr:any){edits++;state=state.apply(tr)}}} as any;
const positions=()=>{let at=0;return Array.from({length:state.doc.childCount},(_,i)=>{
 const result=at;at+=state.doc.child(i).nodeSize;return result;});};
function select(from:number,to:number=from){state=state.apply(state.tr.setSelection(TextSelection.create(state.doc,from,to)));}
let p=positions();select(p[0]+1,p[1]+2);
assert.equal(convertSelectedChecklistBlocks(mock,"tasks","diamond"),2);
assert.equal(edits,1,"One transaction for two selected paragraphs");
assert.deepEqual([state.doc.child(0).type.name,state.doc.child(1).type.name],["waveChecklistItem","waveChecklistItem"]);
assert.equal(state.doc.child(1).attrs.textDirection,"rtl");
assert.equal(state.doc.child(1).attrs.shape,"diamond");
assert.equal(state.doc.child(1).attrs.done,false);
assert.equal(state.doc.child(1).firstChild?.marks[0].type.name,"strong");
assert.equal(state.doc.child(2).type.name,"wavePageBreak");
assert.equal(state.doc.child(3).textContent,"третья");
p=positions();select(p[0]+1,p[1]+2);
assert.equal(convertSelectedChecklistBlocks(mock,"paragraphs"),2);
assert.deepEqual([state.doc.child(0).type.name,state.doc.child(1).type.name],["paragraph","paragraph"]);
assert.equal(state.doc.child(1).attrs.textDirection,"rtl");
assert.equal(state.doc.child(1).textContent,"مرحبا");
assert.equal(state.doc.child(1).firstChild?.marks[0].type.name,"strong");
assert.equal(edits,2,"Conversion back is also one operation");
p=positions();select(p[1]+1,p[3]+2);
assert.equal(convertSelectedChecklistBlocks(mock,"tasks"),0,"Never swallow page dividers");
assert.equal(edits,2);
p=positions();select(p[0]+2);
assert.equal(convertSelectedChecklistBlocks(mock,"tasks","circle"),1,"Caret converts one paragraph");
assert.equal(state.doc.child(0).attrs.shape,"circle");
assert.equal(state.doc.child(0).textContent,"первая");
assert.equal(state.doc.check(),undefined);
const ui=readFileSync("src/routes/editor.$id.tsx","utf8");
assert.ok(ui.includes('convertSelectedChecklistBlocks(editor,"tasks",checkShape)'));
assert.ok(ui.includes('convertSelectedChecklistBlocks(editor,"paragraphs")'));
assert.ok(ui.includes('aria-label="Превратить выделенные абзацы в задачи"'));
console.log("Atomic checklist conversion preserves marks, RTL, pages, content and undo boundaries");

state=EditorState.create({schema,doc:schema.nodes.doc.create(null,[
 schema.nodes.waveCallout.create(null,[paragraph("первый"),paragraph("مرحبا","rtl")]),
 schema.nodes.blockquote.create(null,[paragraph("цитата"),paragraph("вторая")]),
 paragraph("outside")
])});
function findText(value:string){let at=-1;state.doc.descendants((node,pos)=>{if(node.isTextblock&&node.textContent===value)at=pos+1;});assert.ok(at>0);return at;}
select(findText("مرحبا")+2,findText("первый")+1);
const anchor=state.selection.anchor,head=state.selection.head,oldEdits=edits;
assert.equal(convertSelectedChecklistBlocks(mock,"tasks","circle"),2);
assert.equal(edits,oldEdits+1);
assert.equal(state.selection.anchor,anchor);
assert.equal(state.selection.head,head);
assert.equal(state.doc.child(0).child(1).attrs.textDirection,"rtl");
assert.equal(state.doc.child(0).child(1).firstChild?.marks[0].type.name,"strong");
assert.equal(convertSelectedChecklistBlocks(mock,"paragraphs"),2);
assert.equal(state.selection.anchor,anchor);
select(findText("цитата"),findText("вторая")+2);
assert.equal(convertSelectedChecklistBlocks(mock,"tasks"),2);
assert.equal(state.doc.child(1).child(0).type.name,"waveChecklistItem");
select(findText("первый"),findText("outside")+1);
const before=state.doc.toJSON(),writes=edits;
assert.equal(convertSelectedChecklistBlocks(mock,"tasks"),0);
assert.equal(edits,writes);
assert.deepEqual(state.doc.toJSON(),before);
assert.equal(state.doc.check(),undefined);

for(const name of ["bulletList","orderedList"]){
 const item=(value:string,dir:"ltr"|"rtl"="ltr")=>schema.nodes.listItem.create(null,paragraph(value,dir));
 const list=schema.nodes[name].create(name==="orderedList"?{start:5}:null,[item("keep first"),item("convert one"),item("مرحبا","rtl"),item("keep last")]);
 state=EditorState.create({schema,doc:schema.nodes.doc.create(null,[list,divider,paragraph("outside")])});
 const a=findText("convert one")+1,b=findText("مرحبا")+2;
 select(b,a);
 const snapshot=state.doc.textContent,before=edits;
 assert.equal(convertSelectedListItemsToTasks(mock,"diamond"),2);
 assert.equal(edits,before+1);
 assert.equal(state.doc.child(0).type.name,name);
 assert.equal(state.doc.child(0).textContent,"keep first");
 assert.equal(state.doc.child(1).type.name,"waveChecklistItem");
 assert.equal(state.doc.child(1).attrs.done,false);
 assert.equal(state.doc.child(1).attrs.shape,"diamond");
 assert.equal(state.doc.child(2).attrs.textDirection,"rtl");
 assert.equal(state.doc.child(2).firstChild?.marks[0].type.name,"strong");
 assert.equal(state.doc.child(3).type.name,name);
 assert.equal(state.doc.child(3).textContent,"keep last");
 if(name==="orderedList"){assert.equal(state.doc.child(0).attrs.start,5);assert.equal(state.doc.child(3).attrs.start,8);}
 assert.equal(state.doc.child(4).type.name,"wavePageBreak");
 assert.equal(state.doc.textContent,snapshot);
 assert.equal(state.selection.anchor,findText("مرحبا")+2);
 assert.equal(state.selection.head,findText("convert one")+1);
 assert.equal(state.doc.check(),undefined);
 const nested=schema.nodes.listItem.create(null,[paragraph("parent"),schema.nodes.bulletList.create(null,[item("child")])]);
 state=EditorState.create({schema,doc:schema.nodes.doc.create(null,[schema.nodes[name].create(null,[nested])])});
 select(findText("parent")+1);
 const protectedDoc=state.doc.toJSON();
 assert.equal(convertSelectedListItemsToTasks(mock),0);
 assert.deepEqual(state.doc.toJSON(),protectedDoc);
}
assert.ok(ui.includes("convertSelectedListItemsToTasks(editor,checkShape)"));

for(const kind of ["bulletList","orderedList"] as const){
 const row=(value:string,done:boolean)=>schema.nodes.waveChecklistItem.create({done,shape:"diamond",textDirection:"rtl"},schema.text(value,[bold]));
 const initial=schema.nodes.doc.create(null,[schema.nodes.waveCallout.create(null,[row("keep",true),row("convert first",true),row("convert last",false),row("tail",true)]),divider,paragraph("outside")]);
 state=EditorState.create({schema,doc:initial,plugins:[history()]});
 select(findText("convert last")+2,findText("convert first")+1);
 const original=state.doc.toJSON(),before=edits;
 assert.equal(convertSelectedTasksToList(mock,kind),2);
 assert.equal(edits,before+1);
 const inside=state.doc.child(0);
 assert.equal(inside.childCount,3);
 assert.equal(inside.child(0).attrs.done,true);
 assert.equal(inside.child(2).attrs.done,true);
 const list=inside.child(1);
 assert.equal(list.type.name,kind);
 assert.equal(list.childCount,2);
 assert.equal(list.child(0).firstChild?.attrs.textDirection,"rtl");
 assert.equal(list.child(0).firstChild?.firstChild?.marks[0].type.name,"strong");
 assert.equal(state.doc.textContent,initial.textContent);
 assert.equal(state.selection.anchor,findText("convert last")+2);
 assert.equal(state.selection.head,findText("convert first")+1);
 const converted=state.doc.toJSON();
 assert.equal(undo(state,tr=>{state=state.apply(tr);}),true);
 assert.deepEqual(state.doc.toJSON(),original,"Undo restores original completion flags");
 assert.equal(redo(state,tr=>{state=state.apply(tr);}),true);
 assert.deepEqual(state.doc.toJSON(),converted);
 assert.equal(state.doc.check(),undefined);
}
state=EditorState.create({schema,doc:schema.nodes.doc.create(null,[schema.nodes.waveChecklistItem.create(null,schema.text("one")),divider,schema.nodes.waveChecklistItem.create(null,schema.text("two"))])});
select(findText("one"),findText("two")+1);
const across=state.doc.toJSON();
assert.equal(convertSelectedTasksToList(mock,"bulletList"),0);
assert.deepEqual(state.doc.toJSON(),across);
assert.ok(ui.includes("convertSelectedTasksToList(editor,kind)"));

// Insert empty items into a nested or numbered list without changing existing content.
for(const kind of ["bulletList","orderedList"] as const){
 const child=schema.nodes.listItem.create(null,paragraph("nested","rtl"));
 const nested=schema.nodes.bulletList.create(null,[child]);
 const parent=schema.nodes.listItem.create(null,[paragraph("original","rtl"),nested]);
 const initial=schema.nodes.doc.create(null,[schema.nodes[kind].create(kind==="orderedList"?{start:5}:null,[parent]),divider]);
 state=EditorState.create({schema,doc:initial,plugins:[history()]});
 select(findText("original")+2);
 const before=edits;
 assert.equal(insertEmptyListItems(mock,3,"after"),true);
 assert.equal(edits,before+1);
 const list=state.doc.firstChild!;
 assert.equal(list.childCount,4);
 assert.ok(list.firstChild!.eq(parent));
 for(let i=1;i<4;i++){assert.equal(list.child(i).textContent,"");assert.equal(list.child(i).firstChild?.attrs.textDirection,"rtl");}
 assert.equal(state.selection.$from.parentOffset,0);
 if(kind==="orderedList")assert.equal(list.attrs.start,5);
 assert.equal(state.doc.check(),undefined);
 assert.ok(undo(state,tr=>{state=state.apply(tr);}));
 assert.ok(state.doc.eq(initial));
 assert.ok(redo(state,tr=>{state=state.apply(tr);}));
 select(findText("nested")+2);
 assert.equal(insertEmptyListItems(mock,1,"before"),true);
 assert.equal(state.doc.firstChild!.firstChild!.child(1).childCount,2);
 assert.equal(state.doc.textContent,initial.textContent);
 assert.equal(state.doc.check(),undefined);
 assert.equal(insertEmptyListItems(mock,0,"after"),false);
 assert.equal(insertEmptyListItems(mock,11,"after"),false);
}
assert.ok(ui.includes('insertEmptyListItems(editor,quickTaskCount,"after")'));
assert.ok(ui.includes('insertEmptyListItems(editor,quickTaskCount,"before")'));

 // Explicit conversions must not change a concealed subtree or interrupt IME.
for(const collapsed of [true,false]){
 const list=schema.nodes.bulletList.create(null,[schema.nodes.listItem.create(null,paragraph("list item"))]);
 const task=schema.nodes.waveChecklistItem.create(null,schema.text("task"));
 const initial=schema.nodes.doc.create(null,[schema.nodes.waveFold.create({collapsed},[paragraph("plain"),list,task])]);
 for(const composing of [true,false]){
  if(!collapsed&&!composing)continue;
  state=EditorState.create({schema,doc:initial});
  mock.view.composing=composing;
  const before=edits;
  select(findText("plain")+1);
  assert.equal(convertSelectedChecklistBlocks(mock,"tasks"),0);
  select(findText("task")+1);
  assert.equal(convertSelectedChecklistBlocks(mock,"paragraphs"),0);
  assert.equal(convertSelectedTasksToList(mock,"bulletList"),0);
  select(findText("list item")+1);
  assert.equal(convertSelectedListItemsToTasks(mock),0);
  assert.equal(edits,before);
  assert.ok(state.doc.eq(initial));
 }
 mock.view.composing=false;
 if(!collapsed){
  state=EditorState.create({schema,doc:initial});
  select(findText("plain")+1);
  assert.equal(convertSelectedChecklistBlocks(mock,"tasks"),1);
  select(findText("list item")+1);
  assert.equal(convertSelectedListItemsToTasks(mock),1);
  select(findText("task")+1);
  assert.equal(convertSelectedTasksToList(mock,"bulletList"),1);
  state.doc.check();
 }
}

 // Selection ending at the first caret of the next list item excludes it.
 for(const kind of ["bulletList","orderedList"] as const){
  const initial=schema.nodes.doc.create(null,[schema.nodes[kind].create(kind==="orderedList"?{start:5}:null,["first","second","keep"].map(value=>schema.nodes.listItem.create(null,paragraph(value))))]);
  state=EditorState.create({schema,doc:initial,plugins:[history()]});
  select(findText("keep"),findText("first")+1);
  assert.equal(convertSelectedListItemsToTasks(mock),2);
  assert.equal(state.doc.child(0).type.name,"waveChecklistItem");
  assert.equal(state.doc.child(1).type.name,"waveChecklistItem");
  assert.equal(state.doc.child(2).type.name,kind);
  assert.equal(state.doc.child(2).textContent,"keep");
  if(kind==="orderedList")assert.equal(state.doc.child(2).attrs.start,7);
  assert.equal(state.selection.$anchor.parent.textContent,"second");
  assert.equal(state.selection.$anchor.parentOffset,"second".length);
  assert.equal(state.doc.textContent,initial.textContent);
  assert.ok(undo(state,tr=>{state=state.apply(tr);}));
  assert.ok(state.doc.eq(initial));
 }

 for(const kind of ["bulletList","orderedList"] as const){
  const rows=["first","second","keep"].map(value=>schema.nodes.waveChecklistItem.create({done:true,textDirection:"rtl"},schema.text(value,[bold])));
  const initial=schema.nodes.doc.create(null,rows);
  state=EditorState.create({schema,doc:initial,plugins:[history()]});
  select(findText("keep"),findText("first")+1);
  assert.equal(convertSelectedTasksToList(mock,kind),2);
  assert.equal(state.doc.childCount,2);assert.equal(state.doc.firstChild?.childCount,2);
  assert.ok(state.doc.lastChild?.eq(rows[2]));
  assert.equal(state.selection.$anchor.parent.textContent,"second");
  assert.equal(state.selection.$anchor.parentOffset,"second".length);
  assert.ok(undo(state,tr=>{state=state.apply(tr);}));assert.ok(state.doc.eq(initial));
 }

 // A range ending at the first caret of an ordinary paragraph converts
 // only preceding tasks, preserving direction, marks, and the paragraph.
 for(const kind of ["bulletList","orderedList"] as const)for(const reverse of [false,true]){
  const tasks=["first","second"].map(value=>schema.nodes.waveChecklistItem.create({done:true,textDirection:"rtl"},schema.text(value,[bold])));
  const tail=paragraph("outside");
  const original=schema.nodes.doc.create(null,[...tasks,tail]);
  state=EditorState.create({schema,doc:original,plugins:[history()]});
  const from=findText("first"),to=findText("outside");
  select(reverse?to:from,reverse?from:to);
  assert.equal(convertSelectedTasksToList(mock,kind),2);
  assert.ok(state.doc.lastChild!.eq(tail));
  assert.equal(state.doc.firstChild!.childCount,2);
  assert.equal(state.selection.$to.parent.textContent,"second");
  assert.equal(state.selection.$to.parentOffset,6);
  assert.equal(state.selection.anchor>state.selection.head,reverse);
  assert.ok(undo(state,tr=>{state=state.apply(tr);}));assert.ok(state.doc.eq(original));
  select(findText("first"),findText("outside")+1);
  assert.equal(convertSelectedTasksToList(mock,kind),0);assert.ok(state.doc.eq(original));
 }

 // Converting paragraphs/tasks does not touch a following row when only
 // its first caret is selected. Both selection directions and Undo work.
 for(const mode of ["tasks","paragraphs"] as const)for(const reverse of [false,true]){
  const rows=["first","second","keep"].map(value=>mode==="tasks"?paragraph(value,"rtl"):
   schema.nodes.waveChecklistItem.create({done:true,shape:"diamond",textDirection:"rtl"},schema.text(value,[bold])));
  const initial=schema.nodes.doc.create(null,rows);
  state=EditorState.create({schema,doc:initial,plugins:[history()]});
  const start=findText("first"),end=findText("keep");
  select(reverse?end:start,reverse?start:end);
  assert.equal(convertSelectedChecklistBlocks(mock,mode),2);
  assert.ok(state.doc.lastChild!.eq(rows[2]));
  assert.equal(state.doc.child(0).type.name,mode==="tasks"?"waveChecklistItem":"paragraph");
  assert.equal(state.doc.child(1).attrs.textDirection,"rtl");
  assert.equal(state.selection.$to.parent.textContent,"second");
  assert.equal(state.selection.$to.parentOffset,6);
  assert.equal(state.selection.anchor>state.selection.head,reverse);
  assert.ok(undo(state,tr=>{state=state.apply(tr);}));
  assert.ok(state.doc.eq(initial));
 }
 // Ending just before an incompatible paragraph must still allow the
 // selected task to be converted back without changing its neighbor.
 {
  const task=schema.nodes.waveChecklistItem.create({done:true},schema.text("first",[bold]));
  const tail=paragraph("keep");
  const initial=schema.nodes.doc.create(null,[task,tail]);
  state=EditorState.create({schema,doc:initial,plugins:[history()]});
  select(findText("first"),findText("keep"));
  assert.equal(convertSelectedChecklistBlocks(mock,"paragraphs"),1);
  assert.ok(state.doc.lastChild!.eq(tail));
  assert.ok(undo(state,tr=>{state=state.apply(tr);}));assert.ok(state.doc.eq(initial));
 }

import {setSelectedTasksDone,setSelectedChecklistShape,toggleSelectedChecklistItems} from "../src/lib/wave-checklist-actions";
// Selection ending at the first caret of the next task must not modify it.
{
 const task=(value:string)=>schema.nodes.waveChecklistItem.create(null,schema.text(value));
 const doc=schema.nodes.doc.create(null,[task("one"),task("two"),task("three")]);
 const boundary=doc.child(0).nodeSize+1;
 let local=EditorState.create({schema,doc,selection:TextSelection.create(doc,boundary,1),plugins:[history()]});
 let writes=0;
 const fake={isEditable:true,isDestroyed:false,get state(){return local;},view:{composing:false,dispatch(tr:any){writes++;local=local.apply(tr);}}} as any;
 assert.equal(setSelectedTasksDone(fake,true),1);
 assert.equal(local.doc.child(0).attrs.done,true);assert.equal(local.doc.child(1).attrs.done,false);
 assert.equal(setSelectedChecklistShape(fake,"diamond"),true);
 assert.equal(local.doc.child(0).attrs.shape,"diamond");assert.equal(local.doc.child(1).attrs.shape,"square");
 assert.equal(toggleSelectedChecklistItems(fake),true);assert.equal(local.doc.child(0).attrs.done,false);
 fake.view.composing=true;const before=writes;
 assert.equal(setSelectedTasksDone(fake,true),0);assert.equal(setSelectedChecklistShape(fake,"circle"),false);assert.equal(writes,before);
 fake.view.composing=false;
 const hidden=schema.nodes.doc.create(null,[schema.nodes.waveFold.create({collapsed:true},[task("hidden")])]);
 local=EditorState.create({schema,doc:hidden,selection:TextSelection.create(hidden,2)});
 assert.equal(setSelectedTasksDone(fake,true),0);assert.equal(toggleSelectedChecklistItems(fake),false);assert.equal(writes,before);
}

// An empty following task has only one caret. Preserve the established
// group completion/shape behavior without selecting a nonempty next row.
{
 const first=schema.nodes.waveChecklistItem.create(null,schema.text("one"));
 const empty=schema.nodes.waveChecklistItem.create();
 const doc=schema.nodes.doc.create(null,[first,empty]);
 let local=EditorState.create({schema,doc,selection:TextSelection.create(doc,1,first.nodeSize+1)});
 const fake={isEditable:true,isDestroyed:false,get state(){return local;},view:{composing:false,dispatch(tr:any){local=local.apply(tr);}}} as any;
 assert.equal(setSelectedTasksDone(fake,true),2);
 assert.equal(local.doc.child(1).attrs.done,true);
 assert.equal(setSelectedChecklistShape(fake,"circle"),true);
 assert.equal(local.doc.child(1).attrs.shape,"circle");
}

// Enter must not split an emoji's UTF-16 surrogate pair in any list.
{
 const text=schema.text("A😀B");
 const task=schema.nodes.waveChecklistItem.create(null,text);
 const paragraph=schema.nodes.paragraph.create(null,text);
 const list=schema.nodes.bulletList.create(null,schema.nodes.listItem.create(null,paragraph));
 for(const [node,invalid,valid] of [[task,3,4],[list,5,6]] as const){
  const doc=schema.nodes.doc.create(null,[node]);
  let local=EditorState.create({schema,doc,selection:TextSelection.create(doc,invalid)});
  let edits=0;
  const fake={isEditable:true,isDestroyed:false,get state(){return local;},view:{composing:false,dispatch(tr:any){edits++;local=local.apply(tr);}}} as any;
  assert.equal(continueSelectedListItem(fake),false);assert.equal(edits,0);assert.equal(local.doc,doc);
  local=local.apply(local.tr.setSelection(TextSelection.create(doc,valid)));
  assert.equal(continueSelectedListItem(fake),true);assert.equal(edits,1);assert.equal(local.doc.textContent,"A😀B");
 }
}

// Structural list commands must reject an invalid endpoint before carrying
// it into a replacement or using its typing marks. Valid text is preserved.
import {continueSelectedOrdinaryListRows,continueSelectedChecklistRows} from "../src/lib/wave-checklist-actions";
{
 const para=paragraph("A😀B"),task=schema.nodes.waveChecklistItem.create(null,schema.text("A😀B"));
 const list=schema.nodes.bulletList.create(null,[schema.nodes.listItem.create(null,para),schema.nodes.listItem.create(null,paragraph("next"))]);
 const cases=[
  {node:para,at:3,run:(e:any)=>convertSelectedChecklistBlocks(e,"tasks")},
  {node:task,at:3,run:(e:any)=>convertSelectedTasksToList(e,"bulletList")},
  {node:task,at:3,run:(e:any)=>continueSelectedChecklistRows(e)},
  {node:list,at:5,run:(e:any)=>convertSelectedListItemsToTasks(e)},
  {node:list,at:5,run:(e:any)=>continueSelectedOrdinaryListRows(e)},
 ];
 for(const {node,at,run} of cases){
  const doc=schema.nodes.doc.create(null,[node]);
  let local=EditorState.create({schema,doc,selection:TextSelection.create(doc,at,at+1)});
  let writes=0;
  const fake={isEditable:true,isDestroyed:false,get state(){return local;},view:{composing:false,dispatch(tr:any){writes++;local=local.apply(tr);}}} as any;
  assert.equal(run(fake),0);assert.equal(writes,0);assert.equal(local.doc,doc);
  local=local.apply(local.tr.setSelection(TextSelection.create(doc,at+1,at)));
  assert.equal(run(fake),0);assert.equal(writes,0);assert.equal(local.doc.textContent,doc.textContent);
 }
}
