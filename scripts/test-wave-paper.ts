import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {PAPER_MOODS,PAPER_RULES,paperAppearance,paperMoodBackground,validPaperMood,validPaperRule} from "../src/lib/note-paper";
import {noteCaretColor} from "../src/lib/note-caret-color";
assert.equal(PAPER_MOODS.length,6);
assert.equal(PAPER_RULES.length,11);
assert.ok(validPaperMood("mist"));
assert.ok(!validPaperMood("malicious"));
assert.ok(validPaperRule("grid"));
assert.ok(paperAppearance("mist","lined").backgroundImage?.includes("repeating-linear-gradient"));
assert.ok(paperAppearance("sage","grid").backgroundImage?.includes("linear-gradient"));
assert.ok(paperAppearance("solid","plain").backgroundImage===undefined);
const e=readFileSync("src/routes/editor.$id.tsx","utf8");
assert.ok(e.includes('aria-label="Оформление листа"'));
assert.ok(e.includes('aria-label="Разметка бумаги"'));
assert.ok(e.includes('setPaperMood("solid")'));
assert.ok(e.includes("paperAppearance(paperMood,paperRule,canvasBg,paperBackdrop)"));
assert.ok(e.includes("style: { background: canvasBg, paperMood, paperRule, solidPaperColor:solidPaperColorForSave(paperMood,canvasBg,solidBackgroundRef.current) }"));
console.log("Separated note background and paper ruling persistence checks passed.");

assert.ok(validPaperMood("lavender"));
assert.ok(validPaperRule("margin"));
assert.ok(PAPER_MOODS.some(m=>m.id==="lavender"&&m.background.startsWith("#")));
assert.ok(PAPER_RULES.some(r=>r.id==="margin"));
const notebook=paperAppearance("lavender","margin");
assert.ok(notebook.backgroundImage?.includes("repeating-linear-gradient"),"Ruled lines remain visible");
assert.ok(notebook.backgroundImage?.includes("216,79,90"),"Red notebook margin is rendered");
assert.ok(notebook.backgroundImage?.includes("radial-gradient"),"Pastel mood is layered underneath ruling");
assert.equal(paperAppearance("solid","plain").backgroundImage,undefined);

assert.equal(noteCaretColor("#FDE68A"),"#000000","Yellow paper uses a black caret");
assert.equal(noteCaretColor("#18181B"),"#FFFFFF","Dark paper uses a white caret");
assert.equal(noteCaretColor("#ffffff"),"#000000");
const editorSource=readFileSync("src/routes/editor.$id.tsx","utf8");
const styleSource=readFileSync("src/styles.css","utf8");
assert.ok(editorSource.includes('"--wave-note-caret": paperCaretColor(paperMood,paperRule,canvasBg,paperBackdrop)'));
assert.ok(styleSource.includes('.sn-tiptap [contenteditable="true"]'));
assert.ok(styleSource.includes('caret-color: var(--wave-note-caret,#000000)'));

const lightGrid=paperAppearance("solid","grid","#FDE68A");
const darkGrid=paperAppearance("solid","grid","#111827");
assert.ok(lightGrid.backgroundImage?.includes("66,84,112"));
assert.ok(darkGrid.backgroundImage?.includes("226,232,240"));
assert.equal(darkGrid.backgroundSize,"24px 24px,24px 24px");
assert.ok(paperAppearance("solid","dots","#111827").backgroundImage?.includes("226,232,240"));
assert.ok(paperAppearance("solid","lined","#111827").backgroundImage?.includes("226,232,240"));
assert.ok(paperAppearance("solid","margin","#111827").backgroundImage?.includes("251,113,133"));
assert.equal(paperAppearance("solid","plain","#111827").backgroundImage,undefined);
assert.ok(paperAppearance("lavender","margin").backgroundImage?.includes("216,79,90"));

assert.ok(e.includes("paperAppearance(paperMood,rule.id,canvasBg,paperBackdrop)"));
assert.ok(e.includes("aria-pressed={paperRule===rule.id}"));

assert.equal(noteCaretColor("#0000"),"#000000","Transparent black over white is white");
assert.equal(noteCaretColor("#fff0","#111827"),"#FFFFFF");
assert.equal(noteCaretColor("rgba(0,0,0,0.1)"),"#000000");
assert.equal(noteCaretColor("rgb(100% 100% 100% / 75%)","#000"),"#000000");
assert.equal(noteCaretColor("rgb(0 0 0 / 90%)"),"#FFFFFF");
assert.equal(noteCaretColor("rgb(255 255 255)"),"#000000");
assert.equal(noteCaretColor("rgb(256 0 0)"),"#FFFFFF");
assert.equal(paperAppearance("mist","grid").backgroundSize,"24px 24px,24px 24px,auto");
assert.equal(paperAppearance("mist","margin").backgroundSize,"auto,auto,auto");

const custom="#183746";
assert.equal(paperMoodBackground("solid",custom),custom);
for(const mood of PAPER_MOODS.filter(m=>m.id!=="solid"))assert.equal(paperMoodBackground(mood.id,custom),mood.background);
assert.ok(e.includes("solidBackgroundRef.current=c"));
assert.ok(e.includes("paperMoodBackground(mood,solidBackgroundRef.current)"));
assert.ok(e.includes("aria-pressed={paperMood===mood.id}"));

assert.equal(noteCaretColor("hsl(0 0% 100%)"),"#000000");
assert.equal(noteCaretColor("hsl(0,0%,0%)"),"#FFFFFF");
assert.equal(noteCaretColor("hsla(0,0%,0%,0.1)"),"#000000");
assert.equal(noteCaretColor("hsl(.5turn 100% 50%)"),"#000000");
assert.equal(noteCaretColor("hsl(0 0% 101%)"),"#FFFFFF");
assert.equal(noteCaretColor("white"),"#000000");
assert.equal(noteCaretColor("black"),"#FFFFFF");

import {rememberedSolidPaperColor,solidPaperColorForSave} from "../src/lib/note-paper";
import {validNotePaperColor} from "../src/lib/note-caret-color";
assert.equal(rememberedSolidPaperColor("mist","#E8E6DD",custom),custom);
assert.equal(rememberedSolidPaperColor("mist","#E8E6DD",undefined),"#E8E6DD");
assert.equal(rememberedSolidPaperColor("solid",custom,"#ffffff"),custom);
assert.equal(solidPaperColorForSave("mist","#E8E6DD",custom),custom);
assert.equal(solidPaperColorForSave("mist","#E8E6DD","#E8E6DD"),undefined);
assert.equal(solidPaperColorForSave("solid",custom,custom),undefined);
assert.equal(rememberedSolidPaperColor("mist","#E8E6DD","url(https://invalid.example)"),"#E8E6DD");
assert.equal(validNotePaperColor("rgba(0,0,0,.5)"),true);
assert.equal(validNotePaperColor("var(--external)"),false);
assert.equal(paperMoodBackground("solid",rememberedSolidPaperColor("sage","#DCE8E1",custom)),custom);
assert.equal(e.split("solidPaperColor:solidPaperColorForSave(").length-1,3,"Normal, new and conflict-copy saves retain the chosen color");

for(const rule of ["linedWide","gridFine","gridWide"] as const){
 assert.ok(validPaperRule(rule));
 assert.ok(PAPER_RULES.some(item=>item.id===rule));
 assert.ok(paperAppearance("solid",rule,"#111827").backgroundImage?.includes("226,232,240"));
 assert.ok(paperAppearance("solid",rule,"#ffffff").backgroundImage?.includes("66,84,112"));
}
assert.equal(paperAppearance("mist","gridFine").backgroundSize,"16px 16px,16px 16px,auto");
assert.equal(paperAppearance("solid","gridWide").backgroundSize,"36px 36px,36px 36px");
assert.ok(paperAppearance("solid","linedWide").backgroundImage?.includes("36px"));
assert.ok(e.includes('className="max-h-[min(55vh,360px)] overflow-y-auto"'));

for(const rule of ["linedFine","dotsFine"] as const){
 assert.ok(validPaperRule(rule));
 assert.ok(paperAppearance("solid",rule,"#111827").backgroundImage?.includes("226,232,240"));
 assert.ok(paperAppearance("solid",rule,"#ffffff").backgroundImage?.includes("66,84,112"));
}
assert.equal(paperAppearance("mist","dotsFine").backgroundSize,"12px 12px,auto");
assert.ok(paperAppearance("solid","linedFine").backgroundImage?.includes("20px"));

assert.equal(noteCaretColor("transparent","#101218"),"#FFFFFF");
assert.equal(noteCaretColor("transparent","#FFFFFF"),"#000000");
assert.equal(noteCaretColor("invalid-color","#FFFFFF"),"#000000");
assert.equal(noteCaretColor("invalid-color","#101218"),"#FFFFFF");
assert.equal(validNotePaperColor("rgb(100% 0 0)"),true);
assert.equal(validNotePaperColor("rgb(100%, 0%, 0%)"),true);
assert.ok(paperAppearance("solid","grid","invalid-color","#FFFFFF").backgroundImage?.includes("66,84,112"));
assert.ok(paperAppearance("solid","grid","invalid-color","#101218").backgroundImage?.includes("226,232,240"));
assert.ok(paperAppearance("solid","grid","transparent","#101218").backgroundImage?.includes("226,232,240"));
assert.ok(paperAppearance("solid","grid","transparent","#FFFFFF").backgroundImage?.includes("66,84,112"));
assert.ok(e.includes('const paperBackdrop=paperTheme==="dark"?"#101218":"#FFFFFF"'));

assert.ok(validPaperRule("marginRight"));
assert.ok(PAPER_RULES.some(rule=>rule.id==="marginRight"));
assert.ok(paperAppearance("solid","marginRight","#ffffff").backgroundImage?.includes("linear-gradient(to left,"));
assert.ok(paperAppearance("solid","marginRight","#111827").backgroundImage?.includes("251,113,133"));
assert.ok(paperAppearance("solid","margin","#ffffff").backgroundImage?.includes("linear-gradient(to right,"));
assert.equal(paperAppearance("mist","marginRight").backgroundSize,"auto,auto,auto");

for(const input of ["rgb(100%, 0, 0)","rgba(255, 0%, 0, 1)","rgb(0,,0,0)","rgb(0,0,0 / 1)","rgb(0 0 0 1)","hsl(0,,0%,0%)","hsl(0 0% 0% 1)","rgba(0,0,0,)","rgb(0 0 0//1)"])
 assert.equal(validNotePaperColor(input),false,input);
for(const input of ["rgba(0, 0, 0, .5)","rgb(0 0 0 / 50%)","hsl(0 0% 0% / .5)","hsla(0,0%,0%,.5)"])
 assert.equal(validNotePaperColor(input),true,input);
for(const [rule,period] of [["lined",28],["linedFine",20],["linedWide",36],["margin",28],["marginRight",28]] as const){
 const css=paperAppearance("solid",rule,"#ffffff").backgroundImage??"";
 assert.ok(css.includes("rgba(66,84,112,.15) "+period+"px)"),rule+" exact line period");
 assert.ok(!css.includes("transparent "+(period+1)+"px)"),rule+" no accumulated extra pixel");
}

import {editedPickerHex,colorPickerPoint} from "../src/lib/note-appearance";
assert.equal(editedPickerHex("#FF0000",false),null);
assert.equal(editedPickerHex(" ff00aa ",true),"#FF00AA");
assert.equal(editedPickerHex("#12345",true),null);
const rect={left:10,top:20,width:100,height:50};
assert.deepEqual(colorPickerPoint(60,45,rect),[.5,.5]);
assert.deepEqual(colorPickerPoint(-10,100,rect),[0,1]);
assert.equal(colorPickerPoint(10,20,{...rect,width:0}),null);
assert.equal(colorPickerPoint(NaN,20,rect),null);
const colorGrid=readFileSync("src/components/ColorGrid.tsx","utf8");
assert.ok(colorGrid.includes("editedPickerHex(raw,hexDirty.current)"));
assert.ok(colorGrid.includes("onLostPointerCapture:"));
assert.ok(!colorGrid.includes('addEventListener("pointermove"'));

// CSS does not tokenize non-ASCII whitespace as a numeric separator.
for(const invalid of ["rgb(0\u00a00 0)","hsl(0\u20030% 0%)","\u00a0#ffffff","rgb(0\u000b0 0)"])
 assert.equal(validNotePaperColor(invalid),false,invalid);
assert.equal(validNotePaperColor("rgb(0\t0 0)"),true);

// ASCII line breaks are valid CSS separators, unlike Unicode whitespace.
for(const [input,expected] of [["rgb(255\n255\n255)","#000000"],["hsl(0\n0%\n0%)","#FFFFFF"],["rgba(0,\r\n0,0,1)","#FFFFFF"],["hsla(0,\n0%,100%,1)","#000000"]] as const){
 assert.equal(validNotePaperColor(input),true,input);
 assert.equal(noteCaretColor(input),expected);
}
assert.equal(validNotePaperColor("rgb(2\n55 0 0)"),false);
assert.equal(validNotePaperColor("hsl(0 0\n% 0%)"),false);

 // Shared custom picker accepts short opaque hex without changing saved
 // storage format or applying values on an untouched field.
 assert.equal(editedPickerHex("#abc",true),"#AABBCC");
 assert.equal(editedPickerHex("123",true),"#112233");
 assert.equal(editedPickerHex("#abc",false),null);
 assert.equal(editedPickerHex("#abcd",true),null);
 assert.ok(e.includes('aria-label="Предпросмотр оформления листа"'));
 assert.ok(e.includes('aria-label="Предпросмотр разметки листа"'));

import {opaquePaperPreview,layeredPaperCaretColor} from "../src/lib/note-caret-color";
import {paperCaretColor} from "../src/lib/note-paper";
assert.equal(opaquePaperPreview("transparent","#101218"),"rgb(16, 18, 24)");
assert.equal(opaquePaperPreview("rgba(255,255,255,.5)","#000"),"rgb(128, 128, 128)");
assert.equal(opaquePaperPreview("invalid","#fff"),"rgb(255, 255, 255)");
for(const rule of PAPER_RULES){
 assert.equal(paperCaretColor("solid",rule.id,"#ffffff","#ffffff"),"#000000");
 assert.equal(paperCaretColor("solid",rule.id,"#000000","#ffffff"),"#FFFFFF");
}
assert.equal(layeredPaperCaretColor("#777777","#fff",[]),noteCaretColor("#777777","#fff"));
assert.equal(layeredPaperCaretColor("#777777","#fff",[["rgba(0,0,0,.4)"]]),"#FFFFFF");
assert.equal(layeredPaperCaretColor("#777777","#fff",[["rgba(255,255,255,.4)"]]),"#000000");
assert.equal(paperCaretColor("solid","grid","transparent","#101218"),"#FFFFFF");
assert.ok(e.includes("opaquePaperPreview(canvasBg,paperBackdrop)"));

import {paperRuleSpacing,paperRuleDescription} from "../src/lib/note-paper";
assert.equal(paperRuleSpacing("plain"),null);assert.equal(paperRuleDescription("plain"),"Без разметки");
for(const [rule,step] of [["lined",28],["linedWide",36],["linedFine",20],["grid",24],["gridFine",16],["gridWide",36],["dots",20],["dotsFine",12],["margin",28],["marginRight",28]] as const){
 assert.equal(paperRuleSpacing(rule),step);assert.ok(paperRuleDescription(rule).includes(String(step)+" px"));
 const style=paperAppearance("solid",rule,"#fff");assert.ok(style.backgroundSize?.includes(`${step}px ${step}px`)||style.backgroundImage?.includes(`${step}px)`));
}
assert.ok(paperRuleDescription("marginRight").includes("справа"));assert.ok(paperRuleDescription("margin").includes("слева"));
assert.ok(e.includes("paperRuleDescription(rule.id)"));

import {commonCardColor} from "../src/lib/note-appearance";
assert.equal(commonCardColor([]),null);
assert.equal(commonCardColor([{},{}]),"");
assert.equal(commonCardColor([{cardColor:"#abc"},{cardColor:"#AABBCC"}]),"#AABBCC");
assert.equal(commonCardColor([{}, {cardColor:"#abc"}]),null);
assert.equal(commonCardColor([{cardColor:"bad color"}]),null);

import {paperInkContrast} from "../src/lib/note-caret-color";
assert.equal(paperInkContrast("#000","#fff","#fff"),21);
assert.equal(paperInkContrast("#fff","#fff","#fff"),1);
assert.equal(paperInkContrast("#fff","transparent","#000"),21);
assert.equal(paperInkContrast("unsupported","#fff","#fff"),null);
assert.ok((paperInkContrast("rgba(0,0,0,.1)","#fff","#fff")??21)<4.5);
assert.ok(e.includes("color:previewInk"));
assert.ok(e.includes('borderLeft:"2px solid "+paperCaretColor'));

// Decorative gradients affect the palette; the caret samples the same layers.
{
 const bg="#666666",backdrop="#ffffff";
 assert.ok(paperAppearance("solid","grid",bg,backdrop).backgroundImage?.includes("226,232,240"));
 assert.ok(paperAppearance("mist","grid",bg,backdrop).backgroundImage?.includes("66,84,112"));
 assert.ok(paperAppearance("mist","marginRight",bg,backdrop).backgroundImage?.includes("216,79,90"));
 assert.equal(paperCaretColor("mist","grid",bg,backdrop),layeredPaperCaretColor(bg,backdrop,[["rgba(255,255,255,.6)"],["rgba(66,84,112,.15)"],["rgba(66,84,112,.15)"]]));
 assert.equal(paperCaretColor("mist","marginRight",bg,backdrop),layeredPaperCaretColor(bg,backdrop,[["rgba(255,255,255,.6)"],["rgba(66,84,112,.15)"],["rgba(216,79,90,.3)"]]));
}

import {paperTextContrast} from "../src/lib/note-paper";
import {layeredPaperInkContrast} from "../src/lib/note-caret-color";
assert.equal(paperTextContrast("#000","solid","plain","#fff","#fff"),21);
assert.equal(paperTextContrast("unsupported","mist","grid","#fff","#fff"),null);
assert.ok(paperTextContrast("#fff","mist","plain","#000","#fff")!<4.5);
assert.ok(paperTextContrast("#000","solid","grid","#fff","#fff")!<21);
assert.equal(layeredPaperInkContrast("#888","#000","#fff",[["rgba(255,255,255,.8)"]]),1);
assert.equal((e.match(/paperTextContrast\(previewInk,paperMood,paperRule,canvasBg,paperBackdrop\)/g)??[]).length,2);

assert.ok(e.includes("paperTextContrast(previewInk,mood.id,paperRule,paperMoodBackground("));
assert.ok(e.includes("paperTextContrast(previewInk,paperMood,rule.id,canvasBg,paperBackdrop)"));
assert.equal((e.match(/Низкий контраст текста/g)??[]).length,2);

 // Translucent ink can cross equal luminance inside a gradient too.
 assert.equal(layeredPaperInkContrast("rgba(128,128,128,.7)","#000","#fff",[["rgba(255,255,255,.8)"]]),1);
 assert.equal(layeredPaperInkContrast("transparent","#222","#fff",[["rgba(255,255,255,.8)"]]),1);
 assert.ok(layeredPaperInkContrast("rgba(0,0,0,.7)","#fff","#fff",[["rgba(128,128,128,.1)"]])!>1);

 import {colorPickerKeyboard} from "../src/lib/note-appearance";
 assert.deepEqual(colorPickerKeyboard([120,0,0],"hue","ArrowRight"),[121,0,0]);
 assert.deepEqual(colorPickerKeyboard([120,.5,.5],"hue","ArrowRight",true),[135,.5,.5]);
 assert.deepEqual(colorPickerKeyboard([120,.5,.5],"hue","Home"),[0,.5,.5]);
 assert.deepEqual(colorPickerKeyboard([120,.5,.5],"hue","End"),[359.9,.5,.5]);
 assert.deepEqual(colorPickerKeyboard([120,0,1],"sv","ArrowLeft"),[120,0,1]);
 assert.deepEqual(colorPickerKeyboard([120,0,1],"sv","ArrowDown",true),[120,0,.9]);
 assert.equal(colorPickerKeyboard([NaN,0,0],"hue","Home"),null);
 assert.equal(colorPickerKeyboard([120,.5,.5],"sv","Enter"),null);
 assert.ok(colorGrid.includes('onKeyDown={e=>keyboard(e,"sv")}'));
 assert.ok(colorGrid.includes('onKeyDown={e=>keyboard(e,"hue")}'));

 // A saturated mixed-color gradient has a darker interior than its
 // endpoint colors. Contrast must not report only the endpoints.
 {
  const endpoints=layeredPaperInkContrast("#000","#ff0000","#fff",[]);
  const opposite=layeredPaperInkContrast("#000","#0000ff","#fff",[]);
  const mixed=layeredPaperInkContrast("#000","#ff0000","#fff",[["#0000ff"]]);
  assert.ok(mixed!<Math.min(endpoints!,opposite!));
  assert.equal(layeredPaperInkContrast("#777","#000","#fff",[["#fff"]]),1);
  assert.equal(layeredPaperCaretColor("#777","#fff",[]),noteCaretColor("#777","#fff"));
 }
 assert.equal(colorPickerPoint(Number.MAX_VALUE,0,{left:-Number.MAX_VALUE,top:0,width:1,height:1}),null);
 assert.equal(colorPickerPoint(1,1,{left:0,top:0,width:Number.MIN_VALUE,height:1}),null);

 // Explicit swatch/wheel choices discard an older uncommitted HEX draft,
 // even when the chosen value equals the current prop.
 assert.ok(colorGrid.includes("onClick={() => chooseColor(c)}"));
 assert.ok(colorGrid.includes("onChange={chooseColor}"));
 const choose=colorGrid.slice(colorGrid.indexOf("const chooseColor="),colorGrid.indexOf("const [custom"));
 assert.ok(choose.includes("hexDirty.current=false;"));
 assert.ok(choose.includes("setHex(color.toUpperCase())"));
 // Cache reuse must not confuse the theme, background, or ruling.
 {
  const sample=[["rgba(255,255,255,.4)"]];
  const original=layeredPaperCaretColor("#777","#fff",sample);
  assert.equal(original,"#000000");
  assert.equal(layeredPaperCaretColor("#777","#fff",[["rgba(0,0,0,.4)"]]),"#FFFFFF");
  for(let i=0;i<40;i++)layeredPaperCaretColor("rgb("+i+" 0 0)","#fff",sample);
  assert.equal(layeredPaperCaretColor("#777","#fff",sample),original);
  assert.equal(layeredPaperInkContrast("#000","#fff","#fff",[]),21);
 }

// Short HEX paper/card colors initialize the same HSV controls as full HEX.
import {hexToPickerHsv} from "../src/lib/note-appearance";
for(const [short,full] of [["#abc","#AABBCC"],["#123","#112233"],["#f00","#FF0000"],["#000","#000000"]])
 assert.deepEqual(hexToPickerHsv(short),hexToPickerHsv(full));
assert.deepEqual(hexToPickerHsv("#f00"),[0,1,1]);
assert.deepEqual(hexToPickerHsv("#000"),[0,0,0]);
assert.ok(colorGrid.includes("hexToPickerHsv(value)"));
assert.ok(colorGrid.includes("pickerDisplayHex(value)??value.toUpperCase()"));

// Existing saved CSS colors use the same paper, cursor and exact picker values.
import {opaquePaperHex} from "../src/lib/note-caret-color";
import {pickerDisplayHex} from "../src/lib/note-appearance";
for(const [css,hex] of [["rgb(+255 0e0 0)","#FF0000"],["hsl(+1.2e2deg 1e2% +5e1%)","#00FF00"],["rgba(2.55e2,0,0,1e0)","#FF0000"],["hsl(.5turn 100% 50%)","#00FFFF"],["white","#FFFFFF"],["#abcd",null]] as const){
 assert.equal(validNotePaperColor(css),true,css);
 assert.equal(opaquePaperHex(css),hex,css);
 if(hex){assert.equal(pickerDisplayHex(css),hex);assert.deepEqual(hexToPickerHsv(css),hexToPickerHsv(hex));assert.equal(noteCaretColor(css),noteCaretColor(hex));}
}
for(const invalid of ["rgb(1e999 0 0)","rgb(-1 0 0)","hsl(0 101% 50%)","rgb(1e+ 0 0)","rgb(2. 0 0)"])assert.equal(validNotePaperColor(invalid),false,invalid);
assert.equal(opaquePaperHex("rgb(10.5 0 0)"),null);
assert.equal(opaquePaperHex("rgba(0,0,0,.5)"),null);
assert.equal(paperAppearance("solid","grid","rgb(+255 0e0 0)").backgroundImage,paperAppearance("solid","grid","#ff0000").backgroundImage);
assert.equal(paperCaretColor("mist","grid","rgb(+255 0e0 0)","#fff"),paperCaretColor("mist","grid","#ff0000","#fff"));

// Paint and contrast use the same default surface for unsupported paper.
assert.equal(paperAppearance("solid","grid","invalid-color").backgroundImage,paperAppearance("solid","grid","#fff").backgroundImage);
assert.equal(paperAppearance("solid","margin","invalid-color").backgroundImage,paperAppearance("solid","margin","#fff").backgroundImage);
assert.equal(paperCaretColor("solid","grid","invalid-color","#fff"),"#000000");
assert.equal(noteCaretColor(" ".repeat(101)+"#fff","#101218"),"#FFFFFF");
assert.equal(opaquePaperHex(" ".repeat(101)+"#fff"),null);
// Named basic colors imported from HTML get identical ruling, cursor and
// HEX/HSV previews without changing the saved source or card storage format.
for(const [name,hex] of [["red","#FF0000"],["NAVY","#000080"],["grey","#808080"],["aqua","#00FFFF"],["orange","#FFA500"],["rebeccapurple","#663399"]] as const){
 assert.equal(validNotePaperColor(name),true);
 assert.equal(opaquePaperHex(name),hex);
 assert.equal(pickerDisplayHex(name),hex);
 assert.deepEqual(hexToPickerHsv(name),hexToPickerHsv(hex));
 assert.equal(noteCaretColor(name),noteCaretColor(hex));
 assert.deepEqual(paperAppearance("solid","grid",name),paperAppearance("solid","grid",hex));
 assert.equal(paperTextContrast("white","solid","margin",name,"#fff"),paperTextContrast("#fff","solid","margin",hex,"#fff"));
}
for(const invalid of ["currentColor","inherit","constructor","__proto__","url(red)"])assert.equal(validNotePaperColor(invalid),false);

// Mixed-channel gradients can be darker between fixed quarter samples.
{
 const sample=layeredPaperInkContrast("#000","#ff0000","#fff",[["#0000ff"]])!;
 const lum=(rgb:number[])=>rgb.map(x=>{const v=x/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);
 const fixed=Math.min(...[0,.25,.5,.75,1].map(t=>(lum([255*(1-t),0,255*t])+.05)/.05));
 const dense=Math.min(...Array.from({length:1001},(_,i)=>(lum([255*(1-i/1000),0,255*i/1000])+.05)/.05));
 assert.ok(sample<fixed);
 assert.ok(Math.abs(sample-dense)<.00001);
 assert.equal(layeredPaperInkContrast("#000","#ff0000","#fff",[["#0000ff"]]),sample);
}

import {paperEditorAppearance} from "../src/lib/note-paper";
for(const [mood,rule,attachment] of [["solid","plain",undefined],["mist","plain","scroll"],["solid","lined","local"],["mist","grid","local,local,scroll"],["lavender","marginRight","local,local,scroll"],["solid","dotsFine","local"]] as const){
 const actual=paperEditorAppearance(mood,rule,"#fff");
 assert.equal(actual.backgroundAttachment,attachment);
 assert.equal(actual.backgroundImage,paperAppearance(mood,rule,"#fff").backgroundImage);
 assert.equal(actual.backgroundSize,paperAppearance(mood,rule,"#fff").backgroundSize);
}
assert.ok(e.includes("...paperEditorAppearance(paperMood,paperRule,canvasBg,paperBackdrop)"));
for(const [name,hex] of [["ivory","#FFFFF0"],["lavender","#E6E6FA"],["aliceblue","#F0F8FF"],["lightgrey","#D3D3D3"],["mintcream","#F5FFFA"],["lightyellow","#FFFFE0"]] as const){
 assert.equal(validNotePaperColor(name),true);
 assert.equal(opaquePaperHex(name),hex);
 assert.equal(pickerDisplayHex(name),hex);
 assert.equal(paperCaretColor("mist","grid",name,"#fff"),paperCaretColor("mist","grid",hex,"#fff"));
 assert.deepEqual(paperAppearance("solid","margin",name),paperAppearance("solid","margin",hex));
}
