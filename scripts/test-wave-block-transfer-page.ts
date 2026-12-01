import {strict as assert} from "node:assert";
import {Schema} from "@tiptap/pm/model";
import {EditorState,TextSelection,NodeSelection} from "@tiptap/pm/state";
import {history,undo,redo} from "@tiptap/pm/history";
import {topLevelPageRanges,navigateWavePage} from "../src/lib/wave-page-actions";
import {moveWaveBlocksToPage,copyWaveBlocksToPage,moveWaveBlocksToPageEdge,moveWaveBlocksToAdjacentPage,transferWaveBlocksToNewPage} from "../src/lib/wave-block-motion";
import {readFileSync} from "node:fs";
const schema=new Schema({nodes:{
 doc:{content:"block+"},
 paragraph:{group:"block",content:"text*"},
 wavePageBreak:{group:"block",atom:true,attrs:{label:{default:""}}},
 waveImage:{group:"block",atom:true,attrs:{imageId:{default:""}}},
 text:{group:"inline"}
},marks:{}});
const p=(s:string)=>schema.nodes.paragraph.create(null,schema.text(s));
const mark=(s:string)=>schema.nodes.wavePageBreak.create({label:s});
let state=EditorState.create({schema,doc:schema.nodes.doc.create(null,[
 p("first"),schema.nodes.waveImage.create({imageId:"photo-1"}),
 mark("second"),p("second"),mark("third"),p("third")
])});
let writes=0;
const editor={isEditable:true,isDestroyed:false,get state(){return state;},
 view:{dispatch(tr:any){writes++;state=state.apply(tr);}}} as any;
let pages=topLevelPageRanges(state.doc);
state=state.apply(state.tr.setSelection(TextSelection.create(state.doc,pages[0].bodyStart+2)));
assert.equal(moveWaveBlocksToPage(editor,3),true);
assert.equal(writes,1);
assert.equal(state.selection.$from.parent.textContent,"first");
assert.equal(state.doc.child(0).type.name,"waveImage");
assert.equal(state.doc.lastChild?.textContent,"first");
assert.deepEqual(topLevelPageRanges(state.doc).slice(1).map(p=>state.doc.nodeAt(p.start)?.attrs.label),["second","third"]);
pages=topLevelPageRanges(state.doc);
state=state.apply(state.tr.setSelection(TextSelection.create(state.doc,pages[2].bodyStart+2)));
assert.equal(moveWaveBlocksToPage(editor,1),true);
assert.equal(state.doc.child(1).textContent,"third");
assert.equal(state.doc.check(),undefined);
const snapshot=JSON.stringify(state.doc.toJSON()),count=writes;
for(const invalid of [0,4,NaN,1.5])assert.equal(moveWaveBlocksToPage(editor,invalid),false);
assert.equal(moveWaveBlocksToPage(editor,1),false);
assert.equal(writes,count);
assert.equal(JSON.stringify(state.doc.toJSON()),snapshot);
pages=topLevelPageRanges(state.doc);
state=state.apply(state.tr.setSelection(TextSelection.create(state.doc,pages[0].bodyStart+2,pages[1].bodyStart+2)));
assert.equal(moveWaveBlocksToPage(editor,3),false);
assert.equal(writes,count);
const ui=readFileSync("src/routes/editor.$id.tsx","utf8");
assert.ok(ui.includes('aria-label="Номер страницы назначения блока"'));
assert.ok(ui.includes("moveWaveBlocksToPage(editor,targetBlockPageNumber)"));
console.log("Direct block transfer keeps page dividers, inline content and image references");

const edgeDoc=schema.nodes.doc.create(null,[
 p("alpha"),schema.nodes.waveImage.create({imageId:"photo-safe"}),
 p("beta"),mark("page two"),p("gamma"),p("delta")
]);
let edgeState=EditorState.create({schema,doc:edgeDoc}),edgeWrites=0;
const edgeEditor={isEditable:true,isDestroyed:false,get state(){return edgeState;},
 view:{dispatch(tr:any){edgeWrites++;edgeState=edgeState.apply(tr);}}} as any;
edgeState=edgeState.apply(edgeState.tr.setSelection(TextSelection.create(edgeState.doc,2)));
assert.equal(moveWaveBlocksToPageEdge(edgeEditor,"end"),true);
assert.deepEqual([edgeState.doc.child(0).type.name,edgeState.doc.child(1).textContent],
 ["waveImage","beta"]);
assert.equal(edgeState.doc.child(2).textContent,"alpha");
assert.equal(edgeState.selection.$from.parent.textContent,"alpha");
assert.equal(edgeState.doc.child(3).type.name,"wavePageBreak");
assert.equal(moveWaveBlocksToPageEdge(edgeEditor,"end"),false);
assert.equal(moveWaveBlocksToPageEdge(edgeEditor,"start"),true);
assert.equal(edgeState.doc.child(0).textContent,"alpha");
assert.equal(edgeState.doc.child(1).attrs.imageId,"photo-safe");
assert.equal(topLevelPageRanges(edgeState.doc).length,2);
assert.equal(edgeState.doc.check(),undefined);
assert.equal(edgeWrites,2);
assert.ok(ui.includes('moveWaveBlocksToPageEdge(editor,"start")'));
assert.ok(ui.includes('moveWaveBlocksToPageEdge(editor,"end")'));

const copyStart=schema.nodes.doc.create(null,[
 p("source"),schema.nodes.waveImage.create({imageId:"same-photo"}),
 mark("target"),p("target body"),mark("tail"),p("tail body")
]);
let copyState=EditorState.create({schema,doc:copyStart}),copyWrites=0;
const copyEditor={isEditable:true,isDestroyed:false,get state(){return copyState;},
 view:{dispatch(tr:any){copyWrites++;copyState=copyState.apply(tr);}}} as any;
copyState=copyState.apply(copyState.tr.setSelection(TextSelection.create(copyState.doc,2)));
assert.equal(copyWaveBlocksToPage(copyEditor,2),true);
assert.equal(copyWrites,1);
assert.equal(copyState.doc.child(0).textContent,"source");
assert.equal(copyState.doc.child(1).attrs.imageId,"same-photo");
assert.equal(copyState.doc.child(4).textContent,"source");
assert.equal(copyState.selection.$from.parent.textContent,"source");
const copySnapshot=JSON.stringify(copyState.doc.toJSON());
for(const invalid of [0,4,NaN,1.2])assert.equal(copyWaveBlocksToPage(copyEditor,invalid),false);
assert.equal(copyWaveBlocksToPage(copyEditor,2),false);
assert.equal(copyWrites,1);
assert.equal(JSON.stringify(copyState.doc.toJSON()),copySnapshot);
assert.equal(copyState.doc.check(),undefined);
const copyRanges=topLevelPageRanges(copyState.doc);
copyState=copyState.apply(copyState.tr.setSelection(TextSelection.create(
 copyState.doc,copyRanges[0].bodyStart+2,copyRanges[1].bodyStart+2)));
assert.equal(copyWaveBlocksToPage(copyEditor,3),false);
assert.equal(copyWrites,1);
assert.ok(ui.includes('copyWaveBlocksToPage(editor,targetBlockPageNumber)'));
assert.ok(ui.includes('insertBlankPagesAfter(editor,3)'));

const startDestination=schema.nodes.doc.create(null,[
 p("alpha"),schema.nodes.waveImage.create({imageId:"safe-photo"}),
 mark("destination"),p("existing"),mark("tail"),p("tail")
]);
let startMoveState=EditorState.create({schema,doc:startDestination}),startMoveWrites=0;
const startMover={isEditable:true,isDestroyed:false,get state(){return startMoveState;},
 view:{dispatch(tr:any){startMoveWrites++;startMoveState=startMoveState.apply(tr);}}} as any;
startMoveState=startMoveState.apply(startMoveState.tr.setSelection(TextSelection.create(startMoveState.doc,2)));
assert.equal(moveWaveBlocksToPage(startMover,2,"start"),true);
assert.equal(startMoveWrites,1);
assert.equal(startMoveState.doc.child(0).attrs.imageId,"safe-photo");
assert.equal(startMoveState.doc.child(1).type.name,"wavePageBreak");
assert.equal(startMoveState.doc.child(1).attrs.label,"destination");
assert.equal(startMoveState.doc.child(2).textContent,"alpha");
assert.equal(startMoveState.doc.child(3).textContent,"existing");
assert.equal(startMoveState.selection.$from.parent.textContent,"alpha");
assert.equal(startMoveState.doc.check(),undefined);
assert.equal(moveWaveBlocksToPage(startMover,2,"invalid" as any),false);
assert.equal(startMoveWrites,1);
let startCopyState=EditorState.create({schema,doc:startDestination}),startCopyWrites=0;
const startCopier={isEditable:true,isDestroyed:false,get state(){return startCopyState;},
 view:{dispatch(tr:any){startCopyWrites++;startCopyState=startCopyState.apply(tr);}}} as any;
startCopyState=startCopyState.apply(startCopyState.tr.setSelection(TextSelection.create(startCopyState.doc,2)));
assert.equal(copyWaveBlocksToPage(startCopier,2,"start"),true);
assert.equal(startCopyWrites,1);
assert.equal(startCopyState.doc.child(0).textContent,"alpha");
assert.equal(startCopyState.doc.child(1).attrs.imageId,"safe-photo");
assert.equal(startCopyState.doc.child(2).attrs.label,"destination");
assert.equal(startCopyState.doc.child(3).textContent,"alpha");
assert.equal(startCopyState.doc.child(4).textContent,"existing");
assert.equal(startCopyState.selection.$from.parent.textContent,"alpha");
assert.equal(startCopyState.doc.check(),undefined);
assert.equal(copyWaveBlocksToPage(startCopier,2,"invalid" as any),false);
assert.equal(startCopyWrites,1);
assert.ok(ui.includes('moveWaveBlocksToPage(editor,targetBlockPageNumber,"start")'));
assert.ok(ui.includes('copyWaveBlocksToPage(editor,targetBlockPageNumber,"start")'));

for(const command of [(ed:any)=>moveWaveBlocksToPage(ed,2,"start"),(ed:any)=>moveWaveBlocksToAdjacentPage(ed,"next")]){
 let soleState=EditorState.create({schema,doc:schema.nodes.doc.create(null,[p("only first"),mark("second"),p("keep")])});
 const soleEditor={isEditable:true,isDestroyed:false,get state(){return soleState;},view:{focus(){},dispatch(tr:any){soleState=soleState.apply(tr);}}} as any;
 soleState=soleState.apply(soleState.tr.setSelection(TextSelection.create(soleState.doc,3)));
 assert.equal(command(soleEditor),true);
 assert.equal(soleState.doc.child(0).type.name,"paragraph");
 assert.equal(soleState.doc.child(0).textContent,"");
 assert.equal(soleState.doc.child(1).attrs.label,"second");
 assert.equal(soleState.doc.child(2).textContent,"only first");
 assert.equal(soleState.selection.$from.parent.textContent,"only first");
 assert.equal(navigateWavePage(soleEditor,0),true);
 assert.equal(soleState.selection.from,1);
 assert.equal(topLevelPageRanges(soleState.doc).length,2);
 assert.equal(soleState.doc.check(),undefined);
}

// Transfer to a new page is a single undoable transaction, including divider.
for(const mode of ["move","copy"] as const){
 const photo=schema.nodes.waveImage.create({imageId:"preserved"});
 const original=schema.nodes.doc.create(null,[p("keep"),p("alpha"),photo,p("omega"),mark("next"),p("tail")]);
 let st=EditorState.create({schema,doc:original,plugins:[history()]}),transactions=0;
 const ed={isEditable:true,isDestroyed:false,get state(){return st;},view:{dispatch(tr:any){transactions++;st=st.apply(tr);}}} as any;
 const alpha=original.child(0).nodeSize+1,omega=alpha+original.child(1).nodeSize+photo.nodeSize;
 st=st.apply(st.tr.setSelection(TextSelection.create(st.doc,omega+2,alpha+1)));
 const originalText=st.doc.textContent;
 assert.equal(transferWaveBlocksToNewPage(ed,mode),true);
 assert.equal(transactions,1);
 const ranges=topLevelPageRanges(st.doc);
 assert.equal(ranges.length,3);
 assert.equal(st.doc.nodeAt(ranges[2].start)?.attrs.label,"next");
 const body=st.doc.content.cut(ranges[1].bodyStart,ranges[1].end);
 assert.deepEqual(body.content.map(n=>n.type.name),["paragraph","waveImage","paragraph"]);
 assert.equal(body.child(1).attrs.imageId,"preserved");
 assert.equal(st.selection.anchor,ranges[1].bodyStart+1+original.child(1).nodeSize+photo.nodeSize+2);
 assert.equal(st.selection.head,ranges[1].bodyStart+2);
 if(mode==="move")assert.equal(st.doc.textContent,originalText);
 assert.equal(st.doc.check(),undefined);
 assert.ok(undo(st,tr=>{st=st.apply(tr);}));
 assert.ok(st.doc.eq(original));
 assert.ok(redo(st,tr=>{st=st.apply(tr);}));
 const pagesNow=topLevelPageRanges(st.doc);
 st=st.apply(st.tr.setSelection(TextSelection.create(st.doc,pagesNow[0].bodyStart+1,pagesNow[1].bodyStart+1)));
 const unchanged=st.doc;
 assert.equal(transferWaveBlocksToNewPage(ed,mode),false);
 assert.ok(st.doc.eq(unchanged));
}
let whole=EditorState.create({schema,doc:schema.nodes.doc.create(null,[schema.nodes.waveImage.create({imageId:"only"}),mark("next"),p("tail")]),plugins:[history()]});
const wholeEd={isEditable:true,isDestroyed:false,get state(){return whole;},view:{dispatch(tr:any){whole=whole.apply(tr);}}} as any;
whole=whole.apply(whole.tr.setSelection(NodeSelection.create(whole.doc,0)));
assert.equal(transferWaveBlocksToNewPage(wholeEd,"move"),true);
assert.equal(whole.doc.child(0).type.name,"paragraph");
assert.equal(whole.doc.child(0).textContent,"");
assert.equal(whole.doc.child(2).attrs.imageId,"only");
assert.ok(whole.selection instanceof NodeSelection);
assert.equal(whole.doc.check(),undefined);
assert.ok(ui.includes('transferWaveBlocksToNewPage(editor,"move")'));
assert.ok(ui.includes('transferWaveBlocksToNewPage(editor,"copy")'));
