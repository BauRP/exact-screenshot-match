import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
const editor=readFileSync("src/routes/editor.$id.tsx","utf8");
for(const token of [
 'aria-label="Увеличить отступ пункта нумерованного или маркированного списка"',
 'aria-label="Уменьшить отступ пункта нумерованного или маркированного списка"',
 'sinkListItem("listItem").run()','liftListItem("listItem").run()',
 'onMouseDown={event=>event.preventDefault()}'
])assert.ok(editor.includes(token),token);
const prefs=readFileSync("src/lib/editor-preferences.ts","utf8");
assert.ok(prefs.includes('{id:"formatting",label:'));
console.log("Nested list controls use Tiptap list commands and preserve caret from mobile toolbar");

import {Schema} from "@tiptap/pm/model";
import {EditorState,TextSelection} from "@tiptap/pm/state";
import {history,undo} from "@tiptap/pm/history";
import {continueSelectedOrdinaryListRows} from "../src/lib/wave-checklist-actions";
{
 const schema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"text*",attrs:{dir:{default:null}}},listItem:{content:"paragraph block*"},orderedList:{group:"block",content:"listItem+",attrs:{start:{default:1}}},bulletList:{group:"block",content:"listItem+"},text:{}},marks:{strong:{}}});
 const p=(text:string)=>schema.nodes.paragraph.create({dir:"rtl"},schema.text(text,[schema.marks.strong.create()]));
 const item=(text:string)=>schema.nodes.listItem.create(null,p(text));
 const a=item("one"),b=item("two"),c=item("three");
 const list=schema.nodes.orderedList.create({start:4},[a,b,c]);
 const original=schema.nodes.doc.create(null,[list]);
 let state=EditorState.create({schema,doc:original,selection:TextSelection.create(original,3,3+a.nodeSize+1),plugins:[history()]});
 const fake={isEditable:true,isDestroyed:false,get state(){return state;},view:{dispatch(tr:any){state=state.apply(tr);}}} as any;
 assert.equal(continueSelectedOrdinaryListRows(fake),2);
 const result=state.doc.firstChild!;
 assert.equal(result.attrs.start,4);assert.equal(result.childCount,5);
 assert.ok(result.child(0).eq(a));assert.ok(result.child(2).eq(b));assert.ok(result.child(4).eq(c));
 assert.equal(result.child(1).textContent,"");assert.equal(result.child(1).firstChild!.attrs.dir,"rtl");
 assert.equal(result.child(3).textContent,"");state.doc.check();
 assert.equal(undo(state,tr=>{state=state.apply(tr);}),true);assert.ok(state.doc.eq(original));
}
assert.ok(editor.includes("continueSelectedOrdinaryListRows(editor)"));
