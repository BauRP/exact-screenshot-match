import {strict as assert} from "node:assert";
import {Schema} from "@tiptap/pm/model";
import {EditorState,NodeSelection} from "@tiptap/pm/state";
import {revealOutlinePosition} from "../src/lib/wave-outline-navigation";
const schema=new Schema({nodes:{
 doc:{content:"block+"},paragraph:{group:"block",content:"text*"},
 waveFold:{group:"block",content:"block+",attrs:{collapsed:{default:false},title:{default:""}}},
 wavePageBreak:{group:"block",atom:true},text:{group:"inline"}},marks:{}});
const p=(t:string)=>schema.nodes.paragraph.create(null,schema.text(t));
let state=EditorState.create({schema,doc:schema.nodes.doc.create(null,[
 schema.nodes.waveFold.create({collapsed:true,title:"outer"},[
  schema.nodes.waveFold.create({collapsed:true,title:"inner"},[p("hidden")])])])});
let writes=0;
const editor={isDestroyed:false,isEditable:true,get state(){return state;},
 view:{focus(){},dispatch(tr:any){writes++;state=state.apply(tr);}}
} as any;
assert.equal(revealOutlinePosition(editor,4),true);
assert.equal(state.doc.firstChild?.attrs.collapsed,false);
assert.equal(state.doc.firstChild?.firstChild?.attrs.collapsed,false);
assert.equal(state.doc.textContent,"hidden");
assert.equal(revealOutlinePosition(editor,-1),false);
console.log("Nested folded-section outline navigation reveals children");

assert.equal(writes,1);
assert.equal(state.selection.$from.parent.textContent,"hidden");
state=EditorState.create({schema,doc:schema.nodes.doc.create(null,[p("first"),schema.nodes.wavePageBreak.create(),p("next")])});
const at=state.doc.child(0).nodeSize;
assert.equal(revealOutlinePosition(editor,at),true);
assert.ok(state.selection instanceof NodeSelection);
assert.equal(state.selection.from,at);
assert.equal(writes,2);
state=EditorState.create({schema,doc:schema.nodes.doc.create(null,[schema.nodes.waveFold.create({collapsed:true},[p("private")])])});
editor.isEditable=false;
assert.equal(revealOutlinePosition(editor,2),false);
assert.equal(state.doc.firstChild?.attrs.collapsed,true);
assert.equal(writes,2);

editor.isEditable=true;
const inner=schema.nodes.waveFold.create({collapsed:true,title:"inner"},[p("keep")]);
const outer=schema.nodes.waveFold.create({collapsed:true,title:"outer"},[inner]);
state=EditorState.create({schema,doc:schema.nodes.doc.create(null,[outer,p("other")])});
assert.equal(revealOutlinePosition(editor,1,true),true);
assert.ok(state.selection instanceof NodeSelection);
assert.equal(state.selection.from,0);
assert.equal(state.doc.firstChild?.attrs.collapsed,true,"Target header stays closed");
assert.equal(revealOutlinePosition(editor,2,true),true);
assert.ok(state.selection instanceof NodeSelection);
assert.equal(state.selection.from,1);
assert.equal(state.doc.firstChild?.attrs.collapsed,false,"Ancestor becomes visible");
assert.equal(state.doc.firstChild?.firstChild?.attrs.collapsed,true,"Selected child stays closed");
assert.equal(state.doc.textContent,"keepother");
editor.isEditable=false;
assert.equal(revealOutlinePosition(editor,2,true),true,"Visible closed header can be selected in readonly");
assert.equal(state.doc.firstChild?.firstChild?.attrs.collapsed,true);
assert.equal(state.doc.check(),undefined);
