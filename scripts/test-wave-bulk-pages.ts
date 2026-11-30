import {strict as assert} from "node:assert";
import {Schema} from "@tiptap/pm/model";
import {EditorState,TextSelection,NodeSelection} from "@tiptap/pm/state";
import {history,undo,redo} from "@tiptap/pm/history";
import {setAllChecklistItems} from "../src/lib/wave-checklist-batch";
import {setAllFoldSections,setSelectedFoldSubsections} from "../src/lib/wave-section-batch";
import {continueSelectedListItem,selectedSectionTaskCounts,setSelectedSectionTasksDone} from "../src/lib/wave-checklist-actions";
import {renameCurrentPage,collectNoteOutline} from "../src/lib/note-outline";
import {readFileSync} from "node:fs";
const schema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"text*"},wavePageBreak:{group:"block",atom:true,attrs:{label:{default:""}}},text:{group:"inline"}},marks:{}});
const p=schema.nodes.paragraph.create(null,schema.text("Hello"));
const page=schema.nodes.wavePageBreak.create({label:"Задачи"});
const doc=schema.nodes.doc.create(null,[p,page,p]);
const next=renameCurrentPage(doc,p.nodeSize+1,"Новый план");
assert.deepEqual(next,{pos:p.nodeSize,label:"Новый план"});
assert.equal(renameCurrentPage(doc,0,"x"),undefined);
assert.equal(collectNoteOutline(doc).some(item=>item.type==="page"&&item.title==="Задачи"),true);
const editor=readFileSync("src/routes/editor.$id.tsx","utf8");
for(const marker of ["setAllChecklistItems(editor,true)","setAllChecklistItems(editor,false)","setAllFoldSections(editor,true)","setAllFoldSections(editor,false)","Переименовать текущую страницу"])assert.ok(editor.includes(marker),marker);
console.log("Saved page labels and bulk task/section commands checked");

const rich=new Schema({nodes:{
 doc:{content:"block+"},
 paragraph:{group:"block",content:"inline*",attrs:{textDirection:{default:"ltr"},textAlign:{default:"left"}}},
 waveChecklistItem:{group:"block",content:"inline*",attrs:{done:{default:false},shape:{default:"square"}}},
 waveFold:{group:"block",content:"block+",attrs:{collapsed:{default:false}}},
 wavePageBreak:{group:"block",atom:true},
 bulletList:{group:"block",content:"listItem+"},
 orderedList:{group:"block",content:"listItem+",attrs:{start:{default:1}}},
 listItem:{content:"paragraph block*"},
 text:{group:"inline"}
},marks:{strong:{}}});
const bold=rich.marks.strong.create();
const para=(v:string)=>rich.nodes.paragraph.create({textDirection:"rtl",textAlign:"right"},v?rich.text(v,[bold]):null);
const task=(v:string)=>rich.nodes.waveChecklistItem.create({done:false,shape:"diamond"},rich.text(v,[bold]));
const section=(nodes:any[])=>rich.nodes.waveFold.create({collapsed:false},nodes);
const initial=rich.nodes.doc.create(null,[section([task("first"),section([task("nested")])]),task("outside")]);
let current=EditorState.create({schema:rich,doc:initial,plugins:[history()]});
let writes=0,editable=true;
const mock={get isEditable(){return editable},isDestroyed:false,get state(){return current},view:{dispatch(tr:any){writes++;current=current.apply(tr);}}} as any;
const dispatch=(tr:any)=>{current=current.apply(tr);};
current=current.apply(current.tr.setSelection(TextSelection.create(current.doc,2)));
assert.equal(setAllFoldSections(mock,true),2);
assert.equal(writes,1);
assert.ok(current.selection instanceof NodeSelection);
assert.equal(current.selection.from,0);
assert.equal(current.doc.textContent,initial.textContent);
const folded=current.doc.toJSON();
assert.equal(undo(current,dispatch),true);
assert.deepEqual(current.doc.toJSON(),initial.toJSON(),"One actual Undo restores every fold");
assert.equal(redo(current,dispatch),true);
assert.deepEqual(current.doc.toJSON(),folded);
assert.deepEqual(selectedSectionTaskCounts(mock),{total:2,done:0,pending:2});
assert.equal(setSelectedSectionTasksDone(mock,true),2);
assert.equal(current.doc.child(0).child(0).attrs.done,true);
assert.equal(current.doc.child(1).attrs.done,false,"Selected collapsed section cannot change outside task");
assert.equal(setSelectedFoldSubsections(mock,false),1,"Selected collapsed header still targets its descendants");
assert.equal(current.doc.child(0).attrs.collapsed,true,"Parent keeps its state");
assert.equal(current.doc.child(0).child(1).attrs.collapsed,false);
assert.equal(current.doc.textContent,initial.textContent);
assert.equal(current.doc.check(),undefined);

current=EditorState.create({schema:rich,doc:initial,plugins:[history()]});
const prior=current.doc.toJSON(),before=writes;
assert.equal(setAllChecklistItems(mock,true),3);
assert.equal(writes,before+1);
assert.equal(setAllChecklistItems(mock,true),0);
const done=current.doc.toJSON();
assert.equal(undo(current,dispatch),true);
assert.deepEqual(current.doc.toJSON(),prior,"One Undo restores all task flags");
assert.equal(redo(current,dispatch),true);
assert.deepEqual(current.doc.toJSON(),done);
editable=false;
assert.equal(setAllFoldSections(mock,true),0);
assert.equal(setAllChecklistItems(mock,false),0);
editable=true;
for(const listName of ["bulletList","orderedList"]){
 const li=(v:string)=>rich.nodes.listItem.create(null,para(v));
 const list=rich.nodes[listName].create(listName==="orderedList"?{start:5}:null,[li("leftright"),li("keep")]);
 const listDoc=rich.nodes.doc.create(null,[list,rich.nodes.wavePageBreak.create(),para("outside")]);
 current=EditorState.create({schema:rich,doc:listDoc,plugins:[history()]});
 current=current.apply(current.tr.setSelection(TextSelection.create(current.doc,7)));
 const oldWrites=writes;
 assert.equal(continueSelectedListItem(mock),true);
 assert.equal(writes,oldWrites+1);
 assert.equal(current.doc.child(0).childCount,3);
 assert.equal(current.doc.child(0).child(0).textContent,"left");
 assert.equal(current.doc.child(0).child(1).textContent,"right");
 assert.equal(current.doc.child(0).child(1).firstChild?.attrs.textDirection,"rtl");
 assert.equal(current.doc.child(0).child(1).firstChild?.attrs.textAlign,"right");
 assert.equal(current.doc.child(0).child(1).firstChild?.firstChild?.marks[0].type.name,"strong");
 assert.equal(current.doc.child(0).child(2).textContent,"keep");
 assert.equal(current.doc.child(1).type.name,"wavePageBreak");
 if(listName==="orderedList")assert.equal(current.doc.child(0).attrs.start,5);
 const split=current.doc.toJSON();
 assert.equal(undo(current,dispatch),true);
 assert.deepEqual(current.doc.toJSON(),listDoc.toJSON(),"One actual Undo restores original list");
 assert.equal(redo(current,dispatch),true);
 assert.deepEqual(current.doc.toJSON(),split);
 current=current.apply(current.tr.setSelection(TextSelection.create(current.doc,4,5)));
 const unchanged=current.doc.toJSON();
 assert.equal(continueSelectedListItem(mock),false,"Do not delete selected text");
 assert.deepEqual(current.doc.toJSON(),unchanged);
 current=EditorState.create({schema:rich,doc:rich.nodes.doc.create(null,[rich.nodes[listName].create(null,[li("")]),para("outside")]),plugins:[history()]});
 current=current.apply(current.tr.setSelection(TextSelection.create(current.doc,3)));
 assert.equal(continueSelectedListItem(mock),true,"Empty final list item exits list");
 assert.equal(current.doc.firstChild?.type.name,"paragraph");
 assert.equal(current.doc.firstChild?.attrs.textDirection,"rtl");
 assert.equal(current.doc.lastChild?.textContent,"outside");
 assert.equal(current.doc.check(),undefined);
}
assert.ok(editor.includes("continueSelectedListItem(editor)"));
console.log("Real fold, checklist and ordinary list transactions; actual Undo/Redo and collapsed header selection passed");
