import {strict as assert} from "node:assert";import {readFileSync} from "node:fs";
import {clipboardDirection,safeClipboardColor,safeMarkdownInline,literalPlainClipboardHtml} from "../src/lib/wave-smart-paste";
const paste=readFileSync("src/lib/wave-smart-paste.ts","utf8");
const editor=readFileSync("src/routes/editor.$id.tsx","utf8");
for(const name of ["safeBrowserClipboardHtml","SCRIPT","IFRAME","PICTURE","normalizedSafeNoteLink","MAX_PASTE_HTML"])assert.ok(paste.includes(name),name);
for(const name of ["PMDOMParser.fromSchema","parseSlice(container)","replaceSelection(slice)","safeBrowserClipboardHtml(html)"])assert.ok(editor.includes(name),name);
for(const tag of ["TABLE","THEAD","TBODY","TR","TH","TD","TEMPLATE","SELECT","TEXTAREA"])assert.ok(paste.includes(`"${tag}"`),tag);
assert.ok(editor.includes("if(!cleaned)return pastePlain();"),
 "Rejected HTML must not fall through to an unfiltered default rich paste");
assert.ok(editor.includes("_view.state.tr.insertText(plain)"),
 "When rejecting pasted HTML, retain ordinary text rather than silently losing it");
assert.ok(editor.includes("if(!slice.content.size)return false;"));
assert.ok(!paste.includes("fetch("));console.log("Offline safe rich clipboard importer wired");

for(const token of ["element.style.backgroundColor","out.style.backgroundColor=highlight",
 "out.style.fontSize=size","out.style.fontWeight=\"bold\"",
 'out.style.fontStyle="italic"',"out.style.textDecorationLine=line",
 'const highlight=safeClipboardColor(element.style.backgroundColor)',
 'const size=safeClipboardFontSize(element.style.fontSize)','if(size)out.style.fontSize=size']){
 assert.ok(paste.includes(token),token);
}
assert.ok(!paste.includes("out.style.cssText"),"Never paste arbitrary clipboard styles");
assert.ok(paste.includes('normalizedSafeNoteLink(element.getAttribute("href")||"")'),
 "Pasted links must use the shared strict URL allowlist");
assert.ok(paste.includes('if(url.protocol==="http:"||url.protocol==="https:")')===false,
 "No permissive unconditional URL acceptance");


// Browser/WebView typically normalizes #ff0000 into rgb(255, 0, 0).
// These are behavioral tests of the actual sanitizer shared by both styles.
for(const [input,want] of [
 ["#A1b2C3","#a1b2c3"],["#f08","#ff0088"],
 ["rgb(255, 0, 17)","#ff0011"],["rgba(10, 20, 30, 1)","#0a141e"],
 ["rgb(0,0,0)","#000000"],["rgba(255, 255, 255, 1.0)","#ffffff"]
])assert.equal(safeClipboardColor(input),want,input);
for(const input of [
 "rgba(1,2,3,.5)","rgba(1,2,3,0)","rgba(1,2,3,1.5)",
 "rgb(256, 0, 0)","rgb(-1, 0, 0)","rgb(0,0,999)",
 "transparent","currentColor","var(--secret)","url(javascript:alert(1))",
 "#abcd","unknown-color","rgb(10%,20%,30%)","", "rgb(0,0,0);background:url(x)"
])assert.equal(safeClipboardColor(input),"","Unsafe or lossy CSS must not survive: "+input);
assert.ok(paste.includes("if(ink)out.style.color=ink"));
assert.ok(paste.includes("if(highlight)out.style.backgroundColor=highlight"));

assert.ok(paste.includes('if(href)out.setAttribute("href",href)'));
assert.equal(paste.split('if(direction)out.setAttribute("dir",direction);').length-1,2,
 "Copied rich text and checklist rows must preserve resolved direction");
assert.equal(clipboardDirection(" RTL ","",null,"English"),"rtl");
assert.equal(clipboardDirection(null,"","rtl","English"),"rtl");
assert.equal(clipboardDirection("ltr","","rtl","שלום"),"ltr");
assert.equal(clipboardDirection("auto","",null,"123 שלום"),"rtl");
assert.equal(clipboardDirection("auto","",null,"123 Қазақша"),"ltr");
assert.equal(clipboardDirection("rtl","ltr",null,"שלום"),"ltr");
assert.equal(clipboardDirection("invalid","url(x)",null,"text"),null);
assert.ok(paste.includes("clean(child,direction,logicalAlign)"));

assert.equal(safeMarkdownInline("[Почта](mailto:notes@example.kz)"),
 '<a href="mailto:notes@example.kz">Почта</a>');
assert.equal(safeMarkdownInline("[Телефон](tel:+77001234567)"),
 '<a href="tel:+77001234567">Телефон</a>');
assert.equal(safeMarkdownInline("[Сайт](https://example.kz/path?a=1&b=2)"),
 '<a href="https://example.kz/path?a=1&amp;b=2">Сайт</a>');
assert.equal(safeMarkdownInline("[Нельзя](mailto:broken-address)"),
 "[Нельзя](mailto:broken-address)");
assert.ok(!safeMarkdownInline("[Нельзя](javascript:alert(1))").includes("<a "));
assert.ok(!safeMarkdownInline("[Нельзя](https://user:pass@example.kz)").includes("<a "));

assert.equal(literalPlainClipboardHtml("  A\r\n\r\nשלום <x>&"),'<p>  A</p><p></p><p dir="rtl">שלום &lt;x&gt;&amp;</p>');
assert.equal(literalPlainClipboardHtml("- [x] text\n<script>"),"<p>- [x] text</p><p>&lt;script&gt;</p>");
assert.equal(literalPlainClipboardHtml(""),"");
assert.equal(literalPlainClipboardHtml("a\n".repeat(4096)),"");
assert.ok(paste.includes('tag==="SPAN"||textBlock.has(tag)'));
assert.ok(editor.includes('parseSlice(container,{preserveWhitespace:"full"})'));
assert.ok(editor.includes('literalPlainClipboardHtml(plain)'));
assert.ok(editor.includes('if(inCode){'));

import {safeClipboardFont,safeClipboardFontSize} from "../src/lib/wave-smart-paste";
assert.ok(safeClipboardFont('"Times New Roman", serif').includes("Tinos"));
assert.ok(safeClipboardFont("Roboto").includes("Roboto"));
assert.equal(safeClipboardFont("unknown, sans-serif"),"");
assert.equal(safeClipboardFont("url(https://example.com/a)"),"");
assert.equal(safeClipboardFontSize("12pt"),"16px");
assert.equal(safeClipboardFontSize("10.5px"),"10.5px");
assert.equal(safeClipboardFontSize("54pt"),"72px");
assert.equal(safeClipboardFontSize("55pt"),"");
assert.equal(safeClipboardFontSize("calc(12px)"),"");
assert.ok(paste.includes("clipboardVisibleText(element)"));
assert.ok(paste.includes('copy.querySelectorAll("[data-wave-tape]")'));

for(const [input,expected] of [["8px","8px"],["72px","72px"],["6pt","8px"],["7.99px",""],["72.01px",""],["-12px",""],["100%",""],["1e1px",""],["12px; color:red",""]])assert.equal(safeClipboardFontSize(input),expected,input);

import {safeClipboardAlignment} from "../src/lib/wave-smart-paste";
assert.equal(safeClipboardAlignment("start","rtl"),"right");
assert.equal(safeClipboardAlignment("end","rtl"),"left");
assert.equal(safeClipboardAlignment("start","ltr"),"left");
assert.equal(safeClipboardAlignment("end",null),"right");
assert.equal(safeClipboardAlignment("center","rtl"),"center");
assert.equal(safeClipboardAlignment("justify","rtl"),"justify");
assert.equal(safeClipboardAlignment("right","ltr"),"right");
assert.equal(safeClipboardAlignment("start; color:red","rtl"),"");
assert.equal(safeClipboardAlignment("var(--align)","rtl"),"");
assert.ok(paste.includes("safeClipboardAlignment(logicalAlign,direction)"));

for(const [input,expected] of [
 ["#1a2b3cff","#1a2b3c"],["#a3ff","#aa33ff"],["rgb(10 20 30)","#0a141e"],
 ["rgb(10 20 30 / 100%)","#0a141e"],["rgba(10 20 30 / 1.0)","#0a141e"]
])assert.equal(safeClipboardColor(input),expected,input);
for(const input of ["#1a2b3cfe","#a3fe","rgb(10 20 30 / 99%)","rgb(10 20 30 / .5)",
 "rgb(10 20 256)","rgb(10, 20 30)","rgb(10 20 30 / 1);background:url(x)"])
 assert.equal(safeClipboardColor(input),"",input);

import {safeClipboardLegacyFontSize,safeClipboardBold} from "../src/lib/wave-smart-paste";
assert.equal(safeClipboardFont('"Unknown Webfont", "Times New Roman", serif'),safeClipboardFont("Times New Roman"));
assert.equal(safeClipboardFont("unknown, Roboto"),safeClipboardFont("Roboto"));
assert.equal(safeClipboardFont("url(unsafe), Roboto"),"");
assert.equal(safeClipboardLegacyFontSize("1"),"10px");
assert.equal(safeClipboardLegacyFontSize("7"),"48px");
for(const input of ["0","8","+2","3px","url(x)","",null])assert.equal(safeClipboardLegacyFontSize(input),"");
for(const input of ["bold","600","650","900","1000"])assert.equal(safeClipboardBold(input),true);
for(const input of ["normal","500","1001","bolder","6e2","600px"])assert.equal(safeClipboardBold(input),false);
assert.ok(paste.includes('tag==="FONT"?"span":tag.toLowerCase()'));
assert.ok(paste.includes('safeClipboardLegacyFontSize(element.getAttribute("size"))'));

import {inheritedClipboardAlignment} from "../src/lib/wave-smart-paste";
assert.equal(inheritedClipboardAlignment(" START ","center"),"start");
assert.equal(inheritedClipboardAlignment("","end"),"end");
assert.equal(inheritedClipboardAlignment("var(--unknown)","center"),"center");
assert.equal(inheritedClipboardAlignment("left","right"),"left");
assert.equal(safeClipboardAlignment(inheritedClipboardAlignment("","start"),"rtl"),"right");
assert.equal(safeClipboardAlignment(inheritedClipboardAlignment("","start"),"ltr"),"left");
assert.ok(paste.includes("source.documentElement"));
assert.ok(paste.includes("source.body.style.direction,htmlDirection"));
assert.ok(paste.includes("clean(child,bodyDirection,bodyAlign)"));

import {clipboardVisibleText} from "../src/lib/wave-smart-paste";
import {fontNameFromCss} from "../src/lib/app-fonts";
// Test direction input extraction with a minimal DOM double.
const removedNodes=new Set<string>();
const fragment={
 tagName:"DIV",hasAttribute:()=>false,textContent:"English secret مرحبا",
 querySelector:()=>({}),
 cloneNode:()=>({
  querySelectorAll:(selector:string)=>selector==="[data-wave-tape]"
    ?[{remove:()=>removedNodes.add("tape")}]
    :selector.includes("SCRIPT")&&selector.includes("STYLE")
      ?[{remove:()=>removedNodes.add("forbidden")}]:[],
  get textContent(){return removedNodes.has("tape")&&removedNodes.has("forbidden")?"مرحبا":"English secret مرحبا";}
 })
} as unknown as HTMLElement;
assert.equal(clipboardDirection("auto","",null,clipboardVisibleText(fragment)),"rtl");
assert.equal(fragment.textContent,"English secret مرحبا");
assert.equal(clipboardVisibleText({tagName:"SCRIPT",hasAttribute:()=>false} as unknown as HTMLElement),"");
assert.equal(clipboardVisibleText({tagName:"SPAN",hasAttribute:()=>true} as unknown as HTMLElement),"");
assert.equal(fontNameFromCss("unbundled-example"),undefined);
assert.ok(editor.includes('fontNameFromCss(currentFontFamily)??"Шрифт"'));

 // Children of imported atomic dividers cannot determine surrounding direction.
 assert.equal(clipboardVisibleText({tagName:"DIV",hasAttribute:(name:string)=>name==="data-wave-page-break"} as unknown as HTMLElement),"");
 const pageRemoved=new Set<string>();
 const pageFragment={
  tagName:"DIV",hasAttribute:()=>false,textContent:"English שלום",
  querySelector:()=>({}),
  cloneNode:()=>({
   querySelectorAll:(selector:string)=>selector.includes("DIV[data-wave-page-break]")?[{remove:()=>pageRemoved.add("divider")}]:[],
   get textContent(){return pageRemoved.has("divider")?"שלום":"English שלום";}
  })
 } as unknown as HTMLElement;
 assert.equal(clipboardDirection("auto","",null,clipboardVisibleText(pageFragment)),"rtl");
 assert.equal(pageFragment.textContent,"English שלום");

assert.equal(clipboardVisibleText({tagName:"PICTURE",hasAttribute:()=>false} as unknown as HTMLElement),"");
const hiddenFoldRemoved=new Set<string>();
const foldedFragment={
 tagName:"DIV",hasAttribute:()=>false,textContent:"English hidden שלום",
 querySelector:()=>({}),
 cloneNode:()=>({
  querySelectorAll:(selector:string)=>selector.includes("SECTION[data-wave-fold]")?[{remove:()=>hiddenFoldRemoved.add("fold")}]:[],
  get textContent(){return hiddenFoldRemoved.has("fold")?"שלום":"English hidden שלום";}
 })
} as unknown as HTMLElement;
assert.equal(clipboardDirection("auto","",null,clipboardVisibleText(foldedFragment)),"rtl");
assert.equal(foldedFragment.textContent,"English hidden שלום");
assert.ok(paste.includes('["UL","OL","LI","TABLE","THEAD","TBODY","TFOOT","TR","TD","TH","SECTION","ASIDE"].includes(tag)'));

 // Preserve exactly representable opaque percentage colours, not rounded or mixed legacy values.
 for(const [input,expected] of [
  ["rgb(20%,40%,60%)","#336699"],["rgb(100% 0% 20% / 100%)","#ff0033"],
  ["rgba(20%, 40%, 60%, 100%)","#336699"],["rgb(20% 102 60%)","#336699"],
  ["rgb(10.0 20.0 30.0)","#0a141e"]
 ])assert.equal(safeClipboardColor(input),expected,input);
 for(const input of ["rgb(10%,20%,30%)","rgb(20%,102,60%)","rgb(20% 40% 60% / 99%)","rgb(10.1 20 30)","rgb(20%\u00a040% 60%)","rgb(101% 0% 0%)"])
  assert.equal(safeClipboardColor(input),"",input);

{
 let removed=false;
 const imported={tagName:"DIV",hasAttribute:()=>false,textContent:"English שלום",
  querySelector:()=>({}),
  cloneNode:()=>({querySelectorAll:(selector:string)=>selector.includes("[hidden]")&&selector.includes("BDI")?[{remove:()=>{removed=true;}}]:[],
   get textContent(){return removed?"שלום":"English שלום";}})
 } as unknown as HTMLElement;
 assert.equal(clipboardDirection("auto","",null,clipboardVisibleText(imported)),"rtl");
 assert.equal(imported.textContent,"English שלום");
}

assert.equal(clipboardVisibleText({tagName:"P",hasAttribute:(name:string)=>name==="hidden",textContent:"שלום"} as unknown as HTMLElement),"");

 // CSS direction is isolated for the enclosing auto block; ordinary
 // colored text remains eligible and source DOM is never changed.
 {
  let text="English שלום";
  const imported={tagName:"DIV",hasAttribute:()=>false,textContent:text,
   querySelector:()=>({}),
   cloneNode:()=>({querySelectorAll:(selector:string)=>selector==="[style]"?[
    {style:{direction:""},remove:()=>{throw Error("ordinary style removed");}},
    {style:{direction:"ltr"},remove:()=>{text="שלום";}}
   ]:[],get textContent(){return text;}})
  } as unknown as HTMLElement;
  assert.equal(clipboardDirection("auto","",null,clipboardVisibleText(imported)),"rtl");
  assert.equal(imported.textContent,"English שלום");
 }

 // The same direction contract is used for direct HTML and clipboard.
 assert.equal(clipboardDirection("ltr","rtl",null,"English"),"rtl");
 assert.equal(clipboardDirection("auto","ltr",null,"שלום"),"ltr");
 {
  let text="English שלום";
  const imported={tagName:"P",hasAttribute:()=>false,querySelector:()=>true,cloneNode:()=>({
   querySelectorAll:(selector:string)=>selector==="[style]"?[{style:{visibility:"hidden"},remove(){text="שלום";}}]:[],
   get textContent(){return text;}
  })} as unknown as HTMLElement;
  assert.equal(clipboardDirection("auto","",null,clipboardVisibleText(imported)),"rtl");
 }

// Invalid dir attributes must not suppress the first visible letter.
{
 const removed:string[]=[];
 const imported={tagName:"P",hasAttribute:()=>false,querySelector:()=>true,cloneNode:()=>({
  querySelectorAll:(selector:string)=>selector==="[dir]"?[
   {getAttribute:()=>"unknown",style:{},remove(){removed.push("invalid");}},
   {getAttribute:()=>"ltr",style:{},remove(){removed.push("ltr");}}
  ]:[],
  get textContent(){return removed.includes("invalid")?"English":"שלום English";}
 })} as unknown as HTMLElement;
 assert.equal(clipboardDirection("auto","",null,clipboardVisibleText(imported)),"rtl");
 assert.deepEqual(removed,["ltr"]);
}

// Named colors and exact HSL imported from browsers use the same safe
// color model as the editor; translucent and fractional colors stay rejected.
for(const [input,expected] of [["red","#ff0000"],["navy","#000080"],["rebeccapurple","#663399"],["hsl(120 100% 50%)","#00ff00"],["hsl(240deg 100% 50% / 100%)","#0000ff"],["rgb(+255 0e0 0)","#ff0000"]])assert.equal(safeClipboardColor(input),expected,input);
for(const input of ["hsl(0 100% 50% / .5)","hsl(0 100% 25%)","currentColor","__proto__","rgba(1,2,3)"," ".repeat(101)+"#fff"])assert.equal(safeClipboardColor(input),"",input);

for(const style of [{display:"none"},{visibility:"hidden"},{visibility:"collapse"}])assert.equal(clipboardVisibleText({tagName:"P",style,hasAttribute:()=>false,textContent:"שלום"} as unknown as HTMLElement),"");

// Browser styles may retain fractional font weights and subpixel sizes.
for(const [input,expected] of [["12.125px","12.13px"],["9.375pt","12.5px"],["8.000001px","8px"],["72.000001px",""],["7.999999px",""],["12.1234567px",""]])assert.equal(safeClipboardFontSize(input),expected,input);
for(const weight of ["600.0","650.25","999.999","1000.000"])assert.equal(safeClipboardBold(weight),true,weight);
for(const weight of ["599.999","1000.001","600.1234567","600.5px"])assert.equal(safeClipboardBold(weight),false,weight);
