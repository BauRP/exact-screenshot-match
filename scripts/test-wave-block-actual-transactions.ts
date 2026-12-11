import {strict as assert} from "node:assert";
import {Schema} from "@tiptap/pm/model";
import {EditorState,TextSelection,NodeSelection} from "@tiptap/pm/state";
import {moveSelectedWaveBlock,nestSelectedWaveBlock,liftWaveBlock,selectedWaveBlockPos,duplicateSelectedWaveBlock,setSelectedCalloutKind,unwrapSelectedCallout,moveContainingWaveSection,duplicateContainingWaveSection,containingWaveSectionPos,moveWaveBlocksToSectionEdge,wrapSelectedWaveBlocks} from "../src/lib/wave-block-motion";
const schema=new Schema({
 nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"text*"},
 waveFold:{group:"block",content:"block+",attrs:{title:{default:"Section"},collapsed:{default:false}}},
 waveCallout:{group:"block",content:"block+",attrs:{kind:{default:"important"}}},
 wavePageBreak:{group:"block",atom:true},
 text:{group:"inline"}},marks:{}
});
const p=(t:string)=>schema.nodes.paragraph.create(null,schema.text(t));
const fold=schema.nodes.waveFold.create({title:"Folder"},[p("inside")]);
let state=EditorState.create({schema,doc:schema.nodes.doc.create(null,[p("first"),p("second"),fold,p("last")])});
const editor={isEditable:true,isDestroyed:false,get state(){return state;},
 view:{dispatch(tr:any){state=state.apply(tr);}}} as any;
function select(label:string){
 let at:number|undefined;
 state.doc.descendants((node,pos)=>{if(node.type.name==="paragraph"&&node.textContent===label)at=pos+1;});
 assert.notEqual(at,undefined,"missing paragraph "+label);
 state=state.apply(state.tr.setSelection(TextSelection.create(state.doc,at!)));
}
const top=()=>Array.from({length:state.doc.childCount},(_,i)=>state.doc.child(i).type.name==="paragraph"?state.doc.child(i).textContent:state.doc.child(i).type.name);
select("first");
assert.equal(moveSelectedWaveBlock(editor,"down"),true);
assert.deepEqual(top(),["second","first","waveFold","last"]);
select("first");
assert.equal(moveSelectedWaveBlock(editor,"up"),true);
assert.deepEqual(top(),["first","second","waveFold","last"]);
select("last");
assert.equal(nestSelectedWaveBlock(editor),true);
assert.deepEqual(top(),["first","second","waveFold"]);
assert.deepEqual(state.doc.lastChild!.content.content.map((n:any)=>n.textContent),["inside","last"]);
select("last");
assert.equal(typeof selectedWaveBlockPos(editor),"number");
assert.equal(liftWaveBlock(editor,()=>selectedWaveBlockPos(editor)),true);
assert.deepEqual(top(),["first","second","waveFold","last"]);
assert.equal(state.doc.child(2).textContent,"inside");
select("last");
assert.equal(duplicateSelectedWaveBlock(editor),true);
assert.deepEqual(top(),["first","second","waveFold","last","last"]);
const last=state.doc.content.size;
state=state.apply(state.tr.insert(last,schema.nodes.waveCallout.create({kind:"important"},[p("important text")])));
select("important text");
assert.equal(setSelectedCalloutKind(editor,"warning"),true);
assert.equal(state.doc.lastChild?.attrs.kind,"warning");
assert.equal(state.doc.lastChild?.textContent,"important text");
select("inside");
assert.equal(moveContainingWaveSection(editor,"up"),true);
assert.equal(state.doc.child(1).type.name,"waveFold");
assert.equal(state.doc.child(1).textContent,"inside");
select("inside");
assert.equal(duplicateContainingWaveSection(editor),true);
assert.equal(state.doc.child(1).type.name,"waveFold");
assert.equal(state.doc.child(2).type.name,"waveFold");
assert.equal(state.doc.child(1).textContent,state.doc.child(2).textContent);
assert.equal(state.doc.check(),undefined);

// Nested page divider remains nested: lifting it would silently create a page.
let marker=EditorState.create({schema,doc:schema.nodes.doc.create(null,[
 p("before-page"),schema.nodes.waveFold.create({title:"nested"},[
 p("section-first"),schema.nodes.wavePageBreak.create(),p("section-last")]),p("after-page")
])});
let markerEdits=0;
const markerEditor={isEditable:true,isDestroyed:false,get state(){return marker;},
 view:{dispatch(tr:any){markerEdits++;marker=marker.apply(tr);}}} as any;
let markerPos:number|undefined;
marker.doc.descendants((node,pos)=>{if(node.type.name==="wavePageBreak")markerPos=pos;});
assert.notEqual(markerPos,undefined);
const markerBefore=JSON.stringify(marker.doc.toJSON());
assert.equal(liftWaveBlock(markerEditor,()=>markerPos),false);
assert.equal(markerEdits,0);
assert.equal(JSON.stringify(marker.doc.toJSON()),markerBefore);
assert.equal(marker.doc.check(),undefined);

// Multi-callout text selections must not change only their first callout.
let callState=EditorState.create({schema,doc:schema.nodes.doc.create(null,[
 schema.nodes.waveCallout.create({kind:"important"},[p("first callout")]),
 schema.nodes.waveCallout.create({kind:"info"},[p("second callout")]),
 p("outside callout")
])});
let callEdits=0;
const callEditor={isEditable:true,isDestroyed:false,get state(){return callState;},
 view:{dispatch(tr:any){callEdits++;callState=callState.apply(tr);}}} as any;
const findCallText=(label:string):number=>{
 let found:number|undefined;
 callState.doc.descendants((node,pos)=>{if(node.type.name==="paragraph"&&node.textContent===label)found=pos+1;});
 assert.notEqual(found,undefined);return found!;
};
callState=callState.apply(callState.tr.setSelection(TextSelection.create(
 callState.doc,findCallText("first callout"),findCallText("second callout")+2)));
const callBefore=JSON.stringify(callState.doc.toJSON());
assert.equal(setSelectedCalloutKind(callEditor,"warning"),false);
assert.equal(callEdits,0);
assert.equal(JSON.stringify(callState.doc.toJSON()),callBefore);
callState=callState.apply(callState.tr.setSelection(TextSelection.create(
 callState.doc,findCallText("first callout"),findCallText("outside callout")+2)));
assert.equal(setSelectedCalloutKind(callEditor,"warning"),false);
assert.equal(callEdits,0);
callState=callState.apply(callState.tr.setSelection(TextSelection.create(
 callState.doc,findCallText("first callout")+2)));
assert.equal(setSelectedCalloutKind(callEditor,"warning"),true);
assert.equal(callEdits,1);
assert.equal(callState.doc.child(0).attrs.kind,"warning");
assert.equal(callState.doc.child(1).attrs.kind,"info");
assert.equal(callState.doc.check(),undefined);

// A moved section can already contain nested sections. Do not create depth 6.
const depthFold=(depth:number):any=>schema.nodes.waveFold.create({title:"depth "+depth},
 depth===1?[p("deep-leaf")]:[p("level "+depth),depthFold(depth-1)]);
const nesting=(depth:number)=>{
 let nested=EditorState.create({schema,doc:schema.nodes.doc.create(null,[
 depthFold(1),depthFold(depth),p("tail")
 ])});
 let edits=0;
 const edit={isEditable:true,isDestroyed:false,get state(){return nested;},
  view:{dispatch(tr:any){edits++;nested=nested.apply(tr);}}} as any;
 const at=nested.doc.child(0).nodeSize;
 nested=nested.apply(nested.tr.setSelection(NodeSelection.create(nested.doc,at)));
 return {edit,doc:()=>nested.doc,edits:()=>edits};
};
const tooDeep=nesting(5),savedDeep=JSON.stringify(tooDeep.doc().toJSON());
assert.equal(nestSelectedWaveBlock(tooDeep.edit),false);
assert.equal(tooDeep.edits(),0);
assert.equal(JSON.stringify(tooDeep.doc().toJSON()),savedDeep);
const allowed=nesting(4);
assert.equal(nestSelectedWaveBlock(allowed.edit),true);
assert.equal(allowed.edits(),1);
assert.equal(allowed.doc().child(0).type.name,"waveFold");
assert.equal(allowed.doc().child(0).child(1).type.name,"waveFold");
assert.equal(allowed.doc().check(),undefined);

// Section actions must never silently move/duplicate the first fold when
// the text selection spans two sibling folds or extends out to a paragraph.
let crossSection=EditorState.create({schema,doc:schema.nodes.doc.create(null,[
 p("start"),schema.nodes.waveFold.create({title:"First"},[p("first inner"),p("first other")]),
 schema.nodes.waveFold.create({title:"Second"},[p("second inner")]),p("end")
])});
let crossSectionEdits=0;
const crossSectionEditor={isEditable:true,isDestroyed:false,get state(){return crossSection;},
 view:{dispatch(tr:any){crossSectionEdits++;crossSection=crossSection.apply(tr);}}} as any;
const getSectionText=(label:string):number=>{
 let found:number|undefined;
 crossSection.doc.descendants((node,pos)=>{
  if(node.type.name==="paragraph"&&node.textContent===label)found=pos+1;
 });
 assert.notEqual(found,undefined,"missing text "+label);return found!;
};
const chooseSection=(a:string,b?:string)=>{
 crossSection=crossSection.apply(crossSection.tr.setSelection(TextSelection.create(
  crossSection.doc,getSectionText(a),b?getSectionText(b)+2:getSectionText(a))));
};
chooseSection("first inner","second inner");
const originalSection=JSON.stringify(crossSection.doc.toJSON());
assert.equal(containingWaveSectionPos(crossSectionEditor),undefined);
assert.equal(moveContainingWaveSection(crossSectionEditor,"up"),false);
assert.equal(duplicateContainingWaveSection(crossSectionEditor),false);
assert.equal(crossSectionEdits,0,"Cross-section commands must not dispatch");
assert.equal(JSON.stringify(crossSection.doc.toJSON()),originalSection);
chooseSection("first inner","end");
assert.equal(containingWaveSectionPos(crossSectionEditor),undefined);
assert.equal(moveContainingWaveSection(crossSectionEditor,"down"),false);
assert.equal(duplicateContainingWaveSection(crossSectionEditor),false);
assert.equal(crossSectionEdits,0);
assert.equal(JSON.stringify(crossSection.doc.toJSON()),originalSection);

// A selection across two paragraphs inside ONE section still legitimately
// moves its whole rich section as one undoable document transaction.
chooseSection("first inner","first other");
assert.equal(typeof containingWaveSectionPos(crossSectionEditor),"number");
assert.equal(moveContainingWaveSection(crossSectionEditor,"up"),true);
assert.equal(crossSectionEdits,1);
assert.equal(crossSection.doc.child(0).type.name,"waveFold");
assert.equal(crossSection.doc.child(0).attrs.title,"First");
assert.equal(crossSection.doc.child(0).child(0).textContent,"first inner");
assert.equal(crossSection.doc.child(0).child(1).textContent,"first other");
chooseSection("first inner","first other");
assert.equal(duplicateContainingWaveSection(crossSectionEditor),true);
assert.equal(crossSectionEdits,2);
assert.equal(crossSection.doc.child(1).type.name,"waveFold");
assert.equal(crossSection.doc.child(1).attrs.title,"First");
assert.equal(crossSection.doc.child(1).textContent,crossSection.doc.child(0).textContent);
assert.equal(crossSection.doc.check(),undefined);
console.log("Actual ProseMirror move, nesting, outdent and duplicate transactions passed");

const insideDoc=schema.nodes.doc.create(null,[
 schema.nodes.waveFold.create({title:"Inside"},[p("alpha"),p("beta"),p("gamma")]),
 schema.nodes.waveFold.create({title:"Outside"},[p("outside")])
]);
let insideState=EditorState.create({schema,doc:insideDoc}),insideWrites=0;
const insideEditor={isEditable:true,isDestroyed:false,get state(){return insideState;},
 view:{dispatch(tr:any){insideWrites++;insideState=insideState.apply(tr);}}} as any;
const insidePos=(label:string)=>{
 let at:number|undefined;
 insideState.doc.descendants((node,pos)=>{if(node.type.name==="paragraph"&&node.textContent===label)at=pos+1;});
 assert.notEqual(at,undefined);return at!;
};
const selectInside=(label:string,through?:string)=>{
 insideState=insideState.apply(insideState.tr.setSelection(TextSelection.create(
  insideState.doc,insidePos(label),through?insidePos(through)+2:insidePos(label))));
};
const insideChildren=()=>insideState.doc.child(0).content.content.map((n:any)=>n.textContent);
selectInside("beta");
assert.equal(moveWaveBlocksToSectionEdge(insideEditor,"start"),true);
assert.deepEqual(insideChildren(),["beta","alpha","gamma"]);
assert.equal(insideState.doc.child(0).child(0).type.name,"paragraph","Moving a block must not wrap it in a second section");
assert.equal(insideState.selection.$from.parent.textContent,"beta");
assert.equal(moveWaveBlocksToSectionEdge(insideEditor,"start"),false);
assert.equal(moveWaveBlocksToSectionEdge(insideEditor,"end"),true);
assert.deepEqual(insideChildren(),["alpha","gamma","beta"]);
selectInside("gamma","beta");
assert.equal(moveWaveBlocksToSectionEdge(insideEditor,"start"),true);
assert.deepEqual(insideChildren(),["gamma","beta","alpha"]);
const snap=JSON.stringify(insideState.doc.toJSON()),writes=insideWrites;
selectInside("gamma","outside");
assert.equal(moveWaveBlocksToSectionEdge(insideEditor,"end"),false);
assert.equal(insideWrites,writes);
assert.equal(JSON.stringify(insideState.doc.toJSON()),snap);
assert.equal(insideState.doc.child(1).textContent,"outside");
assert.equal(insideState.doc.check(),undefined);

state=EditorState.create({schema,doc:schema.nodes.doc.create(null,[p("first"),p("second"),p("tail")])});
const secondPos=state.doc.child(0).nodeSize;
state=state.apply(state.tr.setSelection(TextSelection.create(state.doc,1,secondPos+3)));
assert.equal(wrapSelectedWaveBlocks(editor,"callout","tip"),true);
assert.equal(state.doc.child(0).type.name,"waveCallout");
assert.equal(state.doc.child(0).attrs.kind,"tip");
assert.equal(state.doc.child(0).child(0).textContent,"first");
assert.equal(state.doc.child(0).child(1).textContent,"second");
assert.equal(state.selection.$from.parent.textContent,"first");
assert.equal(state.selection.$to.parent.textContent,"second");
assert.equal(state.doc.child(1).textContent,"tail");
assert.equal(state.doc.check(),undefined);

// Identical immutable callouts at separate positions are different targets.
const sameCallout=schema.nodes.waveCallout.create({kind:"info"},[p("same")]);
callState=EditorState.create({schema,doc:schema.nodes.doc.create(null,[sameCallout,sameCallout,p("keep")])});
callState=callState.apply(callState.tr.setSelection(TextSelection.create(callState.doc,2,sameCallout.nodeSize+3)));
assert.equal(setSelectedCalloutKind(callEditor,"warning"),false);
assert.equal(unwrapSelectedCallout(callEditor),false);
callState=callState.apply(callState.tr.setSelection(NodeSelection.create(callState.doc,0)));
assert.equal(setSelectedCalloutKind(callEditor,"tip"),true);
assert.equal(callState.doc.firstChild?.attrs.kind,"tip");
assert.ok(callState.selection instanceof NodeSelection);
assert.equal(setSelectedCalloutKind(callEditor,"invalid" as any),false);
assert.equal(unwrapSelectedCallout(callEditor),true);
assert.equal(callState.doc.child(0).type.name,"paragraph");
assert.equal(callState.doc.child(0).textContent,"same");
assert.equal(callState.doc.child(1).attrs.kind,"info");
assert.equal(callState.doc.child(2).textContent,"keep");
assert.equal(callState.doc.check(),undefined);


import {applySelectedCallout} from "../src/lib/wave-block-motion";
import {history,undo,redo} from "@tiptap/pm/history";
{
 const richSchema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"text*"},waveCallout:{group:"block",content:"block+",attrs:{kind:{default:"important"}}},waveFold:{group:"block",content:"block+",attrs:{collapsed:{default:false}}},wavePageBreak:{group:"block",atom:true},text:{group:"inline"}},marks:{strong:{}}});
 const strong=richSchema.marks.strong.create();
 const first=richSchema.nodes.paragraph.create(null,richSchema.text("first",[strong]));
 const second=richSchema.nodes.paragraph.create(null,richSchema.text("second"));
 const boundary=richSchema.nodes.wavePageBreak.create();
 const last=richSchema.nodes.paragraph.create(null,richSchema.text("outside"));
 const original=richSchema.nodes.doc.create(null,[first,second,boundary,last]);
 let s=EditorState.create({schema:richSchema,doc:original,selection:TextSelection.create(original,first.nodeSize+3,2),plugins:[history()]});
 const fake={isEditable:true,isDestroyed:false,get state(){return s;},view:{dispatch(tr:any){s=s.apply(tr);}}} as any;
 assert.equal(applySelectedCallout(fake,"tip"),true);
 assert.equal(s.doc.child(0).attrs.kind,"tip");
 assert.ok(s.doc.child(0).child(0).eq(first));assert.ok(s.doc.child(0).child(1).eq(second));
 assert.ok(s.doc.child(1).eq(boundary));assert.ok(s.doc.child(2).eq(last));
 assert.equal(s.selection.anchor,first.nodeSize+4);assert.equal(s.selection.head,3);
 assert.equal(applySelectedCallout(fake,"warning"),true);
 assert.equal(s.doc.child(0).attrs.kind,"warning");
 assert.equal(s.selection.anchor,first.nodeSize+4);assert.equal(s.selection.head,3);
 const changed=s.doc;
 assert.equal(applySelectedCallout(fake,"warning"),true);assert.equal(s.doc,changed);
 assert.equal(undo(s,tr=>{s=s.apply(tr);}),true);assert.equal(s.doc.child(0).attrs.kind,"tip");
 assert.equal(undo(s,tr=>{s=s.apply(tr);}),true);assert.ok(s.doc.eq(original));
 assert.equal(redo(s,tr=>{s=s.apply(tr);}),true);
 assert.ok(s.doc.child(0).child(0).eq(first));
 const cross=s.doc.child(0).nodeSize+s.doc.child(1).nodeSize+2;
 s=s.apply(s.tr.setSelection(TextSelection.create(s.doc,3,cross)));
 const unchanged=s.doc;
 assert.equal(applySelectedCallout(fake,"info"),false);assert.equal(s.doc,unchanged);
 const hidden=richSchema.nodes.doc.create(null,[richSchema.nodes.waveFold.create({collapsed:true},[first])]);
 s=EditorState.create({schema:richSchema,doc:hidden,selection:TextSelection.create(hidden,2,4)});
 assert.equal(applySelectedCallout(fake,"info"),false);assert.equal(s.doc,hidden);
}


// Existing information-box action inside a quotation, preserving the
// quotation, unselected siblings, rich text and reverse selection.
{
 const schema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"text*"},blockquote:{group:"block",content:"block+"},waveCallout:{group:"block",content:"block+",attrs:{kind:{default:"important"}}},waveFold:{group:"block",content:"block+",attrs:{collapsed:{default:false}}},wavePageBreak:{group:"block",atom:true},text:{group:"inline"}},marks:{strong:{}}});
 const p=(text:string)=>schema.nodes.paragraph.create(null,schema.text(text,[schema.marks.strong.create()]));
 const first=p("before"),middle=p("selected"),last=p("after");
 const quote=schema.nodes.blockquote.create(null,[first,middle,last]);
 const original=schema.nodes.doc.create(null,[quote,p("outside")]);
 const start=2+first.nodeSize;
 let s=EditorState.create({schema,doc:original,selection:TextSelection.create(original,start+6,start+1),plugins:[history()]});
 const fake={isEditable:true,isDestroyed:false,get state(){return s;},view:{dispatch(tr:any){s=s.apply(tr);}}} as any;
 assert.equal(applySelectedCallout(fake,"tip"),true);
 const wrapped=s.doc.child(0);
 assert.equal(wrapped.type.name,"blockquote");assert.ok(wrapped.child(0).eq(first));
 assert.equal(wrapped.child(1).type.name,"waveCallout");assert.equal(wrapped.child(1).attrs.kind,"tip");
 assert.ok(wrapped.child(1).firstChild!.eq(middle));assert.ok(wrapped.child(2).eq(last));
 assert.equal(s.selection.anchor,start+7);assert.equal(s.selection.head,start+2);
 assert.equal(s.doc.textContent,original.textContent);s.doc.check();
 assert.equal(unwrapSelectedCallout(fake),true);assert.ok(s.doc.eq(original));
 assert.equal(undo(s,tr=>{s=s.apply(tr);}),true);assert.equal(s.doc.child(0).child(1).type.name,"waveCallout");
 assert.equal(undo(s,tr=>{s=s.apply(tr);}),true);assert.ok(s.doc.eq(original));
}

{
 const schema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"text*"},waveCallout:{group:"block",content:"block+",attrs:{kind:{default:"important"}}},text:{}}});
 const doc=schema.nodes.doc.create(null,[schema.nodes.waveCallout.create({kind:"tip"},[schema.nodes.paragraph.create(null,schema.text("keep"))])]);
 let state=EditorState.create({schema,doc,selection:TextSelection.create(doc,3)});
 let dispatches=0;
 const fake={isEditable:true,isDestroyed:false,get state(){return state;},view:{dispatch(tr:any){dispatches++;state=state.apply(tr);}}} as any;
 assert.equal(setSelectedCalloutKind(fake,"tip"),true);
 assert.equal(dispatches,0);
 assert.equal(state.doc,doc);
}

{
 const schema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"text*"},blockquote:{group:"block",content:"block+"},waveCallout:{group:"block",content:"block+",attrs:{kind:{default:"important"}}},waveFold:{group:"block",content:"block+",attrs:{collapsed:{default:false}}},text:{}}});
 const p=(text:string)=>schema.nodes.paragraph.create(null,schema.text(text));
 const callout=schema.nodes.waveCallout.create({kind:"tip"},[p("inside")]);
 const quote=schema.nodes.blockquote.create(null,[p("before"),callout,p("after")]);
 const doc=schema.nodes.doc.create(null,[quote,p("outside")]);
 let state=EditorState.create({schema,doc,selection:NodeSelection.create(doc,0)});
 let writes=0;
 const fake={isEditable:true,isDestroyed:false,get state(){return state;},view:{dispatch(tr:any){writes++;state=state.apply(tr);}}} as any;
 assert.equal(wrapSelectedWaveBlocks(fake,"callout","warning"),false);
 assert.equal(writes,0);assert.equal(state.doc,doc);
}

 // Choosing an information style from the insert menu with a caret in
 // an existing box changes that box; an ordinary caret must not wrap text.
 {
  const schema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"text*"},waveCallout:{group:"block",content:"block+",attrs:{kind:{default:"important"}}},text:{}}});
  const p=schema.nodes.paragraph.create(null,schema.text("keep"));
  const doc=schema.nodes.doc.create(null,[schema.nodes.waveCallout.create({kind:"tip"},[p]),p]);
  let state=EditorState.create({schema,doc,selection:TextSelection.create(doc,3),plugins:[history()]});
  const view={composing:false,dispatch(tr:any){state=state.apply(tr);}};
  const fake={isEditable:true,isDestroyed:false,get state(){return state;},view} as any;
  assert.equal(applySelectedCallout(fake,"info"),true);
  assert.equal(state.doc.childCount,2);assert.equal(state.doc.child(0).attrs.kind,"info");
  assert.ok(state.doc.child(0).firstChild!.eq(p));assert.equal(state.selection.from,3);
  view.composing=true;assert.equal(applySelectedCallout(fake,"warning"),false);assert.equal(unwrapSelectedCallout(fake),false);
  view.composing=false;assert.equal(undo(state,tr=>{state=state.apply(tr);}),true);assert.ok(state.doc.eq(doc));
  state=state.apply(state.tr.setSelection(TextSelection.create(state.doc,doc.child(0).nodeSize+1)));
  assert.equal(applySelectedCallout(fake,"warning"),false);assert.ok(state.doc.eq(doc));
 }

 // A selection ending at the first caret of the next quoted paragraph
 // wraps only the selected paragraph, in either selection direction.
 {
  const schema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"text*"},blockquote:{group:"block",content:"block+"},waveCallout:{group:"block",content:"block+",attrs:{kind:{default:"important"}}},text:{group:"inline"}},marks:{strong:{}}});
  const p=(text:string)=>schema.nodes.paragraph.create(null,schema.text(text,[schema.marks.strong.create()]));
  const first=p("selected"),last=p("untouched");
  const doc=schema.nodes.doc.create(null,[schema.nodes.blockquote.create(null,[first,last])]);
  for(const reverse of [false,true]){
   const start=2,end=2+first.nodeSize;
   let s=EditorState.create({schema,doc,selection:TextSelection.create(doc,reverse?end:start,reverse?start:end),plugins:[history()]});
   const fake={isEditable:true,isDestroyed:false,get state(){return s;},view:{dispatch(tr:any){s=s.apply(tr);}}} as any;
   assert.equal(applySelectedCallout(fake,"tip"),true);
   const q=s.doc.firstChild!;
   assert.equal(q.childCount,2);assert.equal(q.firstChild!.type.name,"waveCallout");
   assert.ok(q.firstChild!.firstChild!.eq(first));assert.ok(q.lastChild!.eq(last));
   assert.equal(s.selection.$from.parent.textContent,"selected");assert.equal(s.selection.$to.parent.textContent,"selected");
   assert.equal(s.selection.anchor>s.selection.head,reverse);
   assert.equal(s.doc.textBetween(s.selection.from,s.selection.to),"selected");
   assert.ok(undo(s,tr=>{s=s.apply(tr);}));assert.ok(s.doc.eq(doc));
  }
 }

import {selectedWaveTextStyle} from "../src/lib/wave-format-selection";
{
 const colorSchema=new Schema({nodes:{doc:{content:"paragraph+"},paragraph:{content:"text*"},text:{}},marks:{textStyle:{attrs:{color:{default:null}}}}});
 const colored=(value:string,color:string)=>colorSchema.text(value,[colorSchema.marks.textStyle.create({color})]);
 const paragraph=(colors:string[])=>colorSchema.nodes.paragraph.create(null,colors.map((color,i)=>colored(String(i),color)));
 for(const [colors,expected] of [[["#ff0000","rgb(255 0 0)","red"],"#ff0000"],[["#ff0000","red","#0000ff"],null],[["#f00","rgba(255,0,0,.5)"],null]] as const){
  const doc=colorSchema.nodes.doc.create(null,[paragraph([...colors])]);
  const state=EditorState.create({schema:colorSchema,doc,selection:TextSelection.create(doc,1,1+colors.length)});
  assert.equal(selectedWaveTextStyle(state,"#000").color,expected);
 }
}
