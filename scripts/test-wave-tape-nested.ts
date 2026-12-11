import {strict as assert} from "node:assert";
import {readableText,noteMatchesSearch,concealTapeHtml} from "../src/lib/note-search";
import {closeRevealedTape} from "../src/lib/wave-blocks";
import {readFileSync} from "node:fs";
const html='<p>Открыто <span data-wave-tape="true">секрет <span class="x">вложенный</span> конец</span> безопасно</p>';
const cleaned=readableText(html);
assert.ok(cleaned.includes("Открыто")&&cleaned.includes("безопасно"));
for(const phrase of ["секрет","вложенный","конец"])assert.ok(!cleaned.includes(phrase),phrase);
assert.ok(!concealTapeHtml(html).includes("вложенный"));
const note={id:"x",title:"Обычная",body:html,createdAt:1,updatedAt:1};
assert.equal(noteMatchesSearch(note,"вложенный"),false);
assert.equal(noteMatchesSearch(note,"безопасно"),true);
console.log("Nested hidden Tape text protected");

const quotedHtml='<p>Open <span title="the > sign" data-wave-tape="true">INVISIBLE-ANSWER <span title="x > y">SECRET</span> LAST</span> safe</p>';
const quotedClean=readableText(quotedHtml);
for(const text of ["INVISIBLE-ANSWER","SECRET","LAST"])
 assert.ok(!quotedClean.includes(text),"Quoted > inside a span attribute must not reveal Tape");
assert.ok(quotedClean.includes("Open")&&quotedClean.includes("safe"));
assert.equal(noteMatchesSearch({...note,body:quotedHtml},"INVISIBLE-ANSWER"),false);
assert.equal(noteMatchesSearch({...note,body:quotedHtml},"safe"),true);
const singleQuote='<span title=\'foo > bar\' data-wave-tape="true">PRIVATE-NOTE</span>';
assert.equal(noteMatchesSearch({...note,body:singleQuote},"PRIVATE-NOTE"),false);

let removed=0,queries=0;
const marks=Array.from({length:3},()=>({classList:{remove(s:string){assert.equal(s,"wave-tape-open");removed++;}}}));
const mock={isDestroyed:false,view:{dom:{querySelectorAll(s:string){
 assert.equal(s,"[data-wave-tape].wave-tape-open");return ++queries===1?marks:[];
}}}} as any;
assert.equal(closeRevealedTape(mock),3);
assert.equal(removed,3);
assert.equal(closeRevealedTape(mock),0);
assert.equal(closeRevealedTape({...mock,isDestroyed:true}),0);
assert.equal(queries,2);
const toolbar=readFileSync("src/routes/editor.$id.tsx","utf8");
assert.ok(toolbar.includes("closeRevealedTape(editor)"));

import {Schema} from "@tiptap/pm/model";
import {tapeAnswerRange} from "../src/lib/wave-blocks";
{
 const schema=new Schema({nodes:{doc:{content:"paragraph+"},paragraph:{content:"text*"},text:{}},marks:{waveTape:{},strong:{},link:{attrs:{href:{}}}}});
 const mark=schema.marks.waveTape.create(),bold=schema.marks.strong.create(),link=schema.marks.link.create({href:"https://example.org/"});
 const first=schema.nodes.paragraph.create(null,[
  schema.text("a ",[mark]),schema.text("bold",[mark,bold]),schema.text(" link",[mark,link]),schema.text(" gap "),schema.text("other",[mark])
 ]);
 const second=schema.nodes.paragraph.create(null,schema.text("next",[mark]));
 const doc=schema.nodes.doc.create(null,[first,second]);
 assert.deepEqual(tapeAnswerRange(doc,1),{from:1,to:12,block:0});
 assert.deepEqual(tapeAnswerRange(doc,5),{from:1,to:12,block:0});
 assert.deepEqual(tapeAnswerRange(doc,11),{from:1,to:12,block:0});
 assert.equal(tapeAnswerRange(doc,12),null);
 assert.deepEqual(tapeAnswerRange(doc,17),{from:17,to:22,block:0});
 assert.deepEqual(tapeAnswerRange(doc,first.nodeSize+1),{from:first.nodeSize+1,to:first.nodeSize+5,block:first.nodeSize});
 assert.equal(tapeAnswerRange(doc,0),null);
 assert.equal(tapeAnswerRange(doc,NaN),null);
}
const tapeSource=readFileSync("src/lib/wave-blocks.ts","utf8");
assert.ok(tapeSource.includes('owner.addEventListener("visibilitychange",hide)'));
assert.ok(tapeSource.includes('owner.removeEventListener("visibilitychange",hide)'));
assert.ok(tapeSource.includes("from>=range.from&&to<=range.to&&to>from"));

{
 const schema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"text*"},waveFold:{group:"block",content:"block+",attrs:{collapsed:{default:false}}},text:{}},marks:{waveTape:{}}});
 const p=schema.nodes.paragraph.create(null,schema.text("answer",[schema.marks.waveTape.create()]));
 for(const collapsed of [true,false]){
  const doc=schema.nodes.doc.create(null,[schema.nodes.waveFold.create({collapsed},[p])]);
  assert.deepEqual(tapeAnswerRange(doc,3),collapsed?null:{from:2,to:8,block:1});
 }
}
assert.ok(tapeSource.includes("if(tape.closest('[data-collapsed=\"true\"]'))return true;"));

import {removeSelectedTape} from "../src/lib/wave-blocks";
import {EditorState,TextSelection} from "@tiptap/pm/state";
import {history,undo} from "@tiptap/pm/history";
{
 const schema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"text*"},waveFold:{group:"block",content:"block+",attrs:{collapsed:{default:false}}},text:{}},marks:{waveTape:{},strong:{}}});
 const tape=schema.marks.waveTape.create(),bold=schema.marks.strong.create();
 const p=schema.nodes.paragraph.create(null,[schema.text("answer",[tape,bold]),schema.text(" gap "),schema.text("other",[tape])]);
 const original=schema.nodes.doc.create(null,[p,p]);
 let state=EditorState.create({schema,doc:original,selection:TextSelection.create(original,3),plugins:[history()]});
 const fake={isEditable:true,isDestroyed:false,get state(){return state;},view:{dispatch(tr:any){state=state.apply(tr);}}} as any;
 assert.equal(removeSelectedTape(fake),true);
 assert.equal(state.doc.firstChild!.firstChild!.marks[0].type.name,"strong");
 assert.ok(state.doc.firstChild!.lastChild!.marks.some(mark=>mark.type.name==="waveTape"));
 assert.ok(state.doc.lastChild!.eq(p));assert.equal(state.doc.textContent,original.textContent);
 assert.equal(undo(state,tr=>{state=state.apply(tr);}),true);assert.ok(state.doc.eq(original));
 state=state.apply(state.tr.setSelection(TextSelection.create(state.doc,2,p.nodeSize+2)));
 assert.equal(removeSelectedTape(fake),false);
 const hidden=schema.nodes.doc.create(null,[schema.nodes.waveFold.create({collapsed:true},p)]);
 state=EditorState.create({schema,doc:hidden,selection:TextSelection.create(hidden,3)});
 assert.equal(removeSelectedTape(fake),false);assert.equal(state.doc,hidden);
}
assert.ok(toolbar.includes("removeSelectedTape(editor)"));

import {hideSelectedTape} from "../src/lib/wave-blocks";
{
 const schema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"text*"},waveFold:{group:"block",content:"block+",attrs:{collapsed:{default:false}}},text:{}},marks:{waveTape:{},strong:{}}});
 const p=(text:string)=>schema.nodes.paragraph.create(null,schema.text(text,[schema.marks.strong.create()]));
 const first=p("first"),last=p("last");
 const fold=schema.nodes.waveFold.create({collapsed:true},p("private"));
 const original=schema.nodes.doc.create(null,[first,fold,last]);
 let state=EditorState.create({schema,doc:original,selection:TextSelection.create(original,2,first.nodeSize+fold.nodeSize+2),plugins:[history()]});
 const fake={isEditable:true,isDestroyed:false,get state(){return state;},view:{dispatch(tr:any){state=state.apply(tr);}}} as any;
 assert.equal(hideSelectedTape(fake),false);assert.equal(state.doc,original);
 state=state.apply(state.tr.setSelection(TextSelection.create(state.doc,4,2)));
 assert.equal(hideSelectedTape(fake),true);
 assert.ok(state.doc.rangeHasMark(2,4,schema.marks.waveTape));
 assert.ok(state.doc.rangeHasMark(2,4,schema.marks.strong));
 assert.equal(state.selection.anchor,4);assert.equal(state.selection.head,2);
 assert.ok(state.doc.child(1).eq(fold));assert.ok(state.doc.child(2).eq(last));
 assert.equal(undo(state,tr=>{state=state.apply(tr);}),true);assert.ok(state.doc.eq(original));
}
assert.ok(toolbar.includes("hideSelectedTape(editor)"));
assert.ok(tapeSource.includes("current.state.doc===previous.doc"));

{
 const schema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"inline*"},hardBreak:{inline:true,group:"inline"},token:{inline:true,group:"inline",atom:true},text:{group:"inline"}},marks:{waveTape:{},strong:{},code:{excludes:"_"}}});
 const strong=schema.marks.strong.create(),code=schema.marks.code.create();
 for(const middle of [schema.text("code",[code]),schema.nodes.token.create()]){
  const p=schema.nodes.paragraph.create(null,[schema.text("a",[strong]),middle,schema.text("b")]);
  const doc=schema.nodes.doc.create(null,p);
  let state=EditorState.create({schema,doc,selection:TextSelection.create(doc,1,p.nodeSize-1)});
  let writes=0;
  const fake={isEditable:true,isDestroyed:false,get state(){return state;},view:{composing:false,dispatch(tr:any){writes++;state=state.apply(tr);}}} as any;
  assert.equal(hideSelectedTape(fake),false);assert.equal(writes,0);assert.equal(state.doc,doc);
 }
 const p=schema.nodes.paragraph.create(null,[schema.text("a",[strong]),schema.nodes.hardBreak.create(),schema.text("b")]);
 const doc=schema.nodes.doc.create(null,p);
 let state=EditorState.create({schema,doc,selection:TextSelection.create(doc,1,4),plugins:[history()]});
 let writes=0;
 const fake={isEditable:true,isDestroyed:false,get state(){return state;},view:{composing:false,dispatch(tr:any){writes++;state=state.apply(tr);}}} as any;
 assert.equal(hideSelectedTape(fake),true);assert.equal(writes,1);
 assert.ok(state.doc.firstChild!.firstChild!.marks.some(mark=>mark.eq(strong)));
 assert.equal(state.doc.firstChild!.child(1).type.name,"hardBreak");
 assert.equal(state.doc.firstChild!.child(1).marks.length,0);
 assert.ok(state.doc.firstChild!.lastChild!.marks.some(mark=>mark.type.name==="waveTape"));
 assert.equal(hideSelectedTape(fake),true);assert.equal(writes,1);
 assert.equal(undo(state,tr=>{state=state.apply(tr);}),true);assert.ok(state.doc.eq(doc));
}

assert.ok(tapeSource.includes("closeRevealedTape({isDestroyed:false,view:current})"));
assert.ok(tapeSource.includes("if(view.dom.ownerDocument.hidden)return true;"));

 import {tapeRevealGroup} from "../src/lib/wave-blocks";
 {
  const schema=new Schema({nodes:{doc:{content:"paragraph+"},paragraph:{content:"text*"},text:{}},marks:{waveTape:{},strong:{}}});
  const tape=schema.marks.waveTape.create(),bold=schema.marks.strong.create();
  const doc=schema.nodes.doc.create(null,schema.nodes.paragraph.create(null,[schema.text("ab",[tape]),schema.text("cd",[tape,bold]),schema.text(" gap "),schema.text("other",[tape])]));
  const span=(from:number,to:number)=>({from,to,childNodes:[{}]}) as unknown as Element;
  const first=span(1,3),second=span(3,5),other=span(10,15),stale=span(1,3);
  const view={state:{doc},nodeDOM:()=>({nodeType:1,querySelectorAll:()=>[first,second,other]}) as unknown as Node,
   posAtDOM:(node:Node,offset:number)=>{const part=node as unknown as {from:number;to:number};return offset?part.to:part.from;}};
  assert.deepEqual(tapeRevealGroup(view,first),[first,second]);
  assert.deepEqual(tapeRevealGroup(view,second),[first,second]);
  assert.deepEqual(tapeRevealGroup(view,other),[other]);
  assert.equal(tapeRevealGroup(view,stale),null);
  assert.equal(tapeRevealGroup({...view,posAtDOM:()=>{throw Error("stale");}},first),null);
  assert.equal(tapeRevealGroup({...view,nodeDOM:()=>null},first),null);
 }

 {
  const schema=new Schema({nodes:{doc:{content:"paragraph+"},paragraph:{content:"text*"},text:{}},marks:{waveTape:{}}});
  const doc=schema.nodes.doc.create(null,schema.nodes.paragraph.create(null,schema.text("A"+String.fromCodePoint(0x1F600)+"B")));
  let state=EditorState.create({schema,doc,selection:TextSelection.create(doc,2,3)});
  const fake={isEditable:true,isDestroyed:false,get state(){return state;},view:{composing:false,dispatch(tr:any){state=state.apply(tr);}}} as any;
  assert.equal(hideSelectedTape(fake),false);assert.equal(state.doc,doc);
  state=state.apply(state.tr.setSelection(TextSelection.create(doc,2,4)));
  assert.equal(hideSelectedTape(fake),true);
  const hidden=state.doc;
  state=state.apply(state.tr.setSelection(TextSelection.create(hidden,2,3)));
  assert.equal(removeSelectedTape(fake),false);assert.equal(state.doc,hidden);
  state=state.apply(state.tr.setSelection(TextSelection.create(hidden,2,4)));
  assert.equal(removeSelectedTape(fake),true);assert.ok(state.doc.eq(doc));
 }
 {
  const schema=new Schema({nodes:{doc:{content:"paragraph+"},paragraph:{content:"text*"},text:{}},marks:{waveTape:{}}});
  const doc=schema.nodes.doc.create(null,schema.nodes.paragraph.create(null,schema.text("abcd",[schema.marks.waveTape.create()])));
  const span=(from:number,to:number)=>({from,to,childNodes:[{}]}) as unknown as Element;
  const first=span(1,3),second=span(3,5),overlap=span(2,5);
  const view=(parts:Element[])=>({state:{doc},nodeDOM:()=>({nodeType:1,querySelectorAll:()=>parts}) as unknown as Node,
   posAtDOM:(node:Node,offset:number)=>{const part=node as unknown as {from:number;to:number};return offset?part.to:part.from;}});
  assert.equal(tapeRevealGroup(view([first]),first),null);
  assert.equal(tapeRevealGroup(view([first,overlap]),first),null);
  assert.deepEqual(tapeRevealGroup(view([second,first]),first),[first,second]);
 }

import {toggleTapeRevealGroup} from "../src/lib/wave-blocks";
{
 const span=(initial:boolean)=>{let open=initial;return {classList:{contains:()=>open,toggle:(_name:string,next:boolean)=>{open=next;return open;}}} as unknown as Element;};
 const group=[span(true),span(false)];
 assert.equal(toggleTapeRevealGroup(group),false);assert.ok(group.every(part=>!part.classList.contains("wave-tape-open")));
 assert.equal(toggleTapeRevealGroup(group),true);assert.ok(group.every(part=>part.classList.contains("wave-tape-open")));
 assert.equal(toggleTapeRevealGroup(group),false);assert.ok(group.every(part=>!part.classList.contains("wave-tape-open")));
 assert.equal(toggleTapeRevealGroup([]),false);
}
