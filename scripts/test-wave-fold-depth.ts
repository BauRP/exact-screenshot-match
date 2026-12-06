import {strict as assert} from "node:assert";
import {Schema} from "@tiptap/pm/model";
import {EditorState,TextSelection,NodeSelection} from "@tiptap/pm/state";
import {setFoldSectionsToDepth,setCurrentPageFoldSections,setSelectedFoldSubsections,appendLiveFoldChild,setLiveFoldAttributes,setAllFoldSections,selectLiveFold,setSelectedFoldBranch,canInsertWaveFold} from "../src/lib/wave-section-batch";
import {topLevelPageRanges} from "../src/lib/wave-page-actions";
const schema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"text*"},waveFold:{group:"block",content:"block+",attrs:{collapsed:{default:false}}},wavePageBreak:{group:"block",atom:true},text:{group:"inline"}},marks:{}});
const p=(v:string)=>schema.nodes.paragraph.create(null,schema.text(v));
const fold=(content:any[])=>schema.nodes.waveFold.create({collapsed:false},content);
let state=EditorState.create({schema,doc:schema.nodes.doc.create(null,[fold([p("one"),fold([p("two"),fold([p("three")])])])])});
const editor={isEditable:true,isDestroyed:false,get state(){return state},view:{dispatch(tr:any){state=state.apply(tr)}}} as any;
assert.equal(setFoldSectionsToDepth(editor,1),2);
assert.equal(state.doc.firstChild?.attrs.collapsed,false);
assert.equal(state.doc.firstChild?.child(1).attrs.collapsed,true);
assert.equal(state.doc.textContent,"onetwothree");
assert.equal(setFoldSectionsToDepth(editor,2),1);
assert.equal(state.doc.firstChild?.child(1).attrs.collapsed,false);
assert.equal(state.doc.firstChild?.child(1).child(1).attrs.collapsed,true);
assert.equal(setFoldSectionsToDepth(editor,3),1);
console.log("Fold depth controls retain all nested contents");

const pagesDoc=schema.nodes.doc.create(null,[p("first"),
 schema.nodes.wavePageBreak.create(),fold([p("second"),fold([p("inner")])]),
 schema.nodes.wavePageBreak.create(),fold([p("third")])]);
let pageState=EditorState.create({schema,doc:pagesDoc});
let edits=0;
const pageEditor={isEditable:true,isDestroyed:false,get state(){return pageState;},
 view:{dispatch(tr:any){edits++;pageState=pageState.apply(tr);}}} as any;
const ranges=topLevelPageRanges(pageState.doc);
pageState=pageState.apply(pageState.tr.setSelection(TextSelection.create(pageState.doc,ranges[1].bodyStart+2)));
assert.equal(setCurrentPageFoldSections(pageEditor,true),2);
assert.equal(edits,1);
assert.equal(pageState.doc.child(2).attrs.collapsed,true);
assert.ok(pageState.selection instanceof NodeSelection,"Caret moves out of collapsed content");
assert.equal(pageState.doc.child(2).child(1).attrs.collapsed,true);
assert.equal(pageState.doc.child(4).attrs.collapsed,false,"Other pages must stay visible");
assert.equal(setCurrentPageFoldSections(pageEditor,false),2);
assert.equal(pageState.doc.child(4).attrs.collapsed,false);
pageState=pageState.apply(pageState.tr.setSelection(TextSelection.create(pageState.doc,
 ranges[1].bodyStart+2,ranges[2].bodyStart+2)));
assert.equal(setCurrentPageFoldSections(pageEditor,true),0,"Never alter partial cross-page selections");
assert.equal(edits,2);

const branchDoc=schema.nodes.doc.create(null,[
 fold([p("parent"),fold([p("child"),fold([p("grandchild")])])]),
 fold([p("other"),fold([p("other child")])])
]);
let branchState=EditorState.create({schema,doc:branchDoc}),branchWrites=0;
const branchEditor={isEditable:true,isDestroyed:false,get state(){return branchState;},
 view:{dispatch(tr:any){branchWrites++;branchState=branchState.apply(tr);}}} as any;
const branchPos=(label:string)=>{
 let at:number|undefined;
 branchState.doc.descendants((node,pos)=>{if(node.type.name==="paragraph"&&node.textContent===label)at=pos+1;});
 assert.notEqual(at,undefined);return at!;
};
branchState=branchState.apply(branchState.tr.setSelection(TextSelection.create(branchState.doc,branchPos("parent"))));
assert.equal(setSelectedFoldSubsections(branchEditor,true),2);
assert.equal(branchWrites,1);
assert.equal(branchState.doc.child(0).attrs.collapsed,false);
assert.equal(branchState.doc.child(0).child(1).attrs.collapsed,true);
assert.equal(branchState.doc.child(0).child(1).child(1).attrs.collapsed,true);
assert.equal(branchState.doc.child(1).child(1).attrs.collapsed,false,"Sibling unchanged");
assert.equal(setSelectedFoldSubsections(branchEditor,false),2);
assert.equal(branchWrites,2);
branchState=branchState.apply(branchState.tr.setSelection(TextSelection.create(
 branchState.doc,branchPos("parent"),branchPos("other child"))));
assert.equal(setSelectedFoldSubsections(branchEditor,true),0,"Cross-branch selection rejected");
assert.equal(branchWrites,2);
assert.equal(branchState.doc.check(),undefined);

branchState=EditorState.create({schema,doc:schema.nodes.doc.create(null,[schema.nodes.waveFold.create({collapsed:true},[p("saved")])])});
const original=branchState.doc.child(0),beforeAppend=branchWrites;
assert.equal(appendLiveFoldChild(branchEditor,0,original),true);
assert.equal(branchWrites,beforeAppend+1,"Creation plus expansion is one Undo transaction");
assert.equal(branchState.doc.child(0).attrs.collapsed,false);
assert.equal(branchState.doc.child(0).child(0).textContent,"saved");
assert.equal(branchState.doc.child(0).child(1).type.name,"waveFold");
assert.equal(branchState.selection.$from.parent.type.name,"paragraph");
assert.equal(branchState.selection.$from.parentOffset,0);
assert.equal(appendLiveFoldChild(branchEditor,0,original),false,"Stale NodeView cannot edit a replacement");
assert.equal(setLiveFoldAttributes(branchEditor,0,original,{collapsed:true}),false);
assert.equal(setAllFoldSections(branchEditor,true),2);
assert.ok(branchState.selection instanceof NodeSelection);
assert.equal(branchState.selection.from,0);
assert.equal(branchState.doc.textContent,"saved");
assert.equal(branchState.doc.check(),undefined);
let deep=fold([p("deep")]);for(let i=0;i<4;i++)deep=fold([deep]);
branchState=EditorState.create({schema,doc:schema.nodes.doc.create(null,[deep])});
let deepest=-1;
branchState.doc.descendants((node,pos)=>{if(node.type.name==="waveFold")deepest=pos;});
assert.equal(appendLiveFoldChild(branchEditor,deepest,branchState.doc.nodeAt(deepest)!),false);
assert.equal(setFoldSectionsToDepth(branchEditor,4),1);
assert.equal(setFoldSectionsToDepth(branchEditor,5),1);

branchState=EditorState.create({schema,doc:schema.nodes.doc.create(null,[p("outside"),fold([p("selectable"),fold([p("child")])])])});
const selectedAt=branchState.doc.child(0).nodeSize,live=branchState.doc.nodeAt(selectedAt)!;
const beforeSelection=branchState.doc.toJSON(),beforeSelect=branchWrites;
assert.equal(selectLiveFold(branchEditor,selectedAt,live),true);
assert.ok(branchState.selection instanceof NodeSelection);
assert.equal(branchState.selection.from,selectedAt);
assert.deepEqual(branchState.doc.toJSON(),beforeSelection);
assert.equal(branchWrites,beforeSelect+1);
assert.equal(selectLiveFold(branchEditor,selectedAt,live),true);
assert.equal(branchWrites,beforeSelect+1,"Selecting the same header is a no-op");
assert.equal(selectLiveFold(branchEditor,0,live),false,"Stale or wrong node rejected");
assert.equal(setSelectedFoldSubsections(branchEditor,true),1);
assert.equal(branchState.doc.child(1).attrs.collapsed,false);
assert.equal(branchState.doc.child(1).child(1).attrs.collapsed,true);

const wholeBranch=fold([p("root"),fold([p("child"),fold([p("leaf")])])]);
branchState=EditorState.create({schema,doc:schema.nodes.doc.create(null,[wholeBranch,fold([p("unrelated")])])});
assert.equal(selectLiveFold(branchEditor,0,branchState.doc.child(0)),true);
const branchBefore=branchWrites;
assert.equal(setSelectedFoldBranch(branchEditor,true),3);
assert.equal(branchWrites,branchBefore+1);
assert.equal(branchState.doc.child(0).attrs.collapsed,true);
assert.equal(branchState.doc.child(0).child(1).child(1).attrs.collapsed,true);
assert.equal(branchState.doc.child(1).attrs.collapsed,false);
assert.equal(setSelectedFoldBranch(branchEditor,true),0);
assert.equal(setSelectedFoldBranch(branchEditor,false),3);
assert.equal(branchState.doc.child(0).attrs.collapsed,false);
assert.equal(branchState.doc.child(0).child(1).child(1).attrs.collapsed,false);
assert.equal(branchState.doc.textContent,"rootchildleafunrelated");
assert.equal(branchState.doc.check(),undefined);

 // Single and paired insertion enforce the same maximum nesting depth.
 for(let depth=0;depth<=5;depth++){
  let block=p("insert here");
  for(let i=0;i<depth;i++)block=fold([block]);
  const doc=schema.nodes.doc.create(null,[block]);
  const selection=TextSelection.create(doc,depth+1);
  assert.equal(canInsertWaveFold(selection,1),depth<5);
  assert.equal(canInsertWaveFold(selection,2),depth<4);
 }
 // A delayed event from a child hidden by its parent cannot mutate it.
 const hiddenChild=fold([p("hidden")]);
 const closedParent=schema.nodes.waveFold.create({collapsed:true},[hiddenChild]);
 branchState=EditorState.create({schema,doc:schema.nodes.doc.create(null,[closedParent])});
 const hidden=branchState.doc.nodeAt(1)!;
 const beforeHidden=branchWrites;
 assert.equal(setLiveFoldAttributes(branchEditor,1,hidden,{collapsed:true}),false);
 assert.equal(appendLiveFoldChild(branchEditor,1,hidden),false);
 assert.equal(canInsertWaveFold(TextSelection.create(branchState.doc,3),1),false);
 assert.equal(branchWrites,beforeHidden);
 assert.ok(branchState.doc.firstChild!.eq(closedParent));
 const around=schema.nodes.doc.create(null,[p("before"),closedParent,p("after")]);
 assert.equal(canInsertWaveFold(TextSelection.create(around,1,around.content.size-1),1),false);
 // The visible header can still be opened normally.
 assert.equal(setLiveFoldAttributes(branchEditor,0,branchState.doc.firstChild!,{collapsed:false}),true);
 assert.equal(canInsertWaveFold(TextSelection.create(branchState.doc,3),2),true);
 assert.equal(appendLiveFoldChild(branchEditor,1,branchState.doc.nodeAt(1)!),true);
 branchState.doc.check();
