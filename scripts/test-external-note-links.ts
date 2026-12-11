import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {isSafeExternalUrl,normalizedSafeNoteLink} from "../src/lib/external-links";
assert.equal(isSafeExternalUrl("https://example.org/article"),true);
assert.equal(isSafeExternalUrl("http://example.org"),true);
for(const x of ["javascript:alert(1)","file:///sdcard/data","intent://example.org","https://","data:text/html,x"]){
 assert.equal(isSafeExternalUrl(x),false,x);
}
const plugin=readFileSync("android-overlay/app/src/main/java/app/lovable/supernotes/ExternalNoteLinkPlugin.java","utf8");
const main=readFileSync("android-overlay/app/src/main/java/app/lovable/supernotes/MainActivity.java","utf8");
const editor=readFileSync("src/routes/editor.$id.tsx","utf8");
assert.ok(main.includes("registerPlugin(ExternalNoteLinkPlugin.class)"));
assert.ok(plugin.includes("Intent.ACTION_VIEW"));
assert.ok(plugin.includes("CATEGORY_BROWSABLE"));
assert.ok(plugin.includes('"https".equalsIgnoreCase(scheme)'));
assert.ok(editor.includes("openExternalUrl(href)"));
assert.ok(!editor.includes("openOnClick: true"),"No built-in internal browser link handling");
console.log("Note links use only the device external browser with validated http(s) URLs");

for(const [input,want] of [
 ["mailto:hello@example.org","mailto:hello@example.org"],
 ["MAILTO:123456789@example.org","mailto:123456789@example.org"],
 ["tel:+1(415)555-0123","tel:+14155550123"],
 ["TEL:88005553535","tel:88005553535"],
 ["https://example.org/a?x=1","https://example.org/a?x=1"],
 ["http://example.org","http://example.org/"]
])assert.equal(normalizedSafeNoteLink(input),want,input);
for(const val of [
 "mailto:someone@example.org?bcc=someoneelse@example.org",
 "mailto:hello@example.org\r\nBcc:someoneelse@example.org",
 "mailto:invalid","tel:123","tel:+14155550123;ext=9",
 "tel:+1 415 555 0123","https://user:pass@example.org/",
 "https://example.org/\nunsafe","javascript:alert(1)",
 "intent://example.org","file:///etc/passwd",
 "data:text/html,unsafe","ftp://example.org/",
 "https://","https://example.org/".padEnd(2050,"a")
])assert.equal(normalizedSafeNoteLink(val),"","Invalid note link: "+val);
assert.equal(isSafeExternalUrl("mailto:hello@example.org"),false);
assert.ok(plugin.includes("Intent.ACTION_SENDTO"),"Email opens composer");
assert.ok(plugin.includes("Intent.ACTION_DIAL"),"Phone opens dialer");
assert.ok(!plugin.includes("Intent.ACTION_CALL"),"No automatic phone calls");
assert.ok(editor.includes("normalizedSafeNoteLink(href)"));

for(const value of ["https:example.org","https:///example.org","https://example.org\\secret","https://example.org/\u202eabc","https://example.org/\u200babc","https://example.org/\u00a0abc"])
 assert.equal(normalizedSafeNoteLink(value),"",value);
assert.equal(normalizedSafeNoteLink("https://example.org/Қазақша"),"https://example.org/%D2%9A%D0%B0%D0%B7%D0%B0%D2%9B%D1%88%D0%B0");
assert.ok(editor.includes('if(element?.closest("[data-wave-tape]"))return false;'));
const click=editor.slice(editor.indexOf("handleClick(_view,_pos,event)"),editor.indexOf("handlePaste(_view,event)"));
assert.ok(click.indexOf("event.preventDefault()")<click.indexOf("!normalizedSafeNoteLink(href)"));
assert.ok(plugin.includes("Character.isSpaceChar(c)"));

import {Schema} from "@tiptap/pm/model";
import {EditorState,TextSelection} from "@tiptap/pm/state";
import {captureNoteLinkSelection,editSelectedNoteLink} from "../src/lib/external-links";
const linkSchema=new Schema({nodes:{doc:{content:"paragraph+"},paragraph:{content:"text*"},text:{}},marks:{link:{attrs:{href:{}}},strong:{},waveTape:{}}});
const linkedText=linkSchema.nodes.doc.create(null,[linkSchema.nodes.paragraph.create(null,linkSchema.text("example", [linkSchema.marks.strong.create()]))]);
let linkState=EditorState.create({schema:linkSchema,doc:linkedText,selection:TextSelection.create(linkedText,1,8)});
const linkEditor={isEditable:true,isDestroyed:false,get state(){return linkState;},view:{dispatch(tr:any){linkState=linkState.apply(tr);}}} as any;
const linkTarget=captureNoteLinkSelection(linkEditor)!;
assert.equal(linkTarget.href,"");
assert.equal(editSelectedNoteLink(linkEditor,linkTarget,"javascript:alert(1)"),false);
assert.equal(editSelectedNoteLink(linkEditor,linkTarget,"https://example.org"),true);
assert.equal(linkState.doc.textContent,"example");
assert.equal(linkState.doc.firstChild!.firstChild!.marks.length,2);
assert.equal(editSelectedNoteLink(linkEditor,linkTarget,""),false);
const currentTarget=captureNoteLinkSelection(linkEditor)!;
assert.equal(currentTarget.href,"https://example.org/");
assert.equal(editSelectedNoteLink(linkEditor,currentTarget,""),true);
assert.equal(linkState.doc.firstChild!.firstChild!.marks[0].type.name,"strong");
assert.ok(editor.includes("captureNoteLinkSelection(editor)"));

const cursorLink=linkSchema.marks.link.create({href:"https://example.org/old"});
const cursorDoc=linkSchema.nodes.doc.create(null,[linkSchema.nodes.paragraph.create(null,[
 linkSchema.text("before "),linkSchema.text("linked ",[cursorLink]),linkSchema.text("bold",[cursorLink,linkSchema.marks.strong.create()]),linkSchema.text(" after")
])]);
linkState=EditorState.create({schema:linkSchema,doc:cursorDoc,selection:TextSelection.create(cursorDoc,12)});
const cursorTarget=captureNoteLinkSelection(linkEditor)!;
assert.equal(cursorTarget.href,"https://example.org/old");
assert.equal(cursorDoc.textBetween(cursorTarget.from,cursorTarget.to),"linked bold");
assert.equal(editSelectedNoteLink(linkEditor,cursorTarget,"https://example.org/new"),true);
assert.equal(linkState.doc.textContent,cursorDoc.textContent);
assert.ok(linkState.doc.firstChild!.child(2).marks.some(mark=>mark.type.name==="strong"));
assert.equal(captureNoteLinkSelection(linkEditor)?.href,"https://example.org/new");
const secretDoc=linkSchema.nodes.doc.create(null,[linkSchema.nodes.paragraph.create(null,[linkSchema.text("hidden",[cursorLink,linkSchema.marks.waveTape.create()])])]);
linkState=EditorState.create({schema:linkSchema,doc:secretDoc,selection:TextSelection.create(secretDoc,3)});
assert.equal(captureNoteLinkSelection(linkEditor),null);
const adjacentDoc=linkSchema.nodes.doc.create(null,[linkSchema.nodes.paragraph.create(null,[
 linkSchema.text("one",[cursorLink]),linkSchema.text("two",[linkSchema.marks.link.create({href:"https://example.org/two"})])
])]);
linkState=EditorState.create({schema:linkSchema,doc:adjacentDoc,selection:TextSelection.create(adjacentDoc,4)});
assert.equal(captureNoteLinkSelection(linkEditor),null);

 // Validate the captured range again at the mutation boundary, even if a
 // caller supplies a fabricated target for the current document.
 linkState=EditorState.create({schema:linkSchema,doc:secretDoc,selection:TextSelection.create(secretDoc,3)});
 assert.equal(editSelectedNoteLink(linkEditor,{doc:secretDoc,from:1,to:7,href:""},"https://example.org/new"),false);
 assert.equal(editSelectedNoteLink(linkEditor,{doc:secretDoc,from:1,to:7,href:""},""),false);
 assert.ok(linkState.doc.eq(secretDoc));
 const sameHrefDoc=linkSchema.nodes.doc.create(null,[linkSchema.nodes.paragraph.create(null,linkSchema.text("same",[cursorLink]))]);
 linkState=EditorState.create({schema:linkSchema,doc:sameHrefDoc,selection:TextSelection.create(sameHrefDoc,2)});
 const sameTarget=captureNoteLinkSelection(linkEditor)!;
 assert.equal(editSelectedNoteLink(linkEditor,sameTarget,"https://example.org/old"),false);
 assert.equal(linkState.doc,sameHrefDoc);

import {AllSelection} from "@tiptap/pm/state";
{
 const schema=new Schema({nodes:{doc:{content:"paragraph+"},paragraph:{content:"text*"},text:{}},marks:{link:{attrs:{href:{},target:{default:"_blank"},rel:{default:"noopener noreferrer"}}}}});
 const mark=schema.marks.link.create({href:"https://example.org",target:"_self",rel:"nofollow"});
 const doc=schema.nodes.doc.create(null,[schema.nodes.paragraph.create(null,schema.text("same", [mark]))]);
 let state=EditorState.create({schema,doc,selection:TextSelection.create(doc,2)});
 let writes=0;
 const fake={isEditable:true,isDestroyed:false,get state(){return state;},view:{dispatch(tr:any){writes++;state=state.apply(tr);}}} as any;
 const target=captureNoteLinkSelection(fake)!;
 assert.equal(editSelectedNoteLink(fake,target,"https://example.org/"),false);
 assert.equal(writes,0);assert.equal(state.doc,doc);
 assert.equal(state.doc.firstChild!.firstChild!.marks[0].attrs.target,"_self");
 state=EditorState.create({schema,doc,selection:new AllSelection(doc)});
 assert.equal(captureNoteLinkSelection(fake),null);
}

import {savedNoteLinkForOpen} from "../src/lib/external-links";
linkState=EditorState.create({schema:linkSchema,doc:cursorDoc,selection:TextSelection.create(cursorDoc,12)});
const openTarget=captureNoteLinkSelection(linkEditor)!;
assert.equal(savedNoteLinkForOpen(linkEditor,openTarget),"https://example.org/old");
assert.equal(savedNoteLinkForOpen(linkEditor,{doc:cursorDoc,from:openTarget.from,to:openTarget.to,href:"https://unrelated.example/"}),"https://example.org/old");
assert.equal(editSelectedNoteLink(linkEditor,openTarget,"https://example.org/new"),true);
assert.equal(savedNoteLinkForOpen(linkEditor,openTarget),"");
linkState=EditorState.create({schema:linkSchema,doc:secretDoc,selection:TextSelection.create(secretDoc,3)});
assert.equal(savedNoteLinkForOpen(linkEditor,{doc:secretDoc,from:1,to:7,href:"https://example.org/old"}),"");
assert.ok(editor.includes("savedNoteLinkForOpen(editor,linkTarget)"));

// Equivalent addresses split by imported link attributes form one contiguous link.
{
 const schema=new Schema({nodes:{doc:{content:"paragraph+"},paragraph:{content:"text*"},text:{}},marks:{link:{attrs:{href:{},target:{default:"_blank"}}},strong:{}}});
 const left=schema.marks.link.create({href:"https://example.org",target:"_self"});
 const right=schema.marks.link.create({href:"https://example.org/",target:"_blank"});
 const doc=schema.nodes.doc.create(null,schema.nodes.paragraph.create(null,[schema.text("one",[left]),schema.text("two",[right,schema.marks.strong.create()])]));
 let state=EditorState.create({schema,doc,selection:TextSelection.create(doc,4)});
 const view={composing:false,dispatch(tr:any){state=state.apply(tr);}};
 const fake={isEditable:true,isDestroyed:false,get state(){return state;},view} as any;
 const target=captureNoteLinkSelection(fake)!;
 assert.equal(target.href,"https://example.org/");assert.equal(doc.textBetween(target.from,target.to),"onetwo");
 assert.equal(savedNoteLinkForOpen(fake,target),"https://example.org/");
 view.composing=true;assert.equal(captureNoteLinkSelection(fake),null);
 assert.equal(editSelectedNoteLink(fake,target,"https://example.org/next"),false);assert.equal(state.doc,doc);
 view.composing=false;assert.equal(editSelectedNoteLink(fake,target,"https://example.org/next"),true);
 assert.equal(state.doc.textContent,"onetwo");assert.ok(state.doc.firstChild!.lastChild!.marks.some(mark=>mark.type.name==="strong"));
}

 // Applying a mixed range does not reset an already equivalent link's
 // attributes, unrelated formatting or the unselected suffix.
 {
  const schema=new Schema({nodes:{doc:{content:"paragraph+"},paragraph:{content:"text*"},text:{}},marks:{link:{attrs:{href:{},target:{default:"_blank"},rel:{default:"noopener noreferrer"}}},strong:{}}});
  const link=schema.marks.link.create({href:"https://example.org",target:"_self",rel:"nofollow"});
  const strong=schema.marks.strong.create();
  const doc=schema.nodes.doc.create(null,schema.nodes.paragraph.create(null,[schema.text("one",[link]),schema.text("two",[strong]),schema.text(" end")]));
  let state=EditorState.create({schema,doc,selection:TextSelection.create(doc,1,7)});
  const fake={isEditable:true,isDestroyed:false,get state(){return state;},view:{composing:false,dispatch(tr:any){state=state.apply(tr);}}} as any;
  const target=captureNoteLinkSelection(fake)!;
  assert.equal(editSelectedNoteLink(fake,target,"https://example.org/"),true);
  const para=state.doc.firstChild!;
  assert.ok(para.child(0).marks[0].eq(link));
  assert.ok(para.child(1).marks.some(mark=>mark.eq(strong)));
  assert.equal(para.child(1).marks.find(mark=>mark.type.name==="link")?.attrs.href,"https://example.org/");
  assert.equal(para.lastChild!.marks.length,0);
  assert.equal(state.doc.textContent,doc.textContent);
 }

{
 const schema=new Schema({nodes:{doc:{content:"paragraph+"},paragraph:{content:"text*"},text:{}},marks:{link:{attrs:{href:{}}},exclusive:{excludes:"link"}}});
 const doc=schema.nodes.doc.create(null,schema.nodes.paragraph.create(null,[schema.text("one"),schema.text("two",[schema.marks.exclusive.create()])]));
 let st=EditorState.create({schema,doc,selection:TextSelection.create(doc,1,7)});
 let writes=0;
 const fake={isEditable:true,isDestroyed:false,get state(){return st;},view:{composing:false,dispatch(tr:any){writes++;st=st.apply(tr);}}} as any;
 const target=captureNoteLinkSelection(fake)!;
 assert.ok(target);assert.equal(editSelectedNoteLink(fake,target,"https://example.org/"),false);
 assert.equal(writes,0);assert.equal(st.doc,doc);
}

 // Link creation and removal must never split a supplementary character.
 {
  const schema=new Schema({nodes:{doc:{content:"paragraph+"},paragraph:{content:"text*"},text:{}},marks:{link:{attrs:{href:{}}}}});
  const doc=schema.nodes.doc.create(null,schema.nodes.paragraph.create(null,schema.text("A"+String.fromCodePoint(0x1F600)+"B")));
  let state=EditorState.create({schema,doc,selection:TextSelection.create(doc,2,3)});
  const fake={isEditable:true,isDestroyed:false,get state(){return state;},view:{composing:false,dispatch(tr:any){state=state.apply(tr);}}} as any;
  assert.equal(captureNoteLinkSelection(fake),null);
  assert.equal(editSelectedNoteLink(fake,{doc,from:2,to:3,href:""},"https://example.org/"),false);
  state=state.apply(state.tr.setSelection(TextSelection.create(doc,2,4)));
  assert.equal(editSelectedNoteLink(fake,captureNoteLinkSelection(fake)!,"https://example.org/"),true);
  assert.equal(state.doc.textContent,doc.textContent);
  assert.equal(state.doc.firstChild!.child(1).text,String.fromCodePoint(0x1F600));
 }

// Keep the native and web allowlists aligned: mailto contains one plain
// address, not encoded recipient/header separators or a second decode.
for(const unsafe of ["mailto:a%0d%0aBcc@example.org","mailto:a%3Fbcc@example.org","mailto:a%2Cb@example.org","mailto:a%250a@example.org","mailto:a%40b@example.org"])assert.equal(normalizedSafeNoteLink(unsafe),"",unsafe);
assert.equal(normalizedSafeNoteLink("mailto:hello+notes@example.org"),"mailto:hello+notes@example.org");
assert.ok(plugin.includes("[A-Za-z0-9._+-]+@"));
assert.ok(!plugin.includes("[A-Za-z0-9._%+-]+@"));

// The browser path has to invoke window.open synchronously during the
// original gesture. Native routing is preserved and never opens a WebView.
import {openExternalUrl} from "../src/lib/external-links";
{
 const before=Object.getOwnPropertyDescriptor(globalThis,"window");
 const opened:string[][]=[];
 Object.defineProperty(globalThis,"window",{configurable:true,value:{open:(...args:string[])=>{opened.push(args);}}});
 try{
  const result=openExternalUrl("https://example.org");
  assert.deepEqual(opened,[["https://example.org/","_blank","noopener,noreferrer"]]);
  await result;
  await assert.rejects(openExternalUrl("javascript:alert(1)"),/Неподдерживаемая ссылка/);
  assert.equal(opened.length,1);
 }finally{if(before)Object.defineProperty(globalThis,"window",before);else Reflect.deleteProperty(globalThis,"window");}
}
