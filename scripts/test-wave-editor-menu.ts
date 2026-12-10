import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
const index=readFileSync("src/routes/index.tsx","utf8");
assert.ok(index.includes('aria-label="Дополнительные действия с заметкой"'));
assert.ok(index.includes("Создать копию"));
assert.ok(index.includes("Поделиться заметкой"));
assert.ok(index.includes("Цвет карточки"));
assert.ok(index.includes("Переместить в папку"));
assert.ok(index.includes("setNativeAdDialogBlocked("));
const editor=readFileSync("src/routes/editor.$id.tsx","utf8");
for(const item of ["Маркированный список","Нумерованный список","Список дел","Заголовок","toggleBulletList()","toggleOrderedList()","toggleHeading({level:2})"]){
 assert.ok(editor.includes(item),item);
}
const checklist=readFileSync("src/lib/wave-checklist.ts","utf8");
assert.ok(checklist.includes("addKeyboardShortcuts()"));
assert.ok(checklist.includes("return continueSelectedChecklistItem(this.editor);"));
const actions=readFileSync("src/lib/wave-checklist-actions.ts","utf8");
assert.ok(actions.includes("tr.setNodeMarkup($pos.before(),paragraph,sharedAttrs)"),"An empty task becomes a normal paragraph without losing RTL or alignment");
assert.ok(checklist.includes("insertUncheckedChecklistAfter(this.editor)"),"Shortcut must use the validated command");
assert.ok(actions.includes("tr.setSelection(TextSelection.create(tr.doc,at+1))"),
 "The validated command still places the cursor in the newly inserted task");
console.log("Compact selected actions and Android list continuation wiring verified");

assert.ok(editor.includes("resolveWaveFormatSelection(editor.state,selectionRef.current)"));
assert.ok(editor.includes("selectionRef.current=captureWaveFormatSelection(editor.state)"));
assert.ok(editor.includes("refreshWaveFormatSelection(editor.state,transaction,selectionRef.current)"));
assert.ok(editor.includes("TextSelection.create(tr.doc,saved.anchor,saved.head)"));
assert.ok(editor.includes("tr.setStoredMarks(saved.marks)"));


import {Schema} from "@tiptap/pm/model";
import {EditorState,TextSelection,NodeSelection} from "@tiptap/pm/state";
import {captureWaveFormatSelection,resolveWaveFormatSelection,refreshWaveFormatSelection,selectedWaveTextStyle} from "../src/lib/wave-format-selection";
{
 const schema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"inline*"},waveImage:{group:"block",atom:true},waveFold:{group:"block",content:"block+",attrs:{collapsed:{default:false}}},text:{group:"inline"}},marks:{textStyle:{attrs:{fontFamily:{default:null},fontSize:{default:null},color:{default:null}}},strong:{}}});
 const style=schema.marks.textStyle.create({fontFamily:"Inter",fontSize:"24px",color:"#FF0000"});
 const p=schema.nodes.paragraph.create(null,[schema.text("red",[style]),schema.text(" plain")]);
 const doc=schema.nodes.doc.create(null,[p,schema.nodes.waveImage.create()]);
 let state=EditorState.create({schema,doc,selection:TextSelection.create(doc,4,1)});
 const saved=captureWaveFormatSelection(state)!;
 assert.equal(saved.anchor,4);assert.equal(saved.head,1);
 assert.deepEqual(selectedWaveTextStyle(state,"#FFFFFF"),{fontFamily:"Inter",fontSize:24,color:"#FF0000"});
 const tr=state.tr.addMark(1,4,schema.marks.strong.create());
 state=state.apply(tr);
 const refreshed=refreshWaveFormatSelection(state,tr,saved)!;
 assert.equal(refreshed.doc,state.doc);assert.equal(refreshed.anchor,4);assert.equal(refreshed.head,1);
 assert.equal(resolveWaveFormatSelection(state,saved),null);
 assert.ok(resolveWaveFormatSelection(state,refreshed));
 state=state.apply(state.tr.setSelection(TextSelection.create(state.doc,1,9)));
 assert.deepEqual(selectedWaveTextStyle(state,"#FFFFFF"),{fontFamily:null,fontSize:null,color:null});
 state=state.apply(state.tr.setSelection(TextSelection.create(state.doc,7)));
 assert.deepEqual(selectedWaveTextStyle(state,"#FFFFFF"),{fontFamily:null,fontSize:null,color:"#FFFFFF"});
 const typing=state.tr.setStoredMarks([style]);
 const cursor=captureWaveFormatSelection(state)!;
 state=state.apply(typing);
 assert.deepEqual(refreshWaveFormatSelection(state,typing,cursor)?.marks,[style]);
 assert.deepEqual(selectedWaveTextStyle(state,"#FFFFFF"),{fontFamily:"Inter",fontSize:24,color:"#FF0000"});
 state=state.apply(state.tr.setStoredMarks([]));
 assert.deepEqual(selectedWaveTextStyle(state,"#FFFFFF"),{fontFamily:null,fontSize:null,color:"#FFFFFF"});
 const before=captureWaveFormatSelection(state)!;
 const positional=state.tr.insertText("x",2);
 state=state.apply(positional);
 assert.equal(resolveWaveFormatSelection(state,before),null);
 state=state.apply(state.tr.setSelection(NodeSelection.create(state.doc,state.doc.firstChild!.nodeSize)));
 assert.equal(captureWaveFormatSelection(state),null);assert.equal(resolveWaveFormatSelection(state,before),null);
 const folded=schema.nodes.doc.create(null,[schema.nodes.waveFold.create({collapsed:true},[p])]);
 state=EditorState.create({schema,doc:folded,selection:TextSelection.create(folded,2)});
 assert.equal(captureWaveFormatSelection(state),null);
}

{
 const schema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"text*"},waveFold:{group:"block",content:"block+",attrs:{collapsed:{default:false}}},text:{}},marks:{strong:{}}});
 const para=(text:string)=>schema.nodes.paragraph.create(null,schema.text(text));
 for(const collapsed of [true,false]){
  const first=para("before"),fold=schema.nodes.waveFold.create({collapsed},[para("hidden")]),last=para("after");
  const doc=schema.nodes.doc.create(null,[first,fold,last]);
  const end=first.nodeSize+fold.nodeSize+2;
  const state=EditorState.create({schema,doc,selection:TextSelection.create(doc,end,2)});
  const captured=captureWaveFormatSelection(state);
  if(collapsed)assert.equal(captured,null,"Visible endpoints cannot include a closed subtree");
  else {assert.ok(captured);assert.equal(captured.anchor,end);assert.equal(captured.head,2);}
  const cursor=EditorState.create({schema,doc,selection:TextSelection.create(doc,2)});
  assert.equal(Boolean(resolveWaveFormatSelection(cursor,{doc,from:2,to:end,anchor:end,head:2,marks:null})),!collapsed);
 }
}

 // A stale/programmatic selection inside a supplementary Unicode
 // character cannot split it while changing font, size, or text color.
 {
  const schema=new Schema({nodes:{doc:{content:"paragraph+"},paragraph:{content:"text*"},text:{}},marks:{strong:{}}});
  const doc=schema.nodes.doc.create(null,schema.nodes.paragraph.create(null,schema.text("A"+String.fromCodePoint(0x1F600)+"B")));
  for(const [anchor,head] of [[3,3],[2,3],[3,4],[4,3]]){
   const state=EditorState.create({schema,doc,selection:TextSelection.create(doc,anchor,head)});
   assert.equal(captureWaveFormatSelection(state),null);
  }
  const valid=EditorState.create({schema,doc,selection:TextSelection.create(doc,2,4)});
  assert.ok(captureWaveFormatSelection(valid));
  assert.equal(resolveWaveFormatSelection(valid,{doc,from:2,to:3,anchor:2,head:3,marks:null}),null);
 }
