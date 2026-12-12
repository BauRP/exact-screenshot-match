import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {Schema} from "@tiptap/pm/model";
import {EditorState,TextSelection,NodeSelection} from "@tiptap/pm/state";
import {history,undo,redo} from "@tiptap/pm/history";
import {noteCurrentPage,findNamedPages,pageDisplayNames} from "../src/lib/note-outline";
import {duplicateCurrentPage,moveCurrentPage,moveCurrentPageToIndex,topLevelPageRanges,insertBlankPageAfter,insertBlankPagesAfter,insertBlankPageBefore,insertBlankPagesBefore,mergeCurrentPageWithNext,mergeFollowingWavePages,mergePrecedingWavePages,removeAllEmptyPages,removeEmptyCurrentPage,isEmptyPageBody,splitPageAtCaret,splitPageBeforeBlock,pageCopyLabel,validWavePageRange,mergeWavePageRange,duplicateWavePageRange,moveWavePageRange,removeEmptyWavePageRange,rememberNotePage,recalledNotePage,restoreRememberedNotePage} from "../src/lib/wave-page-actions";
const schema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"text*"},wavePageBreak:{group:"block",atom:true,attrs:{label:{default:""},autoLayout:{default:false}}},waveFold:{group:"block",content:"block+"},text:{group:"inline"}},marks:{}});
const p=(s:string)=>schema.nodes.paragraph.create(null,schema.text(s));
const page=(s:string)=>schema.nodes.wavePageBreak.create({label:s});
let state=EditorState.create({schema,doc:schema.nodes.doc.create(null,[p("one"),page("second"),p("two"),page("third"),p("three")])});
const editor={isEditable:true,isDestroyed:false,get state(){return state;},view:{dispatch(tr:any){state=state.apply(tr);}}} as any;
const choose=(index:number)=>{const pages=topLevelPageRanges(state.doc);state=state.apply(state.tr.setSelection(TextSelection.create(state.doc,pages[index].bodyStart+1)));};
assert.equal(topLevelPageRanges(state.doc).length,3);
choose(1);assert.equal(duplicateCurrentPage(editor),true);
assert.equal(topLevelPageRanges(state.doc).length,4);
assert.equal(state.doc.textContent,"onetwotwothree");
assert.ok(state.doc.textContent.includes("three"));
choose(2);assert.equal(moveCurrentPage(editor,"down"),true);
assert.equal(state.doc.textContent,"onetwothreetwo");
choose(3);assert.equal(moveCurrentPage(editor,"up"),true);
assert.equal(state.doc.textContent,"onetwotwothree");
choose(0);assert.equal(moveCurrentPage(editor,"up"),false);
const nested=schema.nodes.doc.create(null,[p("x"),schema.nodes.waveFold.create(null,[page("nested"),p("y")])]);
assert.equal(topLevelPageRanges(nested).length,1);
choose(1);
assert.equal(insertBlankPageAfter(editor),true);
assert.equal(topLevelPageRanges(state.doc).length,5);
choose(2);
assert.equal(removeEmptyCurrentPage(editor),true);
assert.equal(topLevelPageRanges(state.doc).length,4);
choose(1);
assert.equal(removeEmptyCurrentPage(editor),false);
choose(0);
assert.equal(insertBlankPageBefore(editor),true);
assert.equal(topLevelPageRanges(state.doc).length,5);
assert.equal(state.doc.textContent,"onetwotwothree");
choose(0);
assert.equal(mergeCurrentPageWithNext(editor),true);
assert.equal(topLevelPageRanges(state.doc).length,4);
choose(3);
assert.equal(mergeCurrentPageWithNext(editor),false);
choose(1);
assert.equal(insertBlankPageBefore(editor),true);
assert.equal(topLevelPageRanges(state.doc).length,5);
choose(1);
assert.equal(removeEmptyCurrentPage(editor),true);
assert.equal(topLevelPageRanges(state.doc).length,4);
console.log("Safe page duplication, merge and before/after insertion passed");

const beforeText=state.doc.textContent;
choose(0);assert.equal(insertBlankPageAfter(editor),true);
choose(1);assert.equal(insertBlankPageAfter(editor),true);
assert.equal(topLevelPageRanges(state.doc).length,6);
assert.equal(removeAllEmptyPages(editor),2);
assert.equal(topLevelPageRanges(state.doc).length,4);
assert.equal(state.doc.textContent,beforeText);
assert.equal(removeAllEmptyPages(editor),0);

const blankPara=schema.nodes.paragraph.create();
const white=(value:string)=>schema.nodes.paragraph.create(null,schema.text(value));
const nestedProtected=schema.nodes.waveFold.create(null,[white("   ")]);
const docBlank=schema.nodes.doc.create(null,[p("live"),page("blank"),white("   "),white("\t"),blankPara,
 page("protected"),nestedProtected,page("filled"),white("  important ")]);
let st=EditorState.create({schema,doc:docBlank});
const control={isEditable:true,isDestroyed:false,get state(){return st;},view:{dispatch(tr:any){st=st.apply(tr);}}} as any;
const candidate=topLevelPageRanges(st.doc)[1];
assert.equal(isEmptyPageBody(st.doc.content.cut(candidate.bodyStart,candidate.end)),true);
assert.equal(removeAllEmptyPages(control),1);
assert.equal(topLevelPageRanges(st.doc).length,3);
assert.equal(st.doc.textContent,"live     important ");
assert.equal(st.doc.content.child(2).type.name,"waveFold");
let pageLast=topLevelPageRanges(st.doc)[2];
st=st.apply(st.tr.setSelection(TextSelection.create(st.doc,pageLast.bodyStart+1)));
assert.equal(removeEmptyCurrentPage(control),false,"Text pages are protected");
const docSingle=schema.nodes.doc.create(null,[p("keep"),page("erase"),white(" "),blankPara]);
let single=EditorState.create({schema,doc:docSingle});
const controlSingle={isEditable:true,isDestroyed:false,get state(){return single;},view:{dispatch(tr:any){single=single.apply(tr);}}} as any;
const emptyPage=topLevelPageRanges(single.doc)[1];
single=single.apply(single.tr.setSelection(TextSelection.create(single.doc,emptyPage.bodyStart+1)));
assert.equal(removeEmptyCurrentPage(controlSingle),true);
assert.equal(single.doc.textContent,"keep");
// Imported or edited documents can contain two consecutive page dividers.
// A marker-only empty page must be removable without affecting the next page.
let onlyMarker=EditorState.create({schema,doc:schema.nodes.doc.create(null,[
 p("first"),page("marker-only"),page("last"),p("keep last")
])});
let markerEdits=0;
const onlyMarkerEditor={isEditable:true,isDestroyed:false,get state(){return onlyMarker;},
 view:{dispatch(tr:any){markerEdits++;onlyMarker=onlyMarker.apply(tr);}}} as any;
const markerAt=topLevelPageRanges(onlyMarker.doc)[1].start;
onlyMarker=onlyMarker.apply(onlyMarker.tr.setSelection(NodeSelection.create(onlyMarker.doc,markerAt)));
assert.equal(noteCurrentPage(onlyMarker.doc,onlyMarker.selection.from),2,
 "Navigation and page removal must agree on a selected divider");
assert.equal(removeEmptyCurrentPage(onlyMarkerEditor),true);
assert.equal(topLevelPageRanges(onlyMarker.doc).length,2);
assert.equal(onlyMarker.doc.textContent,"firstkeep last");
assert.equal(onlyMarker.doc.child(1).attrs.label,"last","The next page label must survive");
assert.equal(onlyMarker.doc.check(),undefined);
assert.equal(markerEdits,1,"Exactly one undoable edit for deleting a marker-only page");

const strongSchema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"text*"},
 wavePageBreak:{group:"block",atom:true,attrs:{label:{default:""}}},
 waveFold:{group:"block",content:"block+"},
 text:{group:"inline"}},marks:{strong:{}}});
const marks=strongSchema.marks.strong.create();
const textParagraph=strongSchema.nodes.paragraph.create(null,[
 strongSchema.text("abc"),strongSchema.text("DEF", [marks]),strongSchema.text("ghi")
]);
let splitState=EditorState.create({schema:strongSchema,doc:strongSchema.nodes.doc.create(null,[textParagraph])});
const splitEditor={isEditable:true,isDestroyed:false,get state(){return splitState;},
 view:{dispatch(tr:any){splitState=splitState.apply(tr);}}} as any;
splitState=splitState.apply(splitState.tr.setSelection(TextSelection.create(splitState.doc,4)));
assert.equal(splitPageAtCaret(splitEditor),true);
assert.equal(topLevelPageRanges(splitState.doc).length,2);
assert.equal(splitState.doc.child(0).textContent,"abc");
assert.equal(splitState.doc.child(2).textContent,"DEFghi");
assert.equal(splitState.doc.child(2).firstChild?.marks[0].type.name,"strong");
assert.equal(splitState.selection.$from.parent.textContent,"DEFghi");
assert.equal(splitState.doc.check(),undefined);
assert.equal(splitPageAtCaret(splitEditor),false,"Do not split at the start of a block");
const nestedDoc=strongSchema.nodes.doc.create(null,[
 strongSchema.nodes.waveFold.create(null,[strongSchema.nodes.paragraph.create(null,strongSchema.text("fold text"))])
]);
let nestState=EditorState.create({schema:strongSchema,doc:nestedDoc});
nestState=nestState.apply(nestState.tr.setSelection(TextSelection.create(nestState.doc,3)));
const nestedEditor={isEditable:true,isDestroyed:false,get state(){return nestState;},
 view:{dispatch(tr:any){nestState=nestState.apply(tr);}}} as any;
assert.equal(splitPageAtCaret(nestedEditor),false,"Nested sections must remain intact");
assert.equal(nestState.doc.check(),undefined);
// A page split inside a checked task must not create duplicate completed tasks.
const taskSchema=new Schema({nodes:{doc:{content:"block+"},
 paragraph:{group:"block",content:"text*"},wavePageBreak:{group:"block",atom:true},
 waveChecklistItem:{group:"block",content:"text*",attrs:{done:{default:false},shape:{default:"square"},textDirection:{default:"ltr"}}},
 text:{group:"inline"}},marks:{strong:{}}});
const savedTask=taskSchema.nodes.waveChecklistItem.create({done:true,shape:"diamond",textDirection:"rtl"},
 taskSchema.text("שלום",[taskSchema.marks.strong.create()]));
let taskState=EditorState.create({schema:taskSchema,doc:taskSchema.nodes.doc.create(null,[savedTask])});
let taskEdits=0;
const taskEditor={isEditable:true,isDestroyed:false,get state(){return taskState;},
 view:{dispatch(tr:any){taskEdits++;taskState=taskState.apply(tr);}}} as any;
taskState=taskState.apply(taskState.tr.setSelection(TextSelection.create(taskState.doc,3)));
assert.equal(splitPageAtCaret(taskEditor),false);
assert.equal(taskEdits,0);
assert.equal(taskState.doc.childCount,1);
assert.equal(taskState.doc.child(0).attrs.done,true);
assert.equal(taskState.doc.child(0).attrs.textDirection,"rtl");
assert.equal(taskState.doc.child(0).firstChild?.marks[0].type.name,"strong");
assert.equal(taskState.doc.check(),undefined);
// A multi-page selection is not a single active page. Never apply a page
// action merely to the first selected page while the rest is selected too.
let crossState=EditorState.create({schema,doc:schema.nodes.doc.create(null,[
 p("first page"),page("second"),p("second page"),page("third"),p("third page")
])});
let crossDispatches=0;
const crossEditor={isEditable:true,isDestroyed:false,get state(){return crossState;},
 view:{dispatch(tr:any){crossDispatches++;crossState=crossState.apply(tr);}}} as any;
const crossPages=topLevelPageRanges(crossState.doc);
crossState=crossState.apply(crossState.tr.setSelection(TextSelection.create(
 crossState.doc,crossPages[1].bodyStart+1,crossPages[2].bodyStart+2
)));
const beforeCross=JSON.stringify(crossState.doc.toJSON());
for(const action of [
 ()=>duplicateCurrentPage(crossEditor),
 ()=>moveCurrentPage(crossEditor,"down"),
 ()=>insertBlankPageAfter(crossEditor),
 ()=>insertBlankPageBefore(crossEditor),
 ()=>mergeCurrentPageWithNext(crossEditor),
 ()=>removeEmptyCurrentPage(crossEditor)
])assert.equal(action(),false,"A cross-page selection cannot edit one guessed page");
assert.equal(crossDispatches,0);
assert.equal(JSON.stringify(crossState.doc.toJSON()),beforeCross);
assert.deepEqual(topLevelPageRanges(crossState.doc).map(x=>x.start),crossPages.map(x=>x.start));
// A text range entirely within page 2 remains eligible for normal actions.
crossState=crossState.apply(crossState.tr.setSelection(TextSelection.create(
 crossState.doc,crossPages[1].bodyStart+1,crossPages[1].end
)));
assert.equal(duplicateCurrentPage(crossEditor),true);
assert.equal(crossDispatches,1);
assert.equal(topLevelPageRanges(crossState.doc).length,4);
assert.equal(crossState.doc.check(),undefined);

// Empty pages must not erase saved formatting, RTL or manually styled spaces.
// The page-delete command may remove only truly default blank paragraphs.
const styledSchema=new Schema({nodes:{
 doc:{content:"block+"},
 paragraph:{group:"block",content:"text*",attrs:{
  textDirection:{default:"ltr"},textAlign:{default:"left"}
 }},
 wavePageBreak:{group:"block",atom:true,attrs:{label:{default:""}}},
 text:{group:"inline"}
},marks:{strong:{}}});
const pStyled=(value:string,dir:"rtl"|"ltr"="ltr",bold=false)=>
 styledSchema.nodes.paragraph.create({textDirection:dir},
 value?styledSchema.text(value,bold?[styledSchema.marks.strong.create()]:[]):undefined);
const divStyled=(name:string)=>styledSchema.nodes.wavePageBreak.create({label:name});
let styledState=EditorState.create({schema:styledSchema,doc:styledSchema.nodes.doc.create(null,[
 pStyled("KEEP"),divStyled("RTL blank"),pStyled("", "rtl"),
 divStyled("Formatted spaces"),pStyled("  ","ltr",true),
 divStyled("Plain empty"),pStyled("  "),
 divStyled("Real text"),pStyled("still here")
])});
let styledWrites=0;
const styledEditor={isEditable:true,isDestroyed:false,get state(){return styledState;},
 view:{dispatch(tr:any){styledWrites++;styledState=styledState.apply(tr);}}} as any;
const beforeStyled=topLevelPageRanges(styledState.doc);
assert.equal(isEmptyPageBody(styledState.doc.content.cut(beforeStyled[1].bodyStart,beforeStyled[1].end)),false);
assert.equal(isEmptyPageBody(styledState.doc.content.cut(beforeStyled[2].bodyStart,beforeStyled[2].end)),false);
assert.equal(isEmptyPageBody(styledState.doc.content.cut(beforeStyled[3].bodyStart,beforeStyled[3].end)),true);
assert.equal(removeAllEmptyPages(styledEditor),1);
assert.equal(styledWrites,1,"Removing all genuinely empty pages is one Undo transaction");
assert.equal(topLevelPageRanges(styledState.doc).length,4);
assert.equal(styledState.doc.child(2).attrs.textDirection,"rtl");
assert.equal(styledState.doc.child(4).firstChild?.marks[0].type.name,"strong");
assert.ok(styledState.doc.textContent.includes("still here"));
assert.equal(styledState.doc.check(),undefined);

// Moving a page should move the user's cursor and selection with that page,
// not leave the cursor on whatever page inherits the original screen position.
let following=EditorState.create({schema,doc:schema.nodes.doc.create(null,[
 p("intro"),page("A"),p("alpha"),page("B"),p("beta"),page("C"),p("gamma")
])});
let moves=0;
const followingEditor={isEditable:true,isDestroyed:false,get state(){return following;},
 view:{dispatch(tr:any){moves++;following=following.apply(tr);}}} as any;
const pageB=topLevelPageRanges(following.doc)[2];
following=following.apply(following.tr.setSelection(TextSelection.create(following.doc,pageB.bodyStart+2)));
assert.equal(following.selection.$from.parent.textContent,"beta");
assert.equal(moveCurrentPage(followingEditor,"up"),true);
assert.equal(following.selection.$from.parent.textContent,"beta","Caret must follow page B upwards");
assert.equal(noteCurrentPage(following.doc,following.selection.from),2);
assert.equal(moveCurrentPage(followingEditor,"down"),true);
assert.equal(following.selection.$from.parent.textContent,"beta","Caret must follow page B downwards");
assert.equal(noteCurrentPage(following.doc,following.selection.from),3);
assert.equal(moves,2);
assert.equal(following.doc.textContent,"introalphabetagamma");
assert.equal(following.doc.check(),undefined);
const selectedPageB=topLevelPageRanges(following.doc)[2].start;
following=following.apply(following.tr.setSelection(NodeSelection.create(following.doc,selectedPageB)));
assert.equal(moveCurrentPage(followingEditor,"up"),true);
assert.ok(following.selection instanceof NodeSelection,"Selected page divider remains selected");
assert.equal((following.selection as NodeSelection).node.attrs.label,"B");
assert.equal(noteCurrentPage(following.doc,following.selection.from),2);
assert.equal(following.doc.check(),undefined);

// Duplicating an explicit page relocates the caret into the copy. Repeating
// duplicates the copy, not an unrelated original page.
let duplicateState=EditorState.create({schema,doc:schema.nodes.doc.create(null,[
 p("intro"),page("marked"),p("original"),page("tail"),p("tail body")
])});
const dupEditor={isEditable:true,isDestroyed:false,get state(){return duplicateState;},
 view:{dispatch(tr:any){duplicateState=duplicateState.apply(tr);}}} as any;
let dupRanges=topLevelPageRanges(duplicateState.doc);
duplicateState=duplicateState.apply(duplicateState.tr.setSelection(TextSelection.create(
 duplicateState.doc,dupRanges[1].bodyStart+3
)));
assert.equal(duplicateCurrentPage(dupEditor),true);
assert.equal(duplicateState.selection.$from.parent.textContent,"original");
assert.equal(noteCurrentPage(duplicateState.doc,duplicateState.selection.from),3);
assert.equal(duplicateCurrentPage(dupEditor),true);
assert.equal(noteCurrentPage(duplicateState.doc,duplicateState.selection.from),4);
assert.equal(topLevelPageRanges(duplicateState.doc).length,5);
assert.equal(duplicateState.doc.check(),undefined);
const sourcePages=topLevelPageRanges(duplicateState.doc);
duplicateState=duplicateState.apply(duplicateState.tr.setSelection(NodeSelection.create(duplicateState.doc,sourcePages[1].start)));
assert.equal(duplicateCurrentPage(dupEditor),true);
assert.ok(duplicateState.selection instanceof NodeSelection);
assert.equal((duplicateState.selection as NodeSelection).node.type.name,"wavePageBreak");
assert.ok(String((duplicateState.selection as NodeSelection).node.attrs.label).includes("копия"));

// Move named pages to an arbitrary position while keeping selections inside.
let jumpState=EditorState.create({schema,doc:schema.nodes.doc.create(null,[
 p("intro"),page("A"),p("alpha"),page("B"),p("beta"),page("C"),p("gamma")
])});
let jumpEdits=0;
const jumpEditor={isEditable:true,isDestroyed:false,get state(){return jumpState;},
 view:{dispatch(tr:any){jumpEdits++;jumpState=jumpState.apply(tr);}}} as any;
const jumpB=topLevelPageRanges(jumpState.doc)[2];
jumpState=jumpState.apply(jumpState.tr.setSelection(TextSelection.create(jumpState.doc,jumpB.bodyStart+2)));
assert.equal(moveCurrentPageToIndex(jumpEditor,1),true);
assert.equal(jumpEdits,1);
assert.deepEqual(topLevelPageRanges(jumpState.doc).slice(1).map(p=>jumpState.doc.nodeAt(p.start)?.attrs.label),["B","A","C"]);
assert.equal(jumpState.selection.$from.parent.textContent,"beta");
assert.equal(noteCurrentPage(jumpState.doc,jumpState.selection.from),2);
assert.equal(moveCurrentPageToIndex(jumpEditor,3),true);
assert.deepEqual(topLevelPageRanges(jumpState.doc).slice(1).map(p=>jumpState.doc.nodeAt(p.start)?.attrs.label),["A","C","B"]);
assert.equal(jumpState.selection.$from.parent.textContent,"beta");
assert.equal(noteCurrentPage(jumpState.doc,jumpState.selection.from),4);
for(const invalid of [0,4,3])assert.equal(moveCurrentPageToIndex(jumpEditor,invalid),false);
assert.equal(jumpEdits,2);
assert.equal(jumpState.doc.check(),undefined);

import {mergeCurrentPageWithPrevious} from "../src/lib/wave-page-actions";
let stateMerge=EditorState.create({schema,doc:schema.nodes.doc.create(null,[
 p("one"),page("two"),p("two body"),page("three"),p("three body")
])});
let mergeWrites=0;
const mergeEd={isEditable:true,isDestroyed:false,get state(){return stateMerge;},
 view:{dispatch(tr:any){mergeWrites++;stateMerge=stateMerge.apply(tr);}}} as any;
const mergeRanges=topLevelPageRanges(stateMerge.doc);
stateMerge=stateMerge.apply(stateMerge.tr.setSelection(TextSelection.create(
 stateMerge.doc,mergeRanges[1].bodyStart+2,mergeRanges[2].bodyStart+2)));
assert.equal(mergeCurrentPageWithPrevious(mergeEd),false);
assert.equal(mergeWrites,0);
stateMerge=stateMerge.apply(stateMerge.tr.setSelection(TextSelection.create(stateMerge.doc,mergeRanges[1].bodyStart+2)));
assert.equal(mergeCurrentPageWithPrevious(mergeEd),true);
assert.equal(mergeWrites,1);
assert.equal(stateMerge.doc.textContent,"onetwo bodythree body");
assert.equal(topLevelPageRanges(stateMerge.doc).length,2);
assert.equal(stateMerge.doc.nodeAt(topLevelPageRanges(stateMerge.doc)[1].start)?.attrs.label,"three");
assert.equal(stateMerge.doc.check(),undefined);

const batchOriginal=schema.nodes.doc.create(null,[p("intro"),page("keep"),p("saved")]);
let batchState=EditorState.create({schema,doc:batchOriginal}),batchWrites=0;
const batchEditor={isEditable:true,isDestroyed:false,get state(){return batchState;},
 view:{dispatch(tr:any){batchWrites++;batchState=batchState.apply(tr);}}} as any;
batchState=batchState.apply(batchState.tr.setSelection(TextSelection.create(batchState.doc,2)));
assert.equal(insertBlankPagesAfter(batchEditor,3),true);
assert.equal(topLevelPageRanges(batchState.doc).length,5);
assert.equal(batchWrites,1);
assert.equal(batchState.doc.textContent,"introsaved");
assert.equal(batchState.doc.lastChild?.textContent,"saved");
assert.equal(batchState.doc.nodeAt(topLevelPageRanges(batchState.doc)[4].start)?.attrs.label,"keep");
for(const invalid of [0,1,6,2.5,NaN])assert.equal(insertBlankPagesAfter(batchEditor,invalid),false);
assert.equal(batchWrites,1);
assert.equal(batchState.doc.check(),undefined);
let batchCross=EditorState.create({schema,doc:batchOriginal});
const beforeBatchCross=JSON.stringify(batchCross.doc.toJSON());
batchCross=batchCross.apply(batchCross.tr.setSelection(TextSelection.create(batchCross.doc,2,topLevelPageRanges(batchCross.doc)[1].bodyStart+2)));
const batchCrossEditor={isEditable:true,isDestroyed:false,get state(){return batchCross;},
 view:{dispatch(){throw Error("Cross-page must be rejected");}}} as any;
assert.equal(insertBlankPagesAfter(batchCrossEditor,3),false);
assert.equal(JSON.stringify(batchCross.doc.toJSON()),beforeBatchCross);

const editorUi=readFileSync("src/routes/editor.$id.tsx","utf8");
assert.ok(editorUi.includes('aria-label="Добавить пять пустых страниц после текущей"'));
assert.ok(editorUi.includes("insertBlankPagesAfter(editor,5)"));
let fiveState=EditorState.create({schema,doc:batchOriginal}),fiveWrites=0;
const fiveEditor={isEditable:true,isDestroyed:false,get state(){return fiveState;},
 view:{dispatch(tr:any){fiveWrites++;fiveState=fiveState.apply(tr);}}} as any;
fiveState=fiveState.apply(fiveState.tr.setSelection(TextSelection.create(fiveState.doc,2)));
assert.equal(insertBlankPagesAfter(fiveEditor,5),true);
assert.equal(topLevelPageRanges(fiveState.doc).length,7);
assert.equal(fiveWrites,1);
assert.equal(fiveState.doc.textContent,"introsaved");
assert.equal(fiveState.doc.check(),undefined);

const originalPrepend=schema.nodes.doc.create(null,[p("first"),page("Keep second"),p("second")]);
let prependState=EditorState.create({schema,doc:originalPrepend}),prependEdits=0;
const prependEditor={isEditable:true,isDestroyed:false,get state(){return prependState;},
 view:{dispatch(tr:any){prependEdits++;prependState=prependState.apply(tr);}}} as any;
prependState=prependState.apply(prependState.tr.setSelection(TextSelection.create(prependState.doc,2)));
assert.equal(insertBlankPagesBefore(prependEditor,3),true);
assert.equal(prependEdits,1);
assert.equal(topLevelPageRanges(prependState.doc).length,5);
assert.equal(prependState.doc.textContent,"firstsecond");
assert.equal(prependState.selection.from,1);
assert.equal(prependState.doc.nodeAt(topLevelPageRanges(prependState.doc)[4].start)?.attrs.label,"Keep second");
assert.equal(prependState.doc.check(),undefined);
for(const invalid of [-1,0,1,6,2.3,NaN])assert.equal(insertBlankPagesBefore(prependEditor,invalid),false);
assert.equal(prependEdits,1);
let namedBeforeState=EditorState.create({schema,doc:originalPrepend}),namedWrites=0;
const namedEditor={isEditable:true,isDestroyed:false,get state(){return namedBeforeState;},
 view:{dispatch(tr:any){namedWrites++;namedBeforeState=namedBeforeState.apply(tr);}}} as any;
const namedRange=topLevelPageRanges(namedBeforeState.doc)[1];
namedBeforeState=namedBeforeState.apply(namedBeforeState.tr.setSelection(TextSelection.create(namedBeforeState.doc,namedRange.bodyStart+1)));
assert.equal(insertBlankPagesBefore(namedEditor,5),true);
assert.equal(namedWrites,1);
assert.equal(topLevelPageRanges(namedBeforeState.doc).length,7);
assert.equal(namedBeforeState.doc.textContent,originalPrepend.textContent);
assert.equal(namedBeforeState.doc.nodeAt(topLevelPageRanges(namedBeforeState.doc)[6].start)?.attrs.label,"Keep second");
assert.equal(namedBeforeState.doc.check(),undefined);
let spanningBeforeState=EditorState.create({schema,doc:originalPrepend}),crossBeforeWrites=0;
const spanEditor={isEditable:true,isDestroyed:false,get state(){return spanningBeforeState;},
 view:{dispatch(){crossBeforeWrites++;}}} as any;
spanningBeforeState=spanningBeforeState.apply(spanningBeforeState.tr.setSelection(TextSelection.create(
 spanningBeforeState.doc,2,topLevelPageRanges(spanningBeforeState.doc)[1].bodyStart+2)));
assert.equal(insertBlankPagesBefore(spanEditor,3),false);
assert.equal(crossBeforeWrites,0);
assert.deepEqual(spanningBeforeState.doc.toJSON(),originalPrepend.toJSON());
const beforeUi=readFileSync("src/routes/editor.$id.tsx","utf8");
for(const marker of ['aria-label="Добавить три пустые страницы перед текущей"',
 'aria-label="Добавить пять пустых страниц перед текущей"',
 'insertBlankPagesBefore(editor,3)','insertBlankPagesBefore(editor,5)'])assert.ok(beforeUi.includes(marker),marker);

const originalBlocks=schema.nodes.doc.create(null,[p("first"),schema.nodes.waveFold.create(null,[p("nested")]),p("last")]);
let blockState=EditorState.create({schema,doc:originalBlocks,plugins:[history()]});
const blockEditor={isEditable:true,isDestroyed:false,get state(){return blockState;},view:{dispatch(tr:any){blockState=blockState.apply(tr);}}} as any;
const foldAt=originalBlocks.child(0).nodeSize;
blockState=blockState.apply(blockState.tr.setSelection(NodeSelection.create(blockState.doc,foldAt)));
assert.equal(splitPageBeforeBlock(blockEditor),true);
assert.equal(topLevelPageRanges(blockState.doc).length,2);
assert.ok(blockState.selection instanceof NodeSelection);
assert.equal((blockState.selection as NodeSelection).node.type.name,"waveFold");
assert.equal(blockState.doc.textContent,originalBlocks.textContent);
assert.equal(splitPageBeforeBlock(blockEditor),false,"Already first block");
assert.equal(undo(blockState,tr=>{blockState=blockState.apply(tr);}),true);
assert.deepEqual(blockState.doc.toJSON(),originalBlocks.toJSON());
assert.equal(redo(blockState,tr=>{blockState=blockState.apply(tr);}),true);
assert.equal(topLevelPageRanges(blockState.doc).length,2);
assert.equal(blockState.doc.check(),undefined);
assert.equal(pageCopyLabel("А".repeat(80)," — копия 3").length,80);
assert.ok(pageCopyLabel("А".repeat(80)," — копия 3").endsWith(" — копия 3"));
assert.equal(pageCopyLabel("A".repeat(71)+"😀"," — копия").includes("\uD83D —"),false);
assert.ok(editorUi.includes("splitPageBeforeBlock(editor)"));

// Split a page at a selected top-level group, including reversed selections.
const groupedOriginal=schema.nodes.doc.create(null,[p("keep"),p("alpha"),p("beta"),page("next"),p("tail")]);
let grouped=EditorState.create({schema,doc:groupedOriginal,plugins:[history()]});
const groupedEditor={isEditable:true,isDestroyed:false,get state(){return grouped;},view:{dispatch(tr:any){grouped=grouped.apply(tr);}}} as any;
const alpha=groupedOriginal.child(0).nodeSize+2;
const beta=groupedOriginal.child(0).nodeSize+groupedOriginal.child(1).nodeSize+3;
grouped=grouped.apply(grouped.tr.setSelection(TextSelection.create(grouped.doc,beta,alpha)));
assert.equal(splitPageBeforeBlock(groupedEditor),true);
assert.equal(topLevelPageRanges(grouped.doc).length,3);
assert.equal(grouped.doc.textContent,groupedOriginal.textContent);
assert.equal(grouped.selection.anchor,beta+1);
assert.equal(grouped.selection.head,alpha+1);
assert.equal(grouped.doc.check(),undefined);
assert.equal(undo(grouped,tr=>{grouped=grouped.apply(tr);}),true);
assert.ok(grouped.doc.eq(groupedOriginal));
assert.equal(redo(grouped,tr=>{grouped=grouped.apply(tr);}),true);
const groupPages=topLevelPageRanges(grouped.doc);
grouped=grouped.apply(grouped.tr.setSelection(TextSelection.create(grouped.doc,groupPages[1].bodyStart+1,groupPages[2].bodyStart+2)));
const unchangedGroup=grouped.doc;
assert.equal(splitPageBeforeBlock(groupedEditor),false);
assert.ok(grouped.doc.eq(unchangedGroup));

// Multiple page merges remove only the chosen top-level dividers and can
// be undone in one operation. Nested dividers and later pages stay intact.
const multiDoc=schema.nodes.doc.create(null,[p("A"),page("B"),p("B"),page("C"),
 schema.nodes.waveFold.create(null,[page("nested"),p("C")]),page("D"),p("D"),page("E"),p("E")]);
let multiState=EditorState.create({schema,doc:multiDoc,plugins:[history()]});
let multiWrites=0;
const multiEditor={isEditable:true,isDestroyed:false,get state(){return multiState;},view:{dispatch(tr:any){multiWrites++;multiState=multiState.apply(tr);}}} as any;
assert.equal(mergeFollowingWavePages(multiEditor,2),true);
assert.equal(multiWrites,1);
assert.equal(topLevelPageRanges(multiState.doc).length,3);
assert.equal(multiState.doc.textContent,"ABCDE");
assert.equal(multiState.doc.child(2).firstChild?.attrs.label,"nested");
assert.equal(undo(multiState,tr=>{multiState=multiState.apply(tr);}),true);
assert.ok(multiState.doc.eq(multiDoc));
assert.equal(redo(multiState,tr=>{multiState=multiState.apply(tr);}),true);
assert.equal(mergeFollowingWavePages(multiEditor,3),false);
assert.equal(multiWrites,1);
let emojiState=EditorState.create({schema,doc:schema.nodes.doc.create(null,[p("A😀B")])});
const emojiEditor={isEditable:true,isDestroyed:false,get state(){return emojiState;},view:{dispatch(tr:any){emojiState=emojiState.apply(tr);}}} as any;
emojiState=emojiState.apply(emojiState.tr.setSelection(TextSelection.create(emojiState.doc,3)));
assert.equal(splitPageAtCaret(emojiEditor),false);
assert.equal(emojiState.doc.textContent,"A😀B");
emojiState=emojiState.apply(emojiState.tr.setSelection(TextSelection.create(emojiState.doc,4)));
assert.equal(splitPageAtCaret(emojiEditor),true);
assert.equal(emojiState.doc.textContent,"A😀B");

// Reverse-direction multi-page merge uses the same boundaries. Keep the
// earlier first page, surviving named page and later page unchanged.
let previousState=EditorState.create({schema,doc:multiDoc,plugins:[history()]});
const previousEditor={isEditable:true,isDestroyed:false,get state(){return previousState;},view:{dispatch(tr:any){previousState=previousState.apply(tr);}}} as any;
const previousRanges=topLevelPageRanges(previousState.doc);
previousState=previousState.apply(previousState.tr.setSelection(TextSelection.create(previousState.doc,previousRanges[3].bodyStart+1)));
assert.equal(mergePrecedingWavePages(previousEditor,2),true);
assert.equal(topLevelPageRanges(previousState.doc).length,3);
assert.equal(previousState.doc.textContent,"ABCDE");
assert.equal(previousState.doc.child(1).attrs.label,"B");
assert.equal(previousState.doc.child(previousState.doc.childCount-2).attrs.label,"E");
assert.equal(previousState.selection.$from.parent.textContent,"D");
assert.equal(undo(previousState,tr=>{previousState=previousState.apply(tr);}),true);
assert.ok(previousState.doc.eq(multiDoc));
assert.equal(mergePrecedingWavePages(previousEditor,3),true);
assert.equal(topLevelPageRanges(previousState.doc).length,2);
assert.equal(previousState.doc.textContent,"ABCDE");

 // Explicit intervals: preserve top-level and nested boundaries, text,
 // marks and selection; invalid ranges must not dispatch partial edits.
const rangeDoc=schema.nodes.doc.create(null,[p("A"),page("Бета"),p("B"),page("Ёлка"),
 schema.nodes.waveFold.create(null,[page("private nested"),p("C")]),page("Дельта"),p("D"),page("Эпсилон"),p("E")]);
let rangeState=EditorState.create({schema,doc:rangeDoc,plugins:[history()]});
let rangeWrites=0;
const rangeEditor={isEditable:true,isDestroyed:false,get state(){return rangeState;},view:{dispatch(tr:any){rangeWrites++;rangeState=rangeState.apply(tr);}}} as any;
assert.deepEqual(findNamedPages(rangeDoc,"елка"),[{index:2,name:"Ёлка"}]);
assert.deepEqual(findNamedPages(rangeDoc,"4 дельта"),[{index:3,name:"Дельта"}]);
assert.deepEqual(findNamedPages(rangeDoc,"private nested"),[]);
assert.equal(findNamedPages(rangeDoc,"").length,5);
assert.equal(validWavePageRange(5,1,3,"move",2),true);
assert.equal(validWavePageRange(5,0,1,"move",2),false);
assert.equal(validWavePageRange(5,1,3,"move",3),false);
assert.equal(validWavePageRange(5,1,1,"merge"),false);
assert.equal(validWavePageRange(5,1,Infinity,"copy"),false);
assert.equal(mergeWavePageRange(rangeEditor,1,3),true);
assert.equal(rangeWrites,1);
assert.deepEqual(pageDisplayNames(rangeState.doc),["Страница 1","Бета","Эпсилон"]);
assert.equal(rangeState.doc.textContent,"ABCDE");
assert.equal(rangeState.doc.child(3).firstChild?.attrs.label,"private nested");
assert.equal(undo(rangeState,tr=>{rangeState=rangeState.apply(tr);}),true);
assert.ok(rangeState.doc.eq(rangeDoc));
assert.equal(duplicateWavePageRange(rangeEditor,0,2),true);
assert.equal(rangeWrites,2);
assert.equal(rangeState.doc.textContent,"ABCABCDE");
assert.deepEqual(pageDisplayNames(rangeState.doc),["Страница 1","Бета","Ёлка","Страница 1 — копия","Бета — копия","Ёлка — копия","Дельта","Эпсилон"]);
assert.equal(rangeState.doc.child(10).firstChild?.attrs.label,"private nested");
assert.equal(undo(rangeState,tr=>{rangeState=rangeState.apply(tr);}),true);
assert.ok(rangeState.doc.eq(rangeDoc));
const rangePositions=topLevelPageRanges(rangeState.doc);
rangeState=rangeState.apply(rangeState.tr.setSelection(TextSelection.create(rangeState.doc,rangePositions[1].bodyStart+1)));
assert.equal(moveWavePageRange(rangeEditor,1,2,3),true);
assert.equal(rangeWrites,3);
assert.deepEqual(pageDisplayNames(rangeState.doc),["Страница 1","Дельта","Эпсилон","Бета","Ёлка"]);
assert.equal(rangeState.doc.textContent,"ADEBC");
assert.equal(rangeState.selection.$from.parent.textContent,"B");
assert.equal(undo(rangeState,tr=>{rangeState=rangeState.apply(tr);}),true);
assert.ok(rangeState.doc.eq(rangeDoc));
assert.equal(moveWavePageRange(rangeEditor,3,4,1),true);
assert.equal(rangeState.doc.textContent,"ADEBC");
assert.equal(rangeWrites,4);
assert.equal(mergeWavePageRange(rangeEditor,3,8),false);
assert.equal(moveWavePageRange(rangeEditor,0,2,1),false);
assert.equal(duplicateWavePageRange(rangeEditor,-1,0),false);
assert.equal(rangeWrites,4);
assert.ok(editorUi.includes("editor.state.doc!==pageRange.doc"));
assert.ok(editorUi.includes("findNamedPages(editor.state.doc,pageQuery)"));
assert.ok(editorUi.includes("moveWavePageRange(editor,first,last,pageRange.target-1)"));

const emptyRangeDoc=schema.nodes.doc.create(null,[schema.nodes.paragraph.create(),page("outside blank"),schema.nodes.paragraph.create(),page("selected blank"),schema.nodes.paragraph.create(),page("protected"),p("Keep"),page("selected blank 2"),schema.nodes.paragraph.create(),page("outside last"),schema.nodes.paragraph.create()]);
let emptyRangeState=EditorState.create({schema,doc:emptyRangeDoc,plugins:[history()]});
let emptyRangeWrites=0;
const emptyRangeEditor={isEditable:true,isDestroyed:false,get state(){return emptyRangeState;},view:{dispatch(tr:any){emptyRangeWrites++;emptyRangeState=emptyRangeState.apply(tr);}}} as any;
assert.equal(removeEmptyWavePageRange(emptyRangeEditor,2,4),2);
assert.equal(emptyRangeWrites,1);
assert.deepEqual(pageDisplayNames(emptyRangeState.doc),["Страница 1","outside blank","protected","outside last"]);
assert.equal(emptyRangeState.doc.textContent,"Keep");
assert.equal(undo(emptyRangeState,tr=>{emptyRangeState=emptyRangeState.apply(tr);}),true);
assert.ok(emptyRangeState.doc.eq(emptyRangeDoc));
assert.equal(removeEmptyWavePageRange(emptyRangeEditor,0,0),0);
assert.equal(removeEmptyWavePageRange(emptyRangeEditor,3,3),0);
assert.equal(emptyRangeWrites,1);

rememberNotePage("saved-note",100,2,5);
assert.equal(recalledNotePage("saved-note",100,5),2);
assert.equal(recalledNotePage("saved-note",101,5),0);
assert.equal(recalledNotePage("saved-note",100,4),0);
assert.equal(recalledNotePage("other-note",100,5),0);
rememberNotePage("saved-note",100,9,5);
assert.equal(recalledNotePage("saved-note",100,5),2);
let restoredPageState=EditorState.create({schema,doc:rangeDoc,plugins:[history()]});
let restoreFocused=0;
const restorePageEditor={isDestroyed:false,isEditable:true,get state(){return restoredPageState;},view:{dispatch(tr:any){assert.equal(tr.getMeta("addToHistory"),false);restoredPageState=restoredPageState.apply(tr);},focus(){restoreFocused++;}}} as any;
assert.equal(restoreRememberedNotePage(restorePageEditor,"saved-note",100),true);
assert.equal(noteCurrentPage(restoredPageState.doc,restoredPageState.selection.from),3);
assert.equal(restoreFocused,0);
assert.ok(restoredPageState.doc.eq(rangeDoc));
assert.equal(undo(restoredPageState),false);
assert.equal(restoreRememberedNotePage(restorePageEditor,"saved-note",101),false);
for(let i=0;i<100;i++)rememberNotePage("test-memory-"+i,100,1,2);
assert.equal(recalledNotePage("saved-note",100,5),0);
assert.ok(editorUi.includes("restoreRememberedNotePage(editor,note.id,note.updatedAt)"));
assert.ok(editorUi.includes("rememberNotePage(savedNote.id,savedNote.updatedAt,savedPage,savedPageCount,savedCaret)"));

const caretDoc=schema.nodes.doc.create(null,[p("First"),page("Second"),p("abcdef")]);
let caretState=EditorState.create({schema,doc:caretDoc,plugins:[history()]});
const caretEditor={isDestroyed:false,isEditable:true,get state(){return caretState;},view:{dispatch(tr:any){assert.equal(tr.getMeta("addToHistory"),false);caretState=caretState.apply(tr);},focus(){throw Error("Keyboard must stay closed");}}} as any;
const caretPos=topLevelPageRanges(caretDoc)[1].bodyStart+3;
rememberNotePage("caret-note",10,1,2,caretPos);
assert.equal(restoreRememberedNotePage(caretEditor,"caret-note",10),true);
assert.equal(caretState.selection.from,caretPos);
assert.equal(caretState.selection.empty,true);
assert.ok(caretState.doc.eq(caretDoc));
assert.equal(undo(caretState),false);
rememberNotePage("caret-note",10,0,2,3);
assert.equal(restoreRememberedNotePage(caretEditor,"caret-note",10),true);
assert.equal(caretState.selection.from,3);
rememberNotePage("caret-note",10,1,2,9999);
assert.equal(restoreRememberedNotePage(caretEditor,"caret-note",10),true);
assert.equal(noteCurrentPage(caretState.doc,caretState.selection.from),2);
assert.equal(restoreRememberedNotePage(caretEditor,"caret-note",11),false);

// Simulate a fresh process with the same local preferences, without a device.
import {NotePageMemory,NOTE_PAGE_MEMORY_KEY} from "../src/lib/note-page-memory";
const pageStorage=new Map<string,string>();
const pageStore={getItem:(key:string)=>pageStorage.get(key)??null,setItem:(key:string,value:string)=>{pageStorage.set(key,value);},removeItem:(key:string)=>{pageStorage.delete(key);}};
const firstSession=new NotePageMemory(()=>pageStore);
firstSession.remember("durable-note",123,1,3,17);
const secondSession=new NotePageMemory(()=>pageStore);
assert.deepEqual(secondSession.recall("durable-note",123,3),{updatedAt:123,page:1,pageCount:3,caret:17});
assert.equal(secondSession.recall("durable-note",124,3),undefined);
assert.equal(secondSession.recall("durable-note",123,2),undefined);
secondSession.remember("other-note",1,0,1);
firstSession.forget(["durable-note"]);
assert.equal(secondSession.recall("durable-note",123,3),undefined);
assert.equal(secondSession.recall("other-note",1,1)?.page,0);
pageStore.setItem(NOTE_PAGE_MEMORY_KEY,JSON.stringify([["invalid id",{updatedAt:1,page:0,pageCount:1}],["bad",{updatedAt:1,page:4,pageCount:1}]]));
assert.equal(new NotePageMemory(()=>pageStore).recall("bad",1,1),undefined);
pageStore.setItem(NOTE_PAGE_MEMORY_KEY,"{broken");
assert.equal(new NotePageMemory(()=>pageStore).recall("other-note",1,1),undefined);
firstSession.forget();
assert.equal(pageStore.getItem(NOTE_PAGE_MEMORY_KEY),null);
{
 const values=new Map<string,string>();let readBlocked=false,writeBlocked=false;
 const store={getItem:(k:string)=>{if(readBlocked)throw Error("read");return values.get(k)??null;},
  setItem:(k:string,v:string)=>{if(writeBlocked)throw Error("write");values.set(k,v);},
  removeItem:(k:string)=>{if(writeBlocked)throw Error("delete");values.delete(k);}};
 const a=new NotePageMemory(()=>store),b=new NotePageMemory(()=>store);
 a.remember("page-a",1,0,5,2);
 assert.equal(b.recall("page-a",1,5)?.page,0);
 readBlocked=true;
 assert.equal(b.recall("page-a",1,5)?.caret,2);
 a.remember("page-a",1,2,5,10);
 assert.equal(a.recall("page-a",1,5)?.page,2);
 readBlocked=false;
 assert.equal(b.recall("page-a",1,5)?.page,0,"Unreadable store was not overwritten");
 writeBlocked=true;
 a.remember("page-a",1,3,5,15);
 const latest=a.recall("page-a",1,5)!;
 assert.equal(latest.page,3);latest.page=0;
 assert.equal(a.recall("page-a",1,5)?.page,3);
 writeBlocked=false;b.remember("page-b",2,1,3);
 a.remember("page-c",3,0,1);
 assert.equal(b.recall("page-a",1,5)?.page,3);
 assert.equal(b.recall("page-b",2,3)?.page,1);
 writeBlocked=true;a.forget(["page-a"]);
 assert.equal(a.recall("page-a",1,5),undefined);
 writeBlocked=false;a.remember("page-d",4,0,1);
 assert.equal(b.recall("page-a",1,5),undefined);
 assert.equal(b.recall("page-b",2,3)?.page,1);
 writeBlocked=true;a.forget();
 assert.equal(a.recall("page-b",2,3),undefined);
 writeBlocked=false;a.remember("page-e",5,0,1);
 assert.equal(b.recall("page-b",2,3),undefined);
 assert.equal(b.recall("page-e",5,1)?.page,0);
}
const unavailablePageMemory=new NotePageMemory(()=>{throw Error("Storage denied");});
unavailablePageMemory.remember("temporary",1,0,1,2);
assert.equal(unavailablePageMemory.recall("temporary",1,1)?.caret,2);
unavailablePageMemory.forget();
assert.equal(unavailablePageMemory.recall("temporary",1,1),undefined);
rememberNotePage("first-page-fallback",10,0,2,9999);
assert.equal(restoreRememberedNotePage(caretEditor,"first-page-fallback",10),true);
assert.equal(noteCurrentPage(caretState.doc,caretState.selection.from),1);
const noteStoreSource=readFileSync("src/lib/notes-store.ts","utf8");
assert.ok(noteStoreSource.includes("notePageMemory.forget([id])"));
assert.ok(noteStoreSource.includes("notePageMemory.forget(removed.map(note=>note.id))"));
assert.ok(noteStoreSource.includes("notePageMemory.forget()"));

import {splitWavePageByBlocks} from "../src/lib/wave-page-actions";
const autoDoc=schema.nodes.doc.create(null,[p("A"),p("B"),schema.nodes.waveFold.create(null,[p("C"),p("D")]),p("E"),p("F"),page("Keep"),p("G")]);
let autoState=EditorState.create({schema,doc:autoDoc,plugins:[history()]});
let autoWrites=0;
const autoEditor={isEditable:true,isDestroyed:false,get state(){return autoState;},view:{dispatch(tr:any){autoWrites++;autoState=autoState.apply(tr);}}} as any;
assert.equal(splitWavePageByBlocks(autoEditor,2),2);
assert.equal(autoWrites,1);
assert.equal(autoState.doc.textContent,"ABCDEFG");
assert.equal(topLevelPageRanges(autoState.doc).length,4);
assert.ok(autoState.doc.child(3).eq(autoDoc.child(2)));
assert.equal(pageDisplayNames(autoState.doc).at(-1),"Keep");
assert.equal(undo(autoState,tr=>{autoState=autoState.apply(tr);}),true);
assert.ok(autoState.doc.eq(autoDoc));
assert.equal(splitWavePageByBlocks(autoEditor,0),0);
assert.equal(splitWavePageByBlocks(autoEditor,100),0);
assert.ok(editorUi.includes("splitWavePageByBlocks(editor,10)"));

import {planMeasuredWavePages,splitWavePageByMeasuredHeight} from "../src/lib/wave-page-actions";
assert.deepEqual(planMeasuredWavePages([{pos:0,top:0,bottom:100},{pos:2,top:110,bottom:210},{pos:4,top:220,bottom:320}],220),{positions:[4],oversized:0});
assert.deepEqual(planMeasuredWavePages([{pos:0,top:10,bottom:600},{pos:2,top:610,bottom:650}],300),{positions:[2],oversized:1});
assert.equal(planMeasuredWavePages([{pos:2,top:5,bottom:10},{pos:1,top:20,bottom:30}],200),null);
assert.equal(planMeasuredWavePages([{pos:0,top:0,bottom:NaN}],200),null);
const measurePositions=new Map<number,number>();
autoDoc.forEach((node,pos,index)=>{if(index<5)measurePositions.set(pos,index);});
const measuredEditor={...autoEditor,get state(){return autoState;},view:{get state(){return autoState;},dom:{clientWidth:210},composing:false,nodeDOM(pos:number){
 const i=measurePositions.get(pos);return i===undefined?null:{nodeType:1,getBoundingClientRect:()=>({width:210,height:130,top:i*140,bottom:i*140+130})};
},dispatch(tr:any){autoWrites++;autoState=autoState.apply(tr);}}} as any;
assert.deepEqual(splitWavePageByMeasuredHeight(measuredEditor),{added:2,oversized:0});
assert.equal(autoState.doc.textContent,"ABCDEFG");
assert.equal(pageDisplayNames(autoState.doc).at(-1),"Keep");
assert.equal(undo(autoState,tr=>{autoState=autoState.apply(tr);}),true);
assert.ok(autoState.doc.eq(autoDoc));
assert.ok(editorUi.includes("splitWavePageByMeasuredHeight(editor)"));

import {isLivePageInput} from "../src/lib/wave-page-actions";
assert.ok(isLivePageInput("insertText",false));
assert.ok(isLivePageInput("insertParagraph",false));
for(const kind of ["historyUndo","historyRedo","deleteContentBackward","insertFromPaste","formatBold",""])assert.equal(isLivePageInput(kind,false),false);
assert.equal(isLivePageInput("insertText",true),false);
const allPositions=new Map<number,number>();
autoDoc.forEach((node,pos,index)=>allPositions.set(pos,index));
const wholeEditor={...measuredEditor,get state(){return autoState;},view:{...measuredEditor.view,get state(){return autoState;},nodeDOM(pos:number){
 const i=allPositions.get(pos);return i===undefined?null:{nodeType:1,getBoundingClientRect:()=>({width:210,height:130,top:i*140,bottom:i*140+130})};
}}} as any;
assert.deepEqual(splitWavePageByMeasuredHeight(wholeEditor,"document"),{added:2,oversized:0});
assert.equal(autoState.doc.textContent,"ABCDEFG");
assert.equal(undo(autoState,tr=>{autoState=autoState.apply(tr);}),true);
assert.ok(autoState.doc.eq(autoDoc));
assert.ok(editorUi.includes('splitWavePageByMeasuredHeight(editor,"document")'));
assert.ok(editorUi.includes('dom.removeEventListener("beforeinput",beforeInput,true)'));

import {measuredParagraphOffset,splitOversizedWaveParagraph} from "../src/lib/wave-page-actions";
assert.equal(measuredParagraphOffset("one two three four",12,n=>n*2),4);
assert.equal(measuredParagraphOffset("singleword",100,n=>n),null);
assert.equal(measuredParagraphOffset("one two",10,()=>NaN),null);
const longDoc=schema.nodes.doc.create(null,[p("one two three four five six")]);
let longState=EditorState.create({schema,doc:longDoc,plugins:[history()]});
const longEditor={isEditable:true,isDestroyed:false,get state(){return longState;},view:{composing:false,dom:{clientWidth:210},
 nodeDOM:()=>({nodeType:1,getBoundingClientRect:()=>({top:0,bottom:600})}),
 coordsAtPos:(pos:number)=>({top:pos*20,bottom:pos*20+15}),
 dispatch(tr:any){longState=longState.apply(tr);}}} as any;
assert.equal(splitOversizedWaveParagraph(longEditor),true);
assert.equal(longState.doc.textContent,longDoc.textContent);
assert.equal(topLevelPageRanges(longState.doc).length,2);
assert.equal(undo(longState,tr=>{longState=longState.apply(tr);}),true);
assert.ok(longState.doc.eq(longDoc));
assert.ok(editorUi.includes("splitOversizedWaveParagraph(editor)"));

import {mergeFittingAutoPage,isLivePageDeletion} from "../src/lib/wave-page-actions";
assert.ok(isLivePageDeletion("deleteContentBackward",false));
assert.equal(isLivePageDeletion("historyUndo",false),false);
assert.equal(isLivePageDeletion("deleteContentBackward",true),false);
const automaticDoc=schema.nodes.doc.create(null,[p("A"),schema.nodes.wavePageBreak.create({autoLayout:true}),p("B"),page("Protected"),p("C")]);
let fittingState=EditorState.create({schema,doc:automaticDoc,plugins:[history()]});
const fittingEditor={isEditable:true,isDestroyed:false,get state(){return fittingState;},view:{get state(){return fittingState;},composing:false,dom:{clientWidth:210},
 nodeDOM:()=>({nodeType:1,getBoundingClientRect:()=>({width:210,height:20,top:0,bottom:20})}),
 dispatch(tr:any){fittingState=fittingState.apply(tr);}}} as any;
assert.equal(mergeFittingAutoPage(fittingEditor),true);
assert.equal(fittingState.doc.textContent,"ABC");
assert.equal(topLevelPageRanges(fittingState.doc).length,2);
assert.equal(pageDisplayNames(fittingState.doc).at(-1),"Protected");
assert.equal(mergeFittingAutoPage(fittingEditor),false);
assert.equal(undo(fittingState,tr=>{fittingState=fittingState.apply(tr);}),true);
assert.ok(fittingState.doc.eq(automaticDoc));
assert.ok(editorUi.includes("if(deletion)mergeFittingAutoPage(editor)"));
assert.ok(readFileSync("src/lib/wave-page-break.ts","utf8").includes('data-page-auto'));

const liveDoc=schema.nodes.doc.create(null,[p("one two three four five six")]);
longState=EditorState.create({schema,doc:liveDoc,selection:TextSelection.create(liveDoc,liveDoc.content.size-1),plugins:[history()]});
const liveOffset=longState.selection.$from.parentOffset;
assert.equal(splitOversizedWaveParagraph(longEditor,true),true);
assert.equal(longState.doc.textContent,liveDoc.textContent);
assert.equal(longState.doc.child(1).attrs.autoLayout,true);
assert.equal(longState.doc.child(0).content.size+longState.selection.$from.parentOffset,liveOffset);
assert.equal(undo(longState,tr=>{longState=longState.apply(tr);}),true);
assert.ok(longState.doc.eq(liveDoc));
assert.ok(editorUi.includes("splitOversizedWaveParagraph(editor,true)"));

const partialDoc=schema.nodes.doc.create(null,[p("header"),p("one two three four five six")]);
const partialStart=partialDoc.firstChild!.nodeSize;
let partialState=EditorState.create({schema,doc:partialDoc,selection:TextSelection.create(partialDoc,partialDoc.content.size-1),plugins:[history()]});
const partialEditor={isEditable:true,isDestroyed:false,get state(){return partialState;},view:{composing:false,dom:{clientWidth:210},
 nodeDOM:(pos:number)=>({nodeType:1,getBoundingClientRect:()=>pos===0?{top:0,bottom:170,width:210,height:170}:{top:180,bottom:400,width:210,height:220}}),
 coordsAtPos:(pos:number)=>({top:180+(pos-partialStart-1)*8,bottom:195+(pos-partialStart-1)*8}),
 dispatch(tr:any){partialState=partialState.apply(tr);}}} as any;
assert.equal(splitOversizedWaveParagraph(partialEditor,true),true);
assert.equal(partialState.doc.textContent,partialDoc.textContent);
assert.equal(partialState.doc.child(2).attrs.autoLayout,true);
assert.equal(undo(partialState,tr=>{partialState=partialState.apply(tr);}),true);
assert.ok(partialState.doc.eq(partialDoc));

const manualCopyDoc=schema.nodes.doc.create(null,[p("intro"),schema.nodes.wavePageBreak.create({autoLayout:true}),p("auto body")]);
let manualCopyState=EditorState.create({schema,doc:manualCopyDoc,selection:TextSelection.create(manualCopyDoc,topLevelPageRanges(manualCopyDoc)[1].bodyStart+1),plugins:[history()]});
const manualCopyEditor={isEditable:true,isDestroyed:false,get state(){return manualCopyState;},view:{dispatch(tr:any){manualCopyState=manualCopyState.apply(tr);}}} as any;
assert.equal(duplicateCurrentPage(manualCopyEditor),true);
assert.equal(manualCopyState.doc.nodeAt(topLevelPageRanges(manualCopyState.doc)[1].start)?.attrs.autoLayout,true);
assert.equal(manualCopyState.doc.nodeAt(topLevelPageRanges(manualCopyState.doc)[2].start)?.attrs.autoLayout,false);
assert.equal(undo(manualCopyState,tr=>{manualCopyState=manualCopyState.apply(tr);}),true);
assert.ok(manualCopyState.doc.eq(manualCopyDoc));

const refillDoc=schema.nodes.doc.create(null,[p("A"),schema.nodes.wavePageBreak.create({autoLayout:true}),p("B"),p("C"),page("Manual"),p("D")]);
let refillState=EditorState.create({schema,doc:refillDoc,selection:TextSelection.create(refillDoc,1),plugins:[history()]});
const refillBounds=new Map<number,{top:number;bottom:number}>();
refillDoc.forEach((node,pos)=>{const bounds:Record<string,[number,number]>={A:[0,100],B:[120,220],C:[240,340],D:[380,480]};const range=bounds[node.textContent];if(range)refillBounds.set(pos,{top:range[0],bottom:range[1]});});
const refillEditor={isEditable:true,isDestroyed:false,get state(){return refillState;},view:{get state(){return refillState;},composing:false,dom:{clientWidth:210},nodeDOM(pos:number){const rect=refillBounds.get(pos);return rect?{nodeType:1,getBoundingClientRect:()=>({...rect,width:210,height:rect.bottom-rect.top})}:null;},dispatch(tr:any){refillState=refillState.apply(tr);}}} as any;
assert.equal(mergeFittingAutoPage(refillEditor),true);
assert.deepEqual(Array.from({length:refillState.doc.childCount},(_,i)=>refillState.doc.child(i).textContent||refillState.doc.child(i).attrs.label||"auto"),["A","B","auto","C","Manual","D"]);
assert.equal(refillState.doc.textContent,refillDoc.textContent);
assert.equal(refillState.selection.from,1);
assert.equal(undo(refillState,tr=>{refillState=refillState.apply(tr);}),true);
assert.ok(refillState.doc.eq(refillDoc));

assert.equal(measuredParagraphOffset("    one",100,n=>n),null);
assert.equal(measuredParagraphOffset("one    ",100,n=>n),null);
assert.equal(measuredParagraphOffset("    one two   ",100,n=>n),8);
assert.equal(measuredParagraphOffset("      ",100,n=>n),null);

const breakSchema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"inline*"},hardBreak:{group:"inline",inline:true,atom:true},wavePageBreak:{group:"block",atom:true,attrs:{label:{default:""},autoLayout:{default:false}}},text:{group:"inline"}},marks:{strong:{}}});
const marked=breakSchema.marks.strong.create();
const breakDoc=breakSchema.nodes.doc.create(null,[breakSchema.nodes.paragraph.create(null,[breakSchema.text("first",[marked]),breakSchema.nodes.hardBreak.create(),breakSchema.text("second third",[marked])])]);
let breakState=EditorState.create({schema:breakSchema,doc:breakDoc,selection:TextSelection.create(breakDoc,breakDoc.content.size-1),plugins:[history()]});
const breakEditor={isEditable:true,isDestroyed:false,get state(){return breakState;},view:{composing:false,dom:{clientWidth:210},nodeDOM:()=>({nodeType:1,getBoundingClientRect:()=>({top:0,bottom:600,width:210,height:600})}),coordsAtPos:(pos:number)=>({top:pos*40,bottom:pos*40+15}),dispatch(tr:any){breakState=breakState.apply(tr);}}} as any;
assert.equal(splitOversizedWaveParagraph(breakEditor,true),true);
assert.equal(breakState.doc.child(0).lastChild?.type.name,"hardBreak");
assert.equal(breakState.doc.child(2).firstChild?.marks[0]?.type.name,"strong");
assert.equal(breakState.doc.textContent,breakDoc.textContent);
assert.equal(undo(breakState,tr=>{breakState=breakState.apply(tr);}),true);
assert.ok(breakState.doc.eq(breakDoc));

import {splitOversizedWaveContainer} from "../src/lib/wave-page-actions";
const containerSchema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"text*"},orderedList:{group:"block",content:"listItem+",attrs:{start:{default:1}}},bulletList:{group:"block",content:"listItem+"},listItem:{content:"paragraph block*"},blockquote:{group:"block",content:"block+"},waveCallout:{group:"block",content:"block+",attrs:{kind:{default:"important"}}},wavePageBreak:{group:"block",atom:true,attrs:{label:{default:""},autoLayout:{default:false}}},text:{group:"inline"}},marks:{strong:{}}});
const cp=(s:string)=>containerSchema.nodes.paragraph.create(null,containerSchema.text(s,[containerSchema.marks.strong.create()]));
const li=(s:string)=>containerSchema.nodes.listItem.create(null,[cp(s)]);
for(const kind of ["orderedList","bulletList","blockquote","waveCallout"]){
 const children=kind==="blockquote"||kind==="waveCallout"?[cp("one"),cp("two"),cp("three")]:[li("one"),li("two"),li("three")];
 const block=containerSchema.nodes[kind].create(kind==="orderedList"?{start:7}:kind==="waveCallout"?{kind:"warning"}:null,children);
 const root=containerSchema.nodes.doc.create(null,[block]);
 let caret=0;
 root.descendants((node,pos)=>{if(node.type.name==="paragraph"&&node.textContent==="three")caret=pos+2;});
 let current=EditorState.create({schema:containerSchema,doc:root,selection:TextSelection.create(root,caret),plugins:[history()]});
 const positions=new Map<number,{top:number;bottom:number}>();
 positions.set(0,{top:0,bottom:420});
 block.forEach((child,offset,index)=>positions.set(1+offset,{top:index*140,bottom:index*140+130}));
 const fake={isEditable:true,isDestroyed:false,get state(){return current;},view:{composing:false,dom:{clientWidth:210},nodeDOM(pos:number){const bounds=positions.get(pos);return bounds?{nodeType:1,getBoundingClientRect:()=>({...bounds,width:210,height:bounds.bottom-bounds.top})}:null;},dispatch(tr:any){current=current.apply(tr);}}} as any;
 assert.equal(splitOversizedWaveContainer(fake,true),true);
 assert.equal(current.doc.childCount,3);
 assert.equal(current.doc.child(0).childCount,2);
 assert.equal(current.doc.child(1).attrs.autoLayout,true);
 assert.equal(current.doc.child(2).childCount,1);
 assert.ok(current.doc.child(2).firstChild?.eq(children[2]));
 assert.equal(current.selection.$from.parent.textContent,"three");
 assert.equal(current.selection.$from.parentOffset,1);
 assert.equal(current.doc.textContent,root.textContent);
 if(kind==="orderedList"){assert.equal(current.doc.child(0).attrs.start,7);assert.equal(current.doc.child(2).attrs.start,9);}
 if(kind==="waveCallout"){assert.equal(current.doc.child(0).attrs.kind,"warning");assert.equal(current.doc.child(2).attrs.kind,"warning");}
 assert.equal(undo(current,tr=>{current=current.apply(tr);}),true);
 assert.ok(current.doc.eq(root));
 // Invalid/missing measurement cannot modify the document.
 positions.delete(1);
 assert.equal(splitOversizedWaveContainer(fake,true),false);
 assert.ok(current.doc.eq(root));
}
assert.ok(editorUi.includes("splitOversizedWaveContainer(editor,true)"));

const refillList=containerSchema.nodes.orderedList.create({start:4},[li("first"),li("second"),li("third")]);
const refillListDoc=containerSchema.nodes.doc.create(null,[cp("intro"),containerSchema.nodes.wavePageBreak.create({autoLayout:true}),refillList,containerSchema.nodes.wavePageBreak.create({label:"Manual"}),cp("end")]);
const refillListFrom=topLevelPageRanges(refillListDoc)[1].bodyStart;
let refillListCaret=0;
refillListDoc.descendants((node,pos)=>{if(node.type.name==="paragraph"&&node.textContent==="second")refillListCaret=pos+2;});
let refillListState=EditorState.create({schema:containerSchema,doc:refillListDoc,selection:TextSelection.create(refillListDoc,refillListCaret),plugins:[history()]});
const refillListBounds=new Map<number,{top:number;bottom:number}>();
refillListBounds.set(0,{top:0,bottom:100});refillListBounds.set(refillListFrom,{top:120,bottom:500});
refillList.forEach((child,offset,index)=>refillListBounds.set(refillListFrom+1+offset,{top:120+index*130,bottom:230+index*130}));
const refillListEditor={isEditable:true,isDestroyed:false,get state(){return refillListState;},view:{get state(){return refillListState;},composing:false,dom:{clientWidth:210},nodeDOM(pos:number){const bounds=refillListBounds.get(pos);return bounds?{nodeType:1,getBoundingClientRect:()=>({...bounds,width:210,height:bounds.bottom-bounds.top})}:null;},dispatch(tr:any){refillListState=refillListState.apply(tr);}}} as any;
assert.equal(mergeFittingAutoPage(refillListEditor),true);
assert.equal(refillListState.doc.child(1).attrs.start,4);
assert.equal(refillListState.doc.child(1).childCount,1);
assert.equal(refillListState.doc.child(2).attrs.autoLayout,true);
assert.equal(refillListState.doc.child(3).attrs.start,5);
assert.equal(refillListState.doc.child(3).childCount,2);
assert.equal(refillListState.doc.child(4).attrs.label,"Manual");
assert.equal(refillListState.selection.$from.parent.textContent,"second");
assert.equal(refillListState.selection.$from.parentOffset,1);
assert.equal(refillListState.doc.textContent,refillListDoc.textContent);
assert.equal(undo(refillListState,tr=>{refillListState=refillListState.apply(tr);}),true);
assert.ok(refillListState.doc.eq(refillListDoc));

const refillParaDoc=containerSchema.nodes.doc.create(null,[cp("intro"),containerSchema.nodes.wavePageBreak.create({autoLayout:true}),cp("one two three four five six"),containerSchema.nodes.wavePageBreak.create({label:"Manual"}),cp("end")]);
const refillParaFrom=topLevelPageRanges(refillParaDoc)[1].bodyStart;
let refillParaState=EditorState.create({schema:containerSchema,doc:refillParaDoc,selection:TextSelection.create(refillParaDoc,refillParaFrom+1+18),plugins:[history()]});
const refillParaBounds=new Map([[0,{top:0,bottom:100}],[refillParaFrom,{top:120,bottom:600}]]);
const refillParaEditor={isEditable:true,isDestroyed:false,get state(){return refillParaState;},view:{get state(){return refillParaState;},composing:false,dom:{clientWidth:210},nodeDOM(pos:number){const bounds=refillParaBounds.get(pos);return bounds?{nodeType:1,getBoundingClientRect:()=>({...bounds,width:210,height:bounds.bottom-bounds.top})}:null;},coordsAtPos(pos:number){const top=120+(pos-refillParaFrom-1)*15;return {top,bottom:top+15};},dispatch(tr:any){refillParaState=refillParaState.apply(tr);}}} as any;
assert.equal(mergeFittingAutoPage(refillParaEditor),true);
assert.equal(refillParaState.doc.child(1).textContent,"one two ");
assert.equal(refillParaState.doc.child(2).attrs.autoLayout,true);
assert.equal(refillParaState.doc.child(3).textContent,"three four five six");
assert.equal(refillParaState.doc.child(3).firstChild?.marks[0]?.type.name,"strong");
assert.equal(refillParaState.doc.child(4).attrs.label,"Manual");
assert.equal(refillParaState.selection.$from.parentOffset,10);
assert.equal(refillParaState.doc.textContent,refillParaDoc.textContent);
assert.equal(undo(refillParaState,tr=>{refillParaState=refillParaState.apply(tr);}),true);
assert.ok(refillParaState.doc.eq(refillParaDoc));

// CJK text uses script boundaries without inventing spaces or breaking emoji.
assert.equal(measuredParagraphOffset("日本語の文章",3,n=>n),3);
assert.equal(measuredParagraphOffset("中文測試",2,n=>n),2);
assert.equal(measuredParagraphOffset("한국어문장",3,n=>n),3);
assert.equal(measuredParagraphOffset("𠀀𠀁𠀂",3,n=>n),2);
assert.equal(measuredParagraphOffset("aVeryLongUrlWithoutSpaces",100,n=>n),null);
assert.equal(measuredParagraphOffset("👨‍👩‍👦",100,n=>n),null);
assert.equal(measuredParagraphOffset("漢\uFE0F字",100,n=>n),null);
assert.equal(measuredParagraphOffset("\u1100\u1161\u1102\u1161",100,n=>n),null);

// Long text inside nested quotes and callouts may span a page boundary,
 // but neither its type, style nor original text is discarded.
const nestedPara=cp("one two three four five six");
const nestedQuote=containerSchema.nodes.blockquote.create(null,[nestedPara]);
const nestedCallout=containerSchema.nodes.waveCallout.create({kind:"tip"},[nestedQuote]);
const nestedPageDoc=containerSchema.nodes.doc.create(null,[nestedCallout]);
let nestedPageState=EditorState.create({schema:containerSchema,doc:nestedPageDoc,selection:TextSelection.create(nestedPageDoc,3+18),plugins:[history()]});
const nestedPageEditor={isEditable:true,isDestroyed:false,get state(){return nestedPageState;},view:{get state(){return nestedPageState;},composing:false,dom:{clientWidth:210},nodeDOM(pos:number){return pos===0||pos===2?{nodeType:1,getBoundingClientRect:()=>({top:0,bottom:600,width:210,height:600})}:null;},coordsAtPos(pos:number){const top=(pos-3)*20;return {top,bottom:top+20};},dispatch(tr:any){nestedPageState=nestedPageState.apply(tr);}}} as any;
assert.equal(splitOversizedWaveParagraph(nestedPageEditor,true),true);
assert.equal(nestedPageState.doc.childCount,3);
assert.equal(nestedPageState.doc.child(1).attrs.autoLayout,true);
assert.equal(nestedPageState.doc.child(0).attrs.kind,"tip");
assert.equal(nestedPageState.doc.child(2).attrs.kind,"tip");
assert.equal(nestedPageState.doc.child(0).firstChild?.type.name,"blockquote");
assert.equal(nestedPageState.doc.child(2).firstChild?.firstChild?.firstChild?.marks[0]?.type.name,"strong");
assert.equal(nestedPageState.doc.textContent,nestedPageDoc.textContent);
assert.equal(nestedPageState.selection.$from.parentOffset,10);
assert.equal(undo(nestedPageState,tr=>{nestedPageState=nestedPageState.apply(tr);}),true);
assert.ok(nestedPageState.doc.eq(nestedPageDoc));

// Refill the preceding auto page with the beginning of a nested paragraph.
const nestedRefillDoc=containerSchema.nodes.doc.create(null,[cp("intro"),containerSchema.nodes.wavePageBreak.create({autoLayout:true}),nestedCallout,containerSchema.nodes.wavePageBreak.create({label:"Manual"}),cp("end")]);
const nestedRoot=topLevelPageRanges(nestedRefillDoc)[1].bodyStart;
const nestedFrom=nestedRoot+2;
let nestedRefillState=EditorState.create({schema:containerSchema,doc:nestedRefillDoc,selection:TextSelection.create(nestedRefillDoc,nestedFrom+1+18),plugins:[history()]});
const nestedRefillBounds=new Map([[0,{top:0,bottom:100}],[nestedRoot,{top:120,bottom:600}],[nestedFrom,{top:120,bottom:600}]]);
const nestedRefillEditor={isEditable:true,isDestroyed:false,get state(){return nestedRefillState;},view:{get state(){return nestedRefillState;},composing:false,dom:{clientWidth:210},nodeDOM(pos:number){const bounds=nestedRefillBounds.get(pos);return bounds?{nodeType:1,getBoundingClientRect:()=>({...bounds,width:210,height:bounds.bottom-bounds.top})}:null;},coordsAtPos(pos:number){const top=120+(pos-nestedFrom-1)*15;return {top,bottom:top+15};},dispatch(tr:any){nestedRefillState=nestedRefillState.apply(tr);}}} as any;
assert.equal(mergeFittingAutoPage(nestedRefillEditor),true);
assert.equal(nestedRefillState.doc.child(1).textContent,"one two ");
assert.equal(nestedRefillState.doc.child(1).attrs.kind,"tip");
assert.equal(nestedRefillState.doc.child(2).attrs.autoLayout,true);
assert.equal(nestedRefillState.doc.child(3).textContent,"three four five six");
assert.equal(nestedRefillState.doc.child(3).attrs.kind,"tip");
assert.equal(nestedRefillState.doc.child(4).attrs.label,"Manual");
assert.equal(nestedRefillState.selection.$from.parentOffset,10);
assert.equal(nestedRefillState.doc.textContent,nestedRefillDoc.textContent);
assert.equal(undo(nestedRefillState,tr=>{nestedRefillState=nestedRefillState.apply(tr);}),true);
assert.ok(nestedRefillState.doc.eq(nestedRefillDoc));

 // A nested numbered list can span pages at whole-item boundaries without
 // duplicating an item or resetting numbering. Verify both directions and Undo.
for(const refilling of [false,true])for(const padded of [false,true]){
 const list=containerSchema.nodes.orderedList.create({start:7},[li("first"),li("second"),li("third")]);
 const quote=containerSchema.nodes.waveCallout.create({kind:"tip"},[containerSchema.nodes.blockquote.create(null,[list])]);
 const original=containerSchema.nodes.doc.create(null,refilling?[cp("intro"),containerSchema.nodes.wavePageBreak.create({autoLayout:true}),quote,containerSchema.nodes.wavePageBreak.create({label:"Manual"}),cp("end")]:[quote]);
 const root=refilling?topLevelPageRanges(original)[1].bodyStart:0;
 const start=root+2,top=refilling?120:0;
 const bounds=new Map<number,{top:number;bottom:number}>();
 if(refilling)bounds.set(0,{top:0,bottom:100});
 for(let offset=0;offset<=2;offset++)bounds.set(root+offset,{top,bottom:top+420+(padded?(2-offset)*15:0)});
 list.forEach((child,offset,index)=>bounds.set(start+1+offset,{top:top+index*140,bottom:top+index*140+130}));
 if(refilling)original.forEach((node,pos)=>{if(node.textContent==="end")bounds.set(pos,{top:650,bottom:680});});
 let caret=0;
 original.descendants((node,pos)=>{if(node.type.name==="paragraph"&&node.textContent==="third")caret=pos+2;});
 let st=EditorState.create({schema:containerSchema,doc:original,selection:TextSelection.create(original,caret),plugins:[history()]});
 const fake={isEditable:true,isDestroyed:false,get state(){return st;},view:{get state(){return st;},composing:false,dom:{clientWidth:210},nodeDOM(pos:number){const rect=bounds.get(pos);return rect?{nodeType:1,getBoundingClientRect:()=>({...rect,width:210,height:rect.bottom-rect.top})}:null;},dispatch(tr:any){st=st.apply(tr);}}} as any;
 assert.equal(refilling?mergeFittingAutoPage(fake):splitOversizedWaveContainer(fake,true),true);
 const first=refilling?1:0,left=st.doc.child(first),right=st.doc.child(first+2);
 assert.equal(left.attrs.kind,"tip");assert.equal(right.attrs.kind,"tip");
 const leftList=left.firstChild?.firstChild,rightList=right.firstChild?.firstChild;
 assert.equal(leftList?.attrs.start,7);
 assert.equal(leftList?.childCount,refilling||padded?1:2);
 assert.equal(rightList?.attrs.start,refilling||padded?8:9);
 assert.equal(rightList?.lastChild?.textContent,"third");
 assert.equal(st.doc.child(first+1).attrs.autoLayout,true);
 if(refilling)assert.equal(st.doc.child(first+3).attrs.label,"Manual");
 assert.equal(st.doc.textContent,original.textContent);
 assert.equal(st.selection.$from.parent.textContent,"third");
 assert.equal(st.selection.$from.parentOffset,1);
 assert.equal(undo(st,tr=>{st=st.apply(tr);}),true);
 assert.ok(st.doc.eq(original));
}

// Refill a whole fitting paragraph AND the first fitting words of its
// successor in one edit; preserve the prefix, cursor, marks and manual page.
{
 const divider=containerSchema.nodes.wavePageBreak.create({autoLayout:true});
 const original=containerSchema.nodes.doc.create(null,[cp("intro"),divider,cp("prefix"),cp("one two three four five six"),containerSchema.nodes.wavePageBreak.create({label:"Manual"}),cp("end")]);
 const prefixPos=topLevelPageRanges(original)[1].bodyStart,paraPos=prefixPos+original.child(2).nodeSize;
 let st=EditorState.create({schema:containerSchema,doc:original,selection:TextSelection.create(original,paraPos+1+18),plugins:[history()]});
 const bounds=new Map([[0,{top:0,bottom:70}],[prefixPos,{top:85,bottom:110}],[paraPos,{top:120,bottom:600}]]);
 const fake={isEditable:true,isDestroyed:false,get state(){return st;},view:{get state(){return st;},composing:false,dom:{clientWidth:210},nodeDOM(pos:number){const rect=bounds.get(pos);return rect?{nodeType:1,getBoundingClientRect:()=>({...rect,width:210,height:rect.bottom-rect.top})}:null;},coordsAtPos(pos:number){const top=120+(pos-paraPos-1)*15;return {top,bottom:top+15};},dispatch(tr:any){st=st.apply(tr);}}} as any;
 assert.equal(mergeFittingAutoPage(fake),true);
 assert.ok(st.doc.child(1).eq(original.child(2)));
 assert.equal(st.doc.child(2).textContent,"one two ");
 assert.equal(st.doc.child(3).attrs.autoLayout,true);
 assert.equal(st.doc.child(4).textContent,"three four five six");
 assert.equal(st.doc.child(4).firstChild?.marks[0]?.type.name,"strong");
 assert.equal(st.doc.child(5).attrs.label,"Manual");
 assert.equal(st.doc.textContent,original.textContent);
 assert.equal(st.selection.$from.parentOffset,10);
 assert.equal(undo(st,tr=>{st=st.apply(tr);}),true);
 assert.ok(st.doc.eq(original));
}

 // Explicit whole-note reflow splits a long ordinary paragraph even when
 // the caret is on a different named page. All cuts are one Undo action.
{
 const longText="word ".repeat(30).trim();
 const long=cp(longText),original=containerSchema.nodes.doc.create(null,[long,containerSchema.nodes.wavePageBreak.create({label:"Manual"}),cp("end")]);
 const endPos=long.nodeSize+original.child(1).nodeSize;
 let st=EditorState.create({schema:containerSchema,doc:original,selection:TextSelection.create(original,endPos+2),plugins:[history()]});
 const fake={isEditable:true,isDestroyed:false,get state(){return st;},view:{get state(){return st;},composing:false,dom:{clientWidth:210},nodeDOM(pos:number){return pos===0||pos===endPos?{nodeType:1,getBoundingClientRect:()=>pos===0?{top:0,bottom:600,width:210,height:600}:{top:650,bottom:690,width:210,height:40}}:null;},coordsAtPos(pos:number){const top=(pos-1)*4;return {top,bottom:top+15};},dispatch(tr:any){st=st.apply(tr);}}} as any;
 assert.deepEqual(splitWavePageByMeasuredHeight(fake,"document"),{added:2,oversized:0});
 assert.equal(st.doc.child(0).textContent+st.doc.child(2).textContent+st.doc.child(4).textContent,longText);
 assert.equal(st.doc.child(2).firstChild?.marks[0]?.type.name,"strong");
 assert.equal(st.doc.child(5).attrs.label,"Manual");
 assert.equal(st.selection.$from.parent.textContent,"end");
 assert.equal(st.selection.$from.parentOffset,1);
 assert.equal(undo(st,tr=>{st=st.apply(tr);}),true);
 assert.ok(st.doc.eq(original));
}

 // Whole-note reflow can split a nested numbered list more than once
 // without duplicating any item or changing its original number.
for(const nested of [false,true]){
 const items=["one","two","three","four","five"].map(li);
 const list=containerSchema.nodes.orderedList.create({start:7},items);
 const root=nested?containerSchema.nodes.waveCallout.create({kind:"tip"},[containerSchema.nodes.blockquote.create(null,[list])]):list;
 const original=containerSchema.nodes.doc.create(null,[root,containerSchema.nodes.wavePageBreak.create({label:"Manual"}),cp("end")]);
 const after=root.nodeSize+original.child(1).nodeSize,listPos=nested?2:0;
 let st=EditorState.create({schema:containerSchema,doc:original,selection:TextSelection.create(original,after+2),plugins:[history()]});
 const bounds=new Map<number,{top:number;bottom:number}>([[0,{top:0,bottom:700}],[after,{top:730,bottom:760}]]);
 list.forEach((node,offset,index)=>bounds.set(listPos+1+offset,{top:index*140,bottom:index*140+140}));
 const fake={isEditable:true,isDestroyed:false,get state(){return st;},view:{get state(){return st;},composing:false,dom:{clientWidth:210},nodeDOM(pos:number){const rect=bounds.get(pos);return rect?{nodeType:1,getBoundingClientRect:()=>({...rect,width:210,height:rect.bottom-rect.top})}:null;},dispatch(tr:any){st=st.apply(tr);}}} as any;
 assert.deepEqual(splitWavePageByMeasuredHeight(fake,"document"),{added:2,oversized:0});
 for(const [index,start,count] of [[0,7,2],[2,9,2],[4,11,1]]){
  const block=st.doc.child(index);
  const fragment=nested?block.firstChild!.firstChild!:block;
  assert.equal(fragment.attrs.start,start);
  assert.equal(fragment.childCount,count);
  if(nested)assert.equal(block.attrs.kind,"tip");
 }
 assert.equal(st.doc.child(5).attrs.label,"Manual");
 assert.equal(st.doc.textContent,original.textContent);
 assert.equal(st.selection.$from.parent.textContent,"end");
 assert.equal(st.selection.$from.parentOffset,1);
 assert.equal(undo(st,tr=>{st=st.apply(tr);}),true);
 assert.ok(st.doc.eq(original));
 // One indivisible item taller than a sheet remains whole, while
 // the remaining four items are divided into fitting groups.
 bounds.set(0,{top:0,bottom:960});
 bounds.set(after,{top:990,bottom:1020});
 list.forEach((node,offset,index)=>bounds.set(listPos+1+offset,index===0?{top:0,bottom:400}:{top:400+(index-1)*140,bottom:400+index*140}));
 assert.deepEqual(splitWavePageByMeasuredHeight(fake,"document"),{added:2,oversized:1});
 const firstBlock=st.doc.child(0);
 const firstList=nested?firstBlock.firstChild!.firstChild!:firstBlock;
 assert.equal(firstList.childCount,1);
 assert.ok(firstList.firstChild!.eq(items[0]));
 const secondBlock=st.doc.child(2),thirdBlock=st.doc.child(4);
 assert.equal((nested?secondBlock.firstChild!.firstChild!:secondBlock).attrs.start,8);
 assert.equal((nested?thirdBlock.firstChild!.firstChild!:thirdBlock).attrs.start,10);
 assert.equal(st.doc.textContent,original.textContent);
 assert.equal(st.doc.child(5).attrs.label,"Manual");
 assert.equal(undo(st,tr=>{st=st.apply(tr);}),true);
 assert.ok(st.doc.eq(original));
}

 // A long paragraph in safe quote/callout wrappers can continue through
 // several pages, even with the caret on a different manually named page.
{
 const text="word ".repeat(30).trim();
 const root=containerSchema.nodes.waveCallout.create({kind:"tip"},[containerSchema.nodes.blockquote.create(null,[cp(text)])]);
 const original=containerSchema.nodes.doc.create(null,[root,containerSchema.nodes.wavePageBreak.create({label:"Manual"}),cp("end")]);
 const after=root.nodeSize+original.child(1).nodeSize;
 let st=EditorState.create({schema:containerSchema,doc:original,selection:TextSelection.create(original,after+2),plugins:[history()]});
 const bounds=new Map([[0,{top:0,bottom:620}],[2,{top:10,bottom:610}],[after,{top:650,bottom:680}]]);
 const fake={isEditable:true,isDestroyed:false,get state(){return st;},view:{get state(){return st;},composing:false,dom:{clientWidth:210},nodeDOM(pos:number){const rect=bounds.get(pos);return rect?{nodeType:1,getBoundingClientRect:()=>({...rect,width:210,height:rect.bottom-rect.top})}:null;},coordsAtPos(pos:number){const top=10+(pos-3)*4;return {top,bottom:top+15};},dispatch(tr:any){st=st.apply(tr);}}} as any;
 assert.deepEqual(splitWavePageByMeasuredHeight(fake,"document"),{added:2,oversized:0});
 assert.equal(st.doc.child(0).textContent+st.doc.child(2).textContent+st.doc.child(4).textContent,text);
 for(const i of [0,2,4]){
  assert.equal(st.doc.child(i).attrs.kind,"tip");
  assert.equal(st.doc.child(i).firstChild!.firstChild!.firstChild!.marks[0].type.name,"strong");
 }
 assert.equal(st.doc.child(5).attrs.label,"Manual");
 assert.equal(st.selection.$from.parent.textContent,"end");
 assert.equal(st.selection.$from.parentOffset,1);
 assert.equal(undo(st,tr=>{st=st.apply(tr);}),true);
 assert.ok(st.doc.eq(original));
 bounds.delete(2);
 assert.deepEqual(splitWavePageByMeasuredHeight(fake,"document"),{added:0,oversized:1});
 assert.ok(st.doc.eq(original));
}

 // A long ordinary paragraph among other quote children is not an atom.
 // Separate it from the neighbouring blocks and split its own text while
 // preserving every wrapper, mark and the pre-existing manual page.
{
 const text="word ".repeat(30).trim(),long=cp(text);
 const root=containerSchema.nodes.waveCallout.create({kind:"tip"},[cp("before"),long,cp("after")]);
 const original=containerSchema.nodes.doc.create(null,[root,containerSchema.nodes.wavePageBreak.create({label:"Manual"}),cp("end")]);
 const longPos=1+root.child(0).nodeSize,afterPos=longPos+long.nodeSize,tail=root.nodeSize+original.child(1).nodeSize;
 let st=EditorState.create({schema:containerSchema,doc:original,selection:TextSelection.create(original,tail+2),plugins:[history()]});
 const bounds=new Map([[0,{top:0,bottom:700}],[1,{top:10,bottom:40}],[longPos,{top:50,bottom:650}],[afterPos,{top:660,bottom:690}],[tail,{top:730,bottom:760}]]);
 const fake={isEditable:true,isDestroyed:false,get state(){return st;},view:{get state(){return st;},composing:false,dom:{clientWidth:210},nodeDOM(pos:number){const rect=bounds.get(pos);return rect?{nodeType:1,getBoundingClientRect:()=>({...rect,width:210,height:rect.bottom-rect.top})}:null;},coordsAtPos(pos:number){const top=50+(pos-longPos-1)*4;return {top,bottom:top+15};},dispatch(tr:any){st=st.apply(tr);}}} as any;
 assert.deepEqual(splitWavePageByMeasuredHeight(fake,"document"),{added:4,oversized:0});
 assert.equal(st.doc.child(0).textContent,"before");
 assert.equal(st.doc.child(2).textContent+st.doc.child(4).textContent+st.doc.child(6).textContent,text);
 assert.equal(st.doc.child(8).textContent,"after");
 for(const index of [0,2,4,6,8]){
  assert.equal(st.doc.child(index).attrs.kind,"tip");
  assert.equal(st.doc.child(index).firstChild!.firstChild!.marks[0].type.name,"strong");
 }
 assert.equal(st.doc.child(9).attrs.label,"Manual");
 assert.equal(st.selection.$from.parent.textContent,"end");
 assert.equal(st.selection.$from.parentOffset,1);
 assert.equal(undo(st,tr=>{st=st.apply(tr);}),true);
 assert.ok(st.doc.eq(original));
}

 // A nested ordered list among other callout children must continue with
 // its original numbers instead of being treated as one indivisible block.
{
 const items=Array.from({length:5},(_,i)=>containerSchema.nodes.listItem.create(null,[cp("item "+i)]));
 const list=containerSchema.nodes.orderedList.create({start:7},items);
 const root=containerSchema.nodes.waveCallout.create({kind:"tip"},[cp("before"),list,cp("after")]);
 const original=containerSchema.nodes.doc.create(null,[root,containerSchema.nodes.wavePageBreak.create({label:"Manual"}),cp("end")]);
 const listPos=1+root.child(0).nodeSize,afterPos=listPos+list.nodeSize,tail=root.nodeSize+original.child(1).nodeSize;
 let st=EditorState.create({schema:containerSchema,doc:original,selection:TextSelection.create(original,tail+2),plugins:[history()]});
 const bounds=new Map([[0,{top:0,bottom:820}],[1,{top:10,bottom:40}],[listPos,{top:50,bottom:770}],[afterPos,{top:780,bottom:810}],[tail,{top:840,bottom:870}]]);
 list.forEach((_node,offset,index)=>bounds.set(listPos+1+offset,{top:60+index*140,bottom:200+index*140}));
 const fake={isEditable:true,isDestroyed:false,get state(){return st;},view:{get state(){return st;},composing:false,dom:{clientWidth:210},nodeDOM(pos:number){const rect=bounds.get(pos);return rect?{nodeType:1,getBoundingClientRect:()=>({...rect,width:210,height:rect.bottom-rect.top})}:null;},dispatch(tr:any){st=st.apply(tr);}}} as any;
 // Available inner height: 297 - 20 - 20 = 257, each 140px item stays whole.
 assert.deepEqual(splitWavePageByMeasuredHeight(fake,"document"),{added:6,oversized:0});
 for(let i=0;i<5;i++){
  const part=st.doc.child(2+i*2);
  assert.equal(part.attrs.kind,"tip");
  assert.equal(part.firstChild!.attrs.start,7+i);
  assert.ok(part.firstChild!.firstChild!.eq(items[i]));
 }
 assert.equal(st.doc.child(0).textContent,"before");
 assert.equal(st.doc.child(12).textContent,"after");
 assert.equal(st.doc.child(13).attrs.label,"Manual");
 assert.equal(st.selection.$from.parent.textContent,"end");
 assert.equal(undo(st,tr=>{st=st.apply(tr);}),true);
 assert.ok(st.doc.eq(original));
}

 // Live reflow of a tall nested list, with the caret in another block.
{
 const items=Array.from({length:4},(_,i)=>containerSchema.nodes.listItem.create(null,[cp("item "+i)]));
 const list=containerSchema.nodes.orderedList.create({start:12},items);
 const quote=containerSchema.nodes.waveCallout.create({kind:"warning"},[list]);
 const intro=cp("intro"),tail=cp("tail"),manual=containerSchema.nodes.wavePageBreak.create({label:"Manual"});
 const original=containerSchema.nodes.doc.create(null,[intro,quote,tail,manual,cp("outside")]);
 const quotePos=intro.nodeSize,listPos=quotePos+1,tailPos=quotePos+quote.nodeSize;
 let st=EditorState.create({schema:containerSchema,doc:original,selection:TextSelection.create(original,tailPos+2),plugins:[history()]});
 const bounds=new Map([[0,{top:0,bottom:25}],[quotePos,{top:30,bottom:880}],[listPos,{top:40,bottom:870}],[tailPos,{top:890,bottom:915}]]);
 const itemBounds=[{top:40,bottom:450},{top:450,bottom:590},{top:590,bottom:730},{top:730,bottom:870}];
 list.forEach((_node,offset,index)=>bounds.set(listPos+1+offset,itemBounds[index]));
 const fake={isEditable:true,isDestroyed:false,get state(){return st;},view:{get state(){return st;},composing:false,dom:{clientWidth:210},nodeDOM(pos:number){const rect=bounds.get(pos);return rect?{nodeType:1,getBoundingClientRect:()=>({...rect,width:210,height:rect.bottom-rect.top})}:null;},dispatch(tr:any){st=st.apply(tr);}}} as any;
 assert.equal(splitWavePageByMeasuredHeight(fake,"document",true),null);
 // The available inner sheet is 277px. Each 140px item fits by itself;
 // the 410px item stays intact on its own page.
 assert.deepEqual(splitWavePageByMeasuredHeight(fake,"page",true),{added:5,oversized:1});
 assert.equal(st.doc.child(0).textContent,"intro");
 for(let i=0;i<4;i++){
  const part=st.doc.child(2+i*2);
  assert.equal(part.attrs.kind,"warning");
  assert.equal(part.firstChild!.attrs.start,12+i);
  assert.equal(part.firstChild!.childCount,1);
  assert.ok(part.firstChild!.firstChild!.eq(items[i]));
 }
 for(const i of [1,3,5,7,9])assert.equal(st.doc.child(i).attrs.autoLayout,true);
 assert.equal(st.doc.child(10).textContent,"tail");
 assert.equal(st.doc.child(11).attrs.label,"Manual");
 assert.equal(st.doc.child(11).attrs.autoLayout,false);
 assert.equal(st.doc.child(12).textContent,"outside");
 assert.equal(st.selection.$from.parent.textContent,"tail");
 assert.equal(st.selection.$from.parentOffset,1);
 assert.equal(st.doc.textContent,original.textContent);
 assert.equal(undo(st,tr=>{st=st.apply(tr);}),true);
 assert.ok(st.doc.eq(original));
}


// Page boundaries may surround but must never divide a continuous
// concealed answer or inline code, even when its visual marks change.
import {measuredParagraphBoundaryFilter} from "../src/lib/wave-page-actions";
{
 const protectedSchema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"text*"},wavePageBreak:{group:"block",atom:true,attrs:{label:{default:""},autoLayout:{default:false}}},text:{group:"inline"}},marks:{waveTape:{},strong:{},code:{code:true}}});
 const tape=protectedSchema.marks.waveTape.create(),bold=protectedSchema.marks.strong.create(),code=protectedSchema.marks.code.create();
 const para=protectedSchema.nodes.paragraph.create(null,[
  protectedSchema.text("lead "),protectedSchema.text("secret ",[tape]),protectedSchema.text("answer ",[tape,bold]),protectedSchema.text("tail words end")
 ]);
 const allowed=measuredParagraphBoundaryFilter(para)!;
 assert.ok(allowed(5));assert.equal(allowed(12),false);assert.ok(allowed(19));
 assert.equal(measuredParagraphOffset(para.textContent,15,n=>n,allowed),5);
 assert.equal(measuredParagraphOffset(para.textContent,19,n=>n,allowed),19);
 const codePara=protectedSchema.nodes.paragraph.create(null,[protectedSchema.text("before "),protectedSchema.text("one two ",[code]),protectedSchema.text("after words")]);
 const codeAllowed=measuredParagraphBoundaryFilter(codePara)!;
 assert.equal(measuredParagraphOffset(codePara.textContent,13,n=>n,codeAllowed),7);
 assert.equal(codeAllowed(11),false);assert.equal(codeAllowed(15),true);
 const original=protectedSchema.nodes.doc.create(null,[para]);
 let st=EditorState.create({schema:protectedSchema,doc:original,selection:TextSelection.create(original,para.nodeSize-1),plugins:[history()]});
 const fake={isEditable:true,isDestroyed:false,get state(){return st;},view:{get state(){return st;},composing:false,dom:{clientWidth:210},nodeDOM(pos:number){return pos===0?{nodeType:1,getBoundingClientRect:()=>({top:0,bottom:660,width:210,height:660})}:null;},coordsAtPos(pos:number){const top=(pos-1)*20;return {top,bottom:top+15};},dispatch(tr:any){st=st.apply(tr);}}} as any;
 assert.equal(splitPageAtCaret(fake,13,true),false,"Measured cuts cannot divide a Tape answer");
 const initial=st.selection.from;
 st=st.apply(st.tr.setSelection(TextSelection.create(st.doc,13)));
 assert.equal(splitPageAtCaret(fake),false,"Explicit cuts cannot divide a Tape answer");
 assert.ok(st.doc.eq(original));
 st=st.apply(st.tr.setSelection(TextSelection.create(st.doc,initial)));
 assert.deepEqual(splitWavePageByMeasuredHeight(fake,"page",true),{added:2,oversized:0});
 assert.equal(st.doc.child(0).textContent,"lead ");
 assert.ok(st.doc.child(2).content.eq(para.content.cut(5,19)));
 assert.equal(st.doc.child(4).textContent,"tail words end");
 assert.equal(st.doc.child(1).attrs.autoLayout,true);
 assert.equal(st.doc.child(3).attrs.autoLayout,true);
 assert.equal(st.selection.$from.parentOffset,14);
 assert.equal(st.doc.textContent,original.textContent);
 assert.equal(undo(st,tr=>{st=st.apply(tr);}),true);
 assert.ok(st.doc.eq(original));
}
assert.equal(measuredParagraphOffset("one\u00a0two three",5,n=>n),null);
assert.equal(measuredParagraphOffset("one two\u202fthree",100,n=>n),4);
assert.equal(measuredParagraphOffset("a \u0301b c",2,n=>n),null);


// The explicit page command preserves nested quote/callout wrappers,
// their rich children, the manual boundary and the pending typing marks.
{
 const para=cp("one two three"),before=cp("before"),after=cp("after");
 const quote=containerSchema.nodes.blockquote.create(null,[before,para,after]);
 const root=containerSchema.nodes.waveCallout.create({kind:"tip"},[quote]);
 const original=containerSchema.nodes.doc.create(null,[root]);
 const pos=3+before.nodeSize+4;
 let st=EditorState.create({schema:containerSchema,doc:original,selection:TextSelection.create(original,pos),plugins:[history()]});
 const mark=containerSchema.marks.strong.create();
 st=st.apply(st.tr.setStoredMarks([mark]));
 const fake={isEditable:true,isDestroyed:false,get state(){return st;},view:{composing:false,dispatch(tr:any){st=st.apply(tr);}}} as any;
 assert.equal(splitPageAtCaret(fake),true);
 assert.equal(st.doc.childCount,3);
 const left=st.doc.child(0),right=st.doc.child(2);
 assert.equal(left.attrs.kind,"tip");assert.equal(right.attrs.kind,"tip");
 assert.ok(left.firstChild!.firstChild!.eq(before));
 assert.equal(left.firstChild!.lastChild!.textContent,"one ");
 assert.equal(right.firstChild!.firstChild!.textContent,"two three");
 assert.ok(right.firstChild!.lastChild!.eq(after));
 assert.equal(st.doc.child(1).type.name,"wavePageBreak");
 assert.equal(st.doc.child(1).attrs.autoLayout,false);
 assert.equal(st.selection.$from.parent.textContent,"two three");
 assert.equal(st.selection.$from.parentOffset,0);
 assert.ok(st.storedMarks?.some(m=>m.eq(mark)));
 assert.equal(st.doc.textContent,original.textContent);
 assert.equal(undo(st,tr=>{st=st.apply(tr);}),true);assert.ok(st.doc.eq(original));
}


// A single protected run taller than a sheet must not cancel safe cuts
// before/after that run. The oversized page is counted, not claimed to fit.
{
 const protectedSchema=new Schema({nodes:{doc:{content:"block+"},paragraph:{group:"block",content:"text*"},wavePageBreak:{group:"block",atom:true,attrs:{label:{default:""},autoLayout:{default:false}}},text:{group:"inline"}},marks:{waveTape:{},strong:{}}});
 const tape=protectedSchema.marks.waveTape.create(),strong=protectedSchema.marks.strong.create();
 const concealed="secret ".repeat(40);
 const para=protectedSchema.nodes.paragraph.create(null,[protectedSchema.text("lead "),protectedSchema.text(concealed,[tape,strong]),protectedSchema.text("tail words end")]);
 const original=protectedSchema.nodes.doc.create(null,[para]);
 let st=EditorState.create({schema:protectedSchema,doc:original,selection:TextSelection.create(original,para.nodeSize-1),plugins:[history()]});
 const bottom=para.content.size*20;
 const fake={isEditable:true,isDestroyed:false,get state(){return st;},view:{get state(){return st;},composing:false,dom:{clientWidth:210},nodeDOM(pos:number){return pos===0?{nodeType:1,getBoundingClientRect:()=>({top:0,bottom,width:210,height:bottom})}:null;},coordsAtPos(pos:number){const top=(pos-1)*20;return {top,bottom:top+15};},dispatch(tr:any){st=st.apply(tr);}}} as any;
 assert.deepEqual(splitWavePageByMeasuredHeight(fake,"page",true),{added:2,oversized:1});
 assert.equal(st.doc.child(0).textContent,"lead ");
 assert.ok(st.doc.child(2).content.eq(para.content.cut(5,5+concealed.length)));
 assert.equal(st.doc.child(4).textContent,"tail words end");
 assert.equal(st.doc.child(1).attrs.autoLayout,true);assert.equal(st.doc.child(3).attrs.autoLayout,true);
 assert.equal(st.selection.$from.parentOffset,14);
 assert.equal(st.doc.textContent,original.textContent);
 assert.equal(undo(st,tr=>{st=st.apply(tr);}),true);assert.ok(st.doc.eq(original));
}

 // Explicit zero-width word breaks can continue onto a page without inserting spaces.
 assert.equal(measuredParagraphOffset("ภาษา\u200bไทย",100,n=>n),5);
 assert.equal(measuredParagraphOffset("one\u200btwo",100,n=>n),4);
 assert.equal(measuredParagraphOffset("one\u200btwo",100,n=>n,()=>false),null);
 assert.equal(measuredParagraphOffset("a\u200b\u0301b",100,n=>n),null);
 assert.equal(measuredParagraphOffset("a\u2060b",100,n=>n),null);

 // The second complete item fits on its own, but not with the enclosing
 // list's measured bottom padding. Keep numbering, cursor and Undo.
 for(const refilling of [false,true]){
  const list=containerSchema.nodes.orderedList.create({start:7},[li("first"),li("second"),li("third")]);
  const original=containerSchema.nodes.doc.create(null,refilling?[cp("intro"),containerSchema.nodes.wavePageBreak.create({autoLayout:true}),list]:[list]);
  const from=refilling?topLevelPageRanges(original)[1].bodyStart:0;
  const offset=refilling?100:0;
  const bounds=new Map<number,{top:number;bottom:number}>();
  if(refilling)bounds.set(0,{top:0,bottom:80});
  bounds.set(from,{top:offset,bottom:460});
  list.forEach((child,pos,index)=>bounds.set(from+1+pos,{top:offset+index*(refilling?85:135),bottom:offset+index*(refilling?85:135)+(refilling?70:125)}));
  // For refill: last bottom 340, padding 120 would leave first at 290.
  // For split: last bottom 395, padding 65 leaves second at 325.
  let caret=0;original.descendants((node,pos)=>{if(node.type.name==="paragraph"&&node.textContent==="third")caret=pos+2;});
  let st=EditorState.create({schema:containerSchema,doc:original,selection:TextSelection.create(original,caret),plugins:[history()]});
  const fake={isEditable:true,isDestroyed:false,get state(){return st;},view:{get state(){return st;},composing:false,dom:{clientWidth:210},nodeDOM(pos:number){const rect=bounds.get(pos);return rect?{nodeType:1,getBoundingClientRect:()=>({...rect,width:210,height:rect.bottom-rect.top})}:null;},dispatch(tr:any){st=st.apply(tr);}}} as any;
  assert.equal(refilling?mergeFittingAutoPage(fake):splitOversizedWaveContainer(fake,true),true);
  const i=refilling?1:0;
  assert.equal(st.doc.child(i).childCount,1);
  assert.equal(st.doc.child(i+2).attrs.start,8);
  assert.equal(st.doc.child(i+2).childCount,2);
  assert.equal(st.doc.textContent,original.textContent);
  assert.equal(st.selection.$from.parent.textContent,"third");
  assert.equal(undo(st,tr=>{st=st.apply(tr);}),true);
  assert.ok(st.doc.eq(original));
 }

 // Explicit page operations must not interrupt an unfinished mobile
 // keyboard composition, nor merge a structural edit with recent typing.
 {
  const original=schema.nodes.doc.create(null,[p("one"),page("second"),p("two"),page("third"),p("three"),page("empty"),schema.nodes.paragraph.create()]);
  const ops=[duplicateCurrentPage,(ed:any)=>moveCurrentPage(ed,"down"),(ed:any)=>moveCurrentPageToIndex(ed,2),insertBlankPageAfter,insertBlankPageBefore,
   (ed:any)=>insertBlankPagesAfter(ed,2),(ed:any)=>insertBlankPagesBefore(ed,2),mergeCurrentPageWithNext,removeAllEmptyPages,
   (ed:any)=>mergeWavePageRange(ed,1,2),(ed:any)=>duplicateWavePageRange(ed,1,2)];
  for(const action of ops){
   const at=topLevelPageRanges(original)[1].bodyStart+4;
   let local=EditorState.create({schema,doc:original,selection:TextSelection.create(original,at),plugins:[history()]});
   const mock={isEditable:true,isDestroyed:false,get state(){return local;},view:{composing:true,dispatch(tr:any){local=local.apply(tr);}}} as any;
   assert.ok(!action(mock));assert.equal(local.doc,original);
   mock.view.composing=false;
   local=local.apply(local.tr.insertText("!",at));const typed=local.doc;
   assert.ok(action(mock));local.doc.check();
   assert.ok(undo(local,tr=>{local=local.apply(tr);}));assert.ok(local.doc.eq(typed));
   assert.ok(undo(local,tr=>{local=local.apply(tr);}));assert.ok(local.doc.eq(original));
  }
  let local=EditorState.create({schema,doc:original,selection:TextSelection.create(original,topLevelPageRanges(original)[1].bodyStart+1)});
  const mock={isEditable:true,isDestroyed:false,get state(){return local;},view:{composing:false,dispatch(tr:any){local=local.apply(tr);}}} as any;
  assert.equal(moveCurrentPage(mock,"invalid" as any),false);assert.equal(local.doc,original);
 }

 // Reopening a note after storage recovery persists pending navigation
 // without another edit, and respects changes from a different window.
 {
  const values=new Map<string,string>();let blocked=false;
  const store={getItem:(k:string)=>values.get(k)??null,
   setItem:(k:string,v:string)=>{if(blocked)throw Error("write");values.set(k,v);},
   removeItem:(k:string)=>{if(blocked)throw Error("delete");values.delete(k);}};
  const local=new NotePageMemory(()=>store),remote=new NotePageMemory(()=>store);
  local.remember("local",1,0,4);
  blocked=true;local.remember("local",1,2,4,17);
  blocked=false;remote.remember("remote",2,1,3);
  assert.equal(local.recall("local",1,4)?.caret,17);
  assert.equal(remote.recall("local",1,4)?.page,2);
  assert.equal(remote.recall("remote",2,3)?.page,1);
  blocked=true;local.forget(["local"]);blocked=false;
  assert.equal(local.recall("local",1,4),undefined);
  assert.equal(remote.recall("local",1,4),undefined);
  assert.equal(remote.recall("remote",2,3)?.page,1);
  blocked=true;local.forget();blocked=false;
  assert.equal(local.recall("remote",2,3),undefined);
  assert.equal(values.has(NOTE_PAGE_MEMORY_KEY),false);
 }

import {navigateWavePage} from "../src/lib/wave-page-actions";
// Page navigation and restoring a saved caret never interrupt composition.
{
 const doc=schema.nodes.doc.create(null,[p("first"),page("second"),p("A😀B")]);
 let local=EditorState.create({schema,doc,selection:TextSelection.create(doc,1)});
 let writes=0;
 const fake={isDestroyed:false,isEditable:true,get state(){return local;},view:{composing:true,dispatch(tr:any){writes++;local=local.apply(tr);},focus(){}}} as any;
 const target=topLevelPageRanges(doc)[1].bodyStart+3; // inside the emoji surrogate pair
 rememberNotePage("unsafe-emoji-caret",10,1,2,target);
 assert.equal(navigateWavePage(fake,1,"start",false),false);
 assert.equal(restoreRememberedNotePage(fake,"unsafe-emoji-caret",10),false);
 assert.equal(writes,0);assert.equal(local.selection.from,1);
 fake.view.composing=false;
 assert.equal(restoreRememberedNotePage(fake,"unsafe-emoji-caret",10),true);
 assert.equal(local.selection.from,topLevelPageRanges(doc)[1].bodyStart+1);
 assert.ok(local.doc.eq(doc));
}

// Unmeasurable geometry must never create page breaks or consume Undo.
{
 const doc=schema.nodes.doc.create(null,[p("one"),p("two")]);
 let st=EditorState.create({schema,doc,selection:TextSelection.create(doc,1)});
 let writes=0;
 for(const bad of [{width:NaN,height:40,top:0,bottom:40},{width:210,height:Infinity,top:0,bottom:40},{width:210,height:40,top:0,bottom:0}]){
  const fake={isEditable:true,isDestroyed:false,get state(){return st;},view:{get state(){return st;},composing:false,dom:{clientWidth:210},nodeDOM(pos:number){return {nodeType:1,getBoundingClientRect:()=>pos===0?bad:{width:210,height:400,top:50,bottom:450}};},dispatch(tr:any){writes++;st=st.apply(tr);}}} as any;
  assert.equal(splitWavePageByMeasuredHeight(fake,"document"),null);assert.equal(writes,0);assert.equal(st.doc,doc);
 }
}
