/** Safe offline import of formatted HTML from browsers and other apps.
 * The clipboard is untrusted; never load remote images or execute embeds.
 * Tiptap will parse the returned small allowlisted HTML into editor nodes. */
import {directionForText,removeIndependentCssDirection} from "./wave-text-direction";
import {normalizedSafeNoteLink} from "./external-links";
import {APP_FONTS} from "./app-fonts";
/** Only explicit RTL text needs a direction attribute. The editor retains
 * its existing defaults for Latin, Cyrillic, Kazakh, Japanese and Chinese. */
export function clipboardRtlAttribute(value:string):string{
 return directionForText(value)==="rtl"?' dir="rtl"':"";
}
const allowed=new Set(["P","DIV","BR","H1","H2","H3","H4","H5","H6","UL","OL","LI","TABLE","THEAD","TBODY","TFOOT","TR","TH","TD","BLOCKQUOTE","STRONG","B","EM","I","U","S","DEL","CODE","PRE","A","SPAN","HR","SECTION","ASIDE","FONT"]);
const forbidden=new Set(["SCRIPT","STYLE","IFRAME","OBJECT","EMBED","FORM","INPUT","META","LINK","SVG","MATH","VIDEO","AUDIO","NOSCRIPT","TEMPLATE","BUTTON","SELECT","TEXTAREA"]);
const textBlock=new Set(["P","DIV","H1","H2","H3","H4","H5","H6","BLOCKQUOTE","PRE"]);
export const MAX_PASTE_HTML=250_000;
/** Bound both depth and node count BEFORE the recursive HTML sanitizer runs.
 * Untrusted web clipboard content can contain thousands of nested elements. */
export const MAX_PASTE_NODES=4096;
export const MAX_PASTE_DEPTH=64;
export function clipboardTreeWithinBudget(root:Pick<Node,"childNodes">):boolean{
 const stack:{node:Pick<Node,"childNodes">;depth:number}[]=[{node:root,depth:0}];
 let queued=1;
 while(stack.length){
  const {node,depth}=stack.pop()!;
  if(depth>MAX_PASTE_DEPTH)return false;
  const children=node.childNodes;
  if(children.length>MAX_PASTE_NODES-queued)return false;
  queued+=children.length;
  for(let index=children.length-1;index>=0;index--)
   stack.push({node:children[index],depth:depth+1});
 }
 return true;
}

/** Convert browser-normalized CSS colors into portable opaque hex markup.
 * WebView exposes even a copied "#rrggbb" as "rgb(r, g, b)" through
 * element.style.color. Only opaque, valid RGB is allowed; no CSS variables,
 * named colors, transparent overlays or arbitrary pasted style expressions. */
export function safeClipboardColor(value:string):string{
 const input=value.trim().toLowerCase();
 if(/^#[0-9a-f]{6}$/.test(input))return input;
 // Explicit alpha is accepted only when fully opaque. Preserve the exact
 // color, never silently flatten translucency onto a different background.
 if(/^#[0-9a-f]{6}ff$/.test(input))return input.slice(0,7);
 if(/^#[0-9a-f]{3}f$/.test(input))return "#"+input.slice(1,4).split("").map(ch=>ch+ch).join("");
 if(/^#[0-9a-f]{3}$/.test(input))
  return "#"+input.slice(1).split("").map(ch=>ch+ch).join("");
 // Exact percentage channels can be represented without changing their
 // colour. Reject fractional byte values instead of rounding them.
 const channel=String.raw`(\d{1,3}(?:\.\d{1,6})?%?)`;
 const alpha=String.raw`(1(?:\.0+)?|100(?:\.0+)?%)`;
 const ws=String.raw`[\x20\t\r\n\f]`;
 const legacy=new RegExp("^rgba?\\("+ws+"*"+channel+ws+"*,"+ws+"*"+channel+ws+"*,"+ws+"*"+channel+"(?:"+ws+"*,"+ws+"*"+alpha+")?"+ws+"*\\)$").exec(input);
 const modern=new RegExp("^rgba?\\("+ws+"*"+channel+ws+"+"+channel+ws+"+"+channel+"(?:"+ws+"*/"+ws+"*"+alpha+")?"+ws+"*\\)$").exec(input);
 const rgb=legacy??modern;
 if(!rgb||(!input.startsWith("rgb(")&&!rgb[4]&&legacy))return "";
 const channels=rgb.slice(1,4);
 if(legacy&&channels.some(v=>v.endsWith("%")!==channels[0].endsWith("%")))return "";
 const values=channels.map(v=>v.endsWith("%")?Number(v.slice(0,-1))*255/100:Number(v));
 if(values.some(v=>!Number.isFinite(v)||v<0||v>255||Math.abs(v-Math.round(v))>1e-9))return "";
 return "#"+values.map(v=>Math.round(v).toString(16).padStart(2,"0")).join("");
}


/** Resolve only the standard dir values and explicit CSS direction. A
 * copied wrapper or list can carry direction inherited by its paragraphs. */
export function clipboardDirection(attribute:string|null,css:string,inherited:"ltr"|"rtl"|null,text:string):"ltr"|"rtl"|null{
 const style=css.trim().toLowerCase();
 if(style==="ltr"||style==="rtl")return style;
 const dir=attribute?.trim().toLowerCase();
 if(dir==="ltr"||dir==="rtl")return dir;
 if(dir==="auto")return directionForText(text);
 return inherited;
}
/** Preserve browser logical alignment without accepting arbitrary CSS.
 * The editor stores physical alignment; inherited RTL reverses start/end. */
export function safeClipboardAlignment(value:string,direction:"ltr"|"rtl"|null):string{
 const align=value.trim().toLowerCase();
 if(align==="start")return direction==="rtl"?"right":"left";
 if(align==="end")return direction==="rtl"?"left":"right";
 return ["left","right","center","justify"].includes(align)?align:"";
}
/** Keep inherited logical alignment until the receiving block resolves its direction. */
export function inheritedClipboardAlignment(value:string,inherited:string):string{
 const align=value.trim().toLowerCase();
 return ["left","right","center","justify","start","end"].includes(align)?align:inherited;
}
/** Only fonts already bundled by Wave Notes may survive pasted CSS. */
export function safeClipboardFont(value:string):string{
 if(typeof value!=="string"||value.length>200||/[();{}\\]/.test(value))return "";
 // A copied page may list an unavailable web font before a bundled fallback.
 for(const candidate of value.split(",")){
  const name=candidate.trim().replace(/^(['"])(.*)\1$/,"$2").toLowerCase();
  const font=APP_FONTS.find(font=>font.actual.toLowerCase()===name||font.name.toLowerCase()===name);
  if(font)return font.css;
 }
 return "";
}
export function safeClipboardFontSize(value:string):string{
 const match=/^(\d{1,3}(?:\.\d{1,2})?)(px|pt)$/i.exec(value.trim());
 if(!match)return "";
 const pixels=Number(match[1])*(match[2].toLowerCase()==="pt"?4/3:1);
 if(pixels<8||pixels>72)return "";
 return Math.round(pixels*100)/100+"px";
}
/** Legacy HTML font sizes are absolute indices, not arbitrary CSS values. */
export function safeClipboardLegacyFontSize(value:string|null):string{
 const sizes=["10px","13px","16px","18px","24px","32px","48px"];
 return value!==null&&/^[1-7]$/.test(value.trim())?sizes[Number(value.trim())-1]:"";
}
export function safeClipboardBold(value:string):boolean{
 const weight=value.trim().toLowerCase();
 return weight==="bold"||(/^\d{3,4}$/.test(weight)&&Number(weight)>=600&&Number(weight)<=1000);
}
/** Match the content actually retained by the sanitizer. Removed scripts,
 * styles and other forbidden elements must not determine dir=auto. */
export function clipboardVisibleText(element:HTMLElement):string{
 if(element.hasAttribute("data-wave-tape")||element.hasAttribute("hidden")||forbidden.has(element.tagName)||
    ["PICTURE","SOURCE","BDI"].includes(element.tagName)||
    (element.tagName==="DIV"&&element.hasAttribute("data-wave-page-break")))return "";
 // Exclude discarded media children and concealed sections from the
 // first visible letter, without altering their original DOM or contents.
 // A folded root still resolves its OWN text direction for reopening.
 const removed=Array.from(forbidden).join(",")+",DIV[data-wave-page-break],PICTURE,SOURCE,SECTION[data-wave-fold][data-collapsed='true'],[hidden],BDI,[dir]";
 if(!element.querySelector("[data-wave-tape],"+removed+",[style]"))return element.textContent||"";
 const copy=element.cloneNode(true) as HTMLElement;
 copy.querySelectorAll("[data-wave-tape]").forEach(node=>node.remove());
 copy.querySelectorAll(removed).forEach(node=>node.remove());
 removeIndependentCssDirection(copy);
 return copy.textContent||"";
}
export function safeBrowserClipboardHtml(html:string):string{
 if(typeof html!=="string"||!html.trim()||html.length>MAX_PASTE_HTML)return "";
 const source=new DOMParser().parseFromString(html,"text/html");
 if(!clipboardTreeWithinBudget(source.body))return "";
 const target=document.implementation.createHTMLDocument("Wave Notes clipboard");
 const clean=(node:Node,inherited:"ltr"|"rtl"|null=null,inheritedAlign=""):Node=>{
  if(node.nodeType===Node.TEXT_NODE)return target.createTextNode(node.textContent||"");
  if(node.nodeType!==Node.ELEMENT_NODE)return target.createDocumentFragment();
  const element=node as HTMLElement,tag=element.tagName;
  if(forbidden.has(tag))return target.createDocumentFragment();
  const dirAttribute=element.getAttribute("dir");
  const direction=clipboardDirection(dirAttribute,element.style.direction,inherited,dirAttribute?.trim().toLowerCase()==="auto"?clipboardVisibleText(element):"");
  const logicalAlign=inheritedClipboardAlignment(element.style.textAlign,inheritedAlign);
  if(tag==="IMG" || tag==="PICTURE" || tag==="SOURCE"){
   return target.createTextNode(tag==="IMG"?"[Внешнее изображение не вставлено]":"");
  }
  if(!allowed.has(tag)){
   const group=target.createDocumentFragment();
   Array.from(element.childNodes).forEach(child=>group.appendChild(clean(child,direction,logicalAlign)));
   return group;
  }
  const out=target.createElement(tag==="FONT"?"span":tag.toLowerCase());
  // Preserve only the built-in Wave Notes structures. An arbitrary browser
  // clipboard never gets to carry event handlers, URLs, styles or IDs through.
  if(tag==="DIV"&&element.hasAttribute("data-wave-page-break")){
   const page=target.createElement("div");
   page.setAttribute("data-wave-page-break","true");
   page.setAttribute("data-page-label",(element.getAttribute("data-page-label")||"").slice(0,80));
   return page; // Page breaks are atomic: no imported children.
  }
  if(tag==="DIV"&&element.getAttribute("data-type")==="wave-check-item"){
   out.setAttribute("data-type","wave-check-item");
   out.setAttribute("data-done",element.getAttribute("data-done")==="true"?"true":"false");
   const shape=element.getAttribute("data-shape")||"";
   out.setAttribute("data-shape",["square","circle","diamond","check"].includes(shape)?shape:"square");
   if(direction)out.setAttribute("dir",direction);
  }
  if(tag==="SECTION"&&element.hasAttribute("data-wave-fold")){
   out.setAttribute("data-wave-fold","true");
   out.setAttribute("data-title",(element.getAttribute("data-title")||"Раздел").slice(0,100));
   out.setAttribute("data-collapsed",element.getAttribute("data-collapsed")==="true"?"true":"false");
  }
  if(tag==="ASIDE"&&element.hasAttribute("data-wave-callout")){
   out.setAttribute("data-wave-callout","true");
   const kind=element.getAttribute("data-kind")||"";
   out.setAttribute("data-kind",["important","tip","warning","info"].includes(kind)?kind:"important");
  }
  if(tag==="SPAN"&&element.hasAttribute("data-wave-tape")){
   // Never make a concealed answer visible when copying within the app.
   out.setAttribute("data-wave-tape","true");
  }
  if(tag==="A"){
   // Pasted mailto/tel and browser links share the editor's strict allowlist.
   const href=normalizedSafeNoteLink(element.getAttribute("href")||"");
   if(href)out.setAttribute("href",href);
  }
  if(textBlock.has(tag)){
   const align=safeClipboardAlignment(logicalAlign,direction);
   if(align)out.style.textAlign=align;
   if(direction)out.setAttribute("dir",direction);
  }
  // A browser often puts bare inline text directly in li/td/th. Tiptap
  // creates a paragraph there; retain dir on the allowed ancestor so the
  // generated paragraph can inherit it rather than defaulting to LTR.
  if(direction&&["UL","OL","LI","TABLE","THEAD","TBODY","TFOOT","TR","TD","TH","SECTION","ASIDE"].includes(tag))
   out.setAttribute("dir",direction);
  if(tag==="OL"&&/^\d{1,5}$/.test(element.getAttribute("start")||""))out.setAttribute("start",element.getAttribute("start")!);
 if(tag==="TH"||tag==="TD"){
  for(const attr of ["rowspan","colspan"]){const raw=element.getAttribute(attr)||"";if(/^\d{1,2}$/.test(raw)&&Number(raw)>=1&&Number(raw)<=20)out.setAttribute(attr,raw);}
 }
 if(tag==="SPAN"||textBlock.has(tag)||tag==="LI"||tag==="TH"||tag==="TD"||tag==="A"||tag==="STRONG"||tag==="EM"||tag==="B"||tag==="I"||tag==="U"||tag==="S"||tag==="DEL"||tag==="FONT"){
   // Preserve the same allowlisted inline formatting when browsers put
   // it directly on a paragraph, list item, heading or semantic mark.
   const ink=safeClipboardColor(element.style.color)||(tag==="FONT"?safeClipboardColor(element.getAttribute("color")||""):"");
   if(ink)out.style.color=ink;
   const highlight=safeClipboardColor(element.style.backgroundColor);
   if(highlight)out.style.backgroundColor=highlight;
   const family=safeClipboardFont(element.style.fontFamily)||(tag==="FONT"?safeClipboardFont(element.getAttribute("face")||""):"");
   if(family)out.style.fontFamily=family;
   const size=safeClipboardFontSize(element.style.fontSize)||(tag==="FONT"?safeClipboardLegacyFontSize(element.getAttribute("size")):"");
   if(size)out.style.fontSize=size;
   const weight=element.style.fontWeight;
   if(safeClipboardBold(weight))out.style.fontWeight="bold";
   if(element.style.fontStyle==="italic")out.style.fontStyle="italic";
   const line=element.style.textDecorationLine;
   if(line==="underline"||line==="line-through"||line==="underline line-through")
     out.style.textDecorationLine=line;
  }
  Array.from(element.childNodes).forEach(child=>out.appendChild(clean(child,direction,logicalAlign)));
  return out;
 };
 const root=target.createElement("div");
 const htmlRoot=source.documentElement;
 const htmlDir=htmlRoot.getAttribute("dir");
 const htmlDirection=clipboardDirection(htmlDir,htmlRoot.style.direction,null,htmlDir?.trim().toLowerCase()==="auto"?clipboardVisibleText(source.body):"");
 const bodyDir=source.body.getAttribute("dir");
 const bodyDirection=clipboardDirection(bodyDir,source.body.style.direction,htmlDirection,bodyDir?.trim().toLowerCase()==="auto"?clipboardVisibleText(source.body):"");
 const bodyAlign=inheritedClipboardAlignment(source.body.style.textAlign,inheritedClipboardAlignment(htmlRoot.style.textAlign,""));
 Array.from(source.body.childNodes).forEach(child=>root.appendChild(clean(child,bodyDirection,bodyAlign)));
 return root.innerHTML;
}



/** Structured clipboard indentation is meaningful: never flatten nested list
 * items into separate top-level items or renumber explicitly numbered rows.
 * Only explicit two-space steps are accepted; ambiguous indentation falls back
 * to the user's original plain text without silently changing its meaning. */
function nestedPlainClipboardHtml(lines:readonly string[],renderInline?:(text:string)=>string,allowFlat=false):string {
 type Item={depth:number;kind:"ul"|"ol";number:number;text:string};
 const items:Item[]=[];
 const marker=/^( *)([-+*•–]|\d{1,5}[.)]) +(.+)$/;
 for(const line of lines){
  const match=marker.exec(line);
  if(!match||match[1].length%2!==0||match[1].length>8||
     /^[-+*•–] +\[[ xX]\] +/.test(line.trimStart()))return "";
  const depth=match[1].length/2;
  const kind=/^\d/.test(match[2])?"ol":"ul";
  const number=kind==="ol"?Number(match[2].slice(0,-1)):0;
  if(kind==="ol"&&(number<1||number>99999||
    /^0\d/.test(match[2])))return ""; // Leading zeros are significant text.
  const text=match[3].trim();
  if(!text)return "";
  items.push({depth,kind,number,text});
 }
 if(items[0]?.depth!==0||(!allowFlat&&!items.some(item=>item.depth>0)))return "";
 const escape=(s:string)=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;")
  .replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
 const stack:{kind:"ul"|"ol";next:number}[]=[];
 let html="";
 for(const item of items){
  if(item.depth>stack.length||item.depth>4)return "";
  while(stack.length>item.depth+1){
   const frame=stack.pop()!;
   html+="</li></"+frame.kind+">";
  }
  if(stack.length===item.depth+1&&stack[stack.length-1].kind!==item.kind){
   const frame=stack.pop()!;
   html+="</li></"+frame.kind+">";
  }else if(stack.length===item.depth+1){
   html+="</li>";
  }
  if(stack.length===item.depth){
   // A nested list belongs inside the immediately preceding list item.
   if(item.depth>0&&items.indexOf(item)===0)return "";
   html+="<"+item.kind+(item.kind==="ol"&&item.number!==1?' start="'+item.number+'"':"")+">";
   stack.push({kind:item.kind,next:item.number});
  }
  const frame=stack[stack.length-1];
  if(frame.kind==="ol"){
   if(item.number!==frame.next)return "";
   frame.next++;
  }
  html+="<li><p"+clipboardRtlAttribute(item.text)+">"+(renderInline?renderInline(item.text):escape(item.text))+"</p>";
 }
 while(stack.length){
  const frame=stack.pop()!;
  html+="</li></"+frame.kind+">";
 }
 return html;
}

/** Convert a clearly formatted multi-line clipboard list into editable
 * TipTap list blocks. Ordinary text (including a single dash or numbered
 * paragraph) remains untouched. No HTML from the clipboard is interpreted. */
export function structuredPlainClipboardHtml(input:string):string{
 if(typeof input!=="string"||input.length>20_000)return "";
 const lines=input.replace(/\r\n?/g,"\n").split("\n");
 // Ignore surrounding empty lines without trimming the indentation of the
 // first real list item. trim() silently promoted a nested first row to root.
 while(lines.length&&!lines[0].trim())lines.shift();
 while(lines.length&&!lines[lines.length-1].trim())lines.pop();
 if(lines.length<2||lines.length>100||lines.some(line=>!line.trim()))return "";
 // Tabs before a marker have ambiguous visual widths, even after spaces.
 if(lines.some(line=>/^[ \t]*\t/.test(line)))return "";
 // A two-space indentation step represents an actual nested list. Do not
 // quietly turn it into a flat list or strip the indentation on failure.
 if(lines.some(line=>/^ {2,}\S/.test(line)))return nestedPlainClipboardHtml(lines);
 const checkbox=/^\s{0,3}[-+*•–]\s+\[([ xX])\]\s+(.+)$/;
 const checkboxItems=lines.map(line=>checkbox.exec(line));
 const bullet=/^\s{0,3}[-+*•–]\s+(.+)$/;
 const numbered=/^\s{0,3}(\d{1,5})[.)]\s+(.+)$/;
 const bulletItems=lines.map(line=>bullet.exec(line));
 const numberedItems=lines.map(line=>numbered.exec(line));
 const isCheckbox=checkboxItems.every(Boolean);
 const isBulleted=bulletItems.every(Boolean)&&!checkboxItems.some(Boolean);
 const isNumbered=numberedItems.every(Boolean);
 if(!isCheckbox&&!isBulleted&&!isNumbered)return "";
 // Whitespace-only labels are not intentional empty tasks. Do not silently
 // convert them to saved blank checklist rows or renumbered list elements.
 if(isCheckbox&&checkboxItems.some(m=>!m?.[2].trim()))return "";
 if(isBulleted&&bulletItems.some(m=>!m?.[1].trim()))return "";
 if(isNumbered&&numberedItems.some(m=>!m?.[2].trim()))return "";
 const escape=(text:string)=>text.replace(/&/g,"&amp;").replace(/</g,"&lt;")
  .replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
 if(isCheckbox)return checkboxItems.map(m=>
  '<div data-type="wave-check-item" data-done="'+(m![1].toLowerCase()==="x"?"true":"false")+
  '" data-shape="square"'+clipboardRtlAttribute(m![2])+'>'+escape(m![2].trim())+'</div>').join("");
 if(isNumbered){
  // HTML <ol> does not retain "01.", "02." marker formatting.
  // Do not silently rewrite padded numbers as 1., 2.
  if(numberedItems.some(m=>/^0\d/.test(m![1])||Number(m![1])<1))return "";
  const sequence=numberedItems.map(m=>Number(m![1]));
  // Never silently replace intentional numbering (e.g. 1, 3, 8).
  if(sequence.some((number,i)=>i>0&&number!==sequence[i-1]+1))return "";
 }
 const values=(isBulleted?bulletItems:numberedItems).map(m=>escape((m?.[isBulleted?1:2]||"").trim()));
 const list=values.map((v,i)=>{
  const match=(isBulleted?bulletItems:numberedItems)[i];
  return "<li><p"+clipboardRtlAttribute(match?.[isBulleted?1:2]||"")+">"+v+"</p></li>";
 }).join("");
 if(isBulleted)return "<ul>"+list+"</ul>";
 const start=Number(numberedItems[0]?.[1]||1);
 return "<ol"+(start!==1?' start="'+start+'"':"")+">"+list+"</ol>";
}


/** Convert a constrained subset of Markdown inline style into safe editable
 * HTML. This runs only after Markdown block structure has been recognized.
 * No arbitrary HTML, images, inline HTML or active URL schemes are allowed. */
export function safeMarkdownInline(text:string):string{
 if(typeof text!=="string"||text.length>20_000)return "";
 const escape=(value:string)=>value.replace(/&/g,"&amp;").replace(/</g,"&lt;")
  .replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
 const tokens=/\\[\\\x60*_~\[\]()!#>+.\-]|!\[[^\]\n]*\]\([^\n)]*\)|\*\*\*([^*\n]+)\*\*\*|___([^_\n]+)___|\*\*([^*\n]+)\*\*|__([^_\n]+)__|~~([^~\n]+)~~|\x60([^\x60\n]+)\x60|\*([^*\n]+)\*|_([^_\n]+)_|\[([^\]\n]+)\]\(((?:https?:\/\/|mailto:|tel:)(?:[^\s()\n]|\([^()\s\n]*\))+)\)/gi;
 let output="",last=0,match:RegExpExecArray|null;
 while((match=tokens.exec(text))!==null){
  output+=escape(text.slice(last,match.index));
  if(match[0].startsWith("\\"))output+=escape(match[0].slice(1));
  else if(match[0].startsWith("!["))output+=escape(match[0]);
  else if(match[1]!==undefined||match[2]!==undefined)output+="<strong><em>"+escape(match[1]??match[2])+"</em></strong>";
  else if(match[3]!==undefined||match[4]!==undefined)output+="<strong>"+escape(match[3]??match[4])+"</strong>";
  else if(match[5]!==undefined)output+="<s>"+escape(match[5])+"</s>";
  else if(match[6]!==undefined)output+="<code>"+escape(match[6])+"</code>";
  else if(match[7]!==undefined||match[8]!==undefined)output+="<em>"+escape(match[7]??match[8])+"</em>";
  else{
   try{
    // Plain Markdown links use the same strict allowlist as pasted HTML
    // and taps: external browser, mail composer or dialler. Credentials,
    // unsafe schemes and malformed addresses stay as literal text.
    const safeLink=normalizedSafeNoteLink(match[10]);
    if(safeLink)output+='<a href="'+escape(safeLink)+'">'+escape(match[9])+"</a>";
    else output+=escape(match[0]);
   }catch{output+=escape(match[0]);}
  }
  last=tokens.lastIndex;
 }
 return output+escape(text.slice(last));
}

/** Explicit nested quote markers retain hierarchy and quoted blank lines.
 * Bound recursion; unsupported deep input stays literal rather than flattened. */
const quoteRow=/^ {0,3}>(?=[ \t>]|$)[ \t]?(.*)$/;
function renderQuotedRows(rows:readonly string[],depth=1):string|null{
 if(!rows.length||depth>5)return null;
 const marker=/^\[!(NOTE|TIP|WARNING|IMPORTANT|CAUTION)\]$/i.exec(rows[0].trim());
 const callout=!!marker&&rows.slice(1).some(row=>row.trim());
 const kinds:Record<string,string>={NOTE:"info",TIP:"tip",WARNING:"warning",IMPORTANT:"important",CAUTION:"warning"};
 let content="";
 for(let i=callout?1:0;i<rows.length;i++){
  const row=rows[i],nested=quoteRow.exec(row);
  if(nested){
   const children=[nested[1]];
   while(i+1<rows.length){
    const next=quoteRow.exec(rows[i+1]);
    if(!next)break;
    children.push(next[1]);i++;
   }
   const inner=renderQuotedRows(children,depth+1);
   if(inner===null)return null;
   content+=inner;
  }else{
   // A copied quote/callout can contain real editable task rows, lists
   // and fenced code. Never reinterpret markers within a fenced block.
   const opening=/^ {0,3}(\x60{3,12}|~{3,12})[ \t]*[\w-]{0,20}[ \t]*$/.exec(row);
   if(opening){
    const code:string[]=[];
    let closed=false;
    for(i++;i<rows.length;i++){
     const ending=/^ {0,3}(\x60{3,}|~{3,})[ \t]*$/.exec(rows[i]);
     if(ending&&ending[1][0]===opening[1][0]&&ending[1].length>=opening[1].length){closed=true;break;}
     code.push(rows[i]);
    }
    if(!closed)return null;
    content+="<pre><code>"+code.join("\n").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;")+"</code></pre>";
    continue;
   }
   const glyph=glyphChecklistRow(row);
   const task=/^ {0,3}[-+*•–][ \t]+\[([ xX])\][ \t]+(.+)$/.exec(row);
   if(glyph){content+=renderGlyphChecklist(glyph);continue;}
   if(task&&task[2].trim()){content+=renderGlyphChecklist({done:task[1].toLowerCase()==="x",text:task[2].trim()});continue;}
   if(/^ {0,3}(?:[☐☑☒]|[-+*•–][ \t]+\[[ xX]\])[ \t]*$/.test(row))return null;
   const listRow=/^ *(?:[-+*•–]|\d{1,5}[.)]) +.+$/;
   if(listRow.test(row)){
    const items=[row];
    while(i+1<rows.length&&listRow.test(rows[i+1])&&!/^ *[-+*•–] +\[[ xX]\] +/.test(rows[i+1]))items.push(rows[++i]);
    const list=nestedPlainClipboardHtml(items,safeMarkdownInline,true);
    if(!list)return null;
    content+=list;continue;
   }
   content+="<p"+clipboardRtlAttribute(row)+">"+safeMarkdownInline(row)+"</p>";
  }
 }
 return callout?'<aside data-wave-callout="true" data-kind="'+kinds[marker![1].toUpperCase()]+'">'+content+"</aside>":
  "<blockquote>"+content+"</blockquote>";
}

/** Offline, opt-in Markdown block detection for text-only clipboard content.
 * Recognizes document structure without evaluating markdown HTML, URLs or JS.
 * If the clipboard has no unambiguous block syntax, native text paste wins. */
function glyphChecklistRow(line:string):{done:boolean;text:string}|null{
 const match=/^ {0,3}([☐☑☒])[ \t]+(.+)$/.exec(line);
 return match&&match[2].trim()?{done:match[1]!=="☐",text:match[2].trim()}:null;
}
function renderGlyphChecklist(row:{done:boolean;text:string}):string{
 return '<div data-type="wave-check-item" data-done="'+String(row.done)+
  '" data-shape="square"'+clipboardRtlAttribute(row.text)+'>'+safeMarkdownInline(row.text)+"</div>";
}
export function structuredMarkdownClipboardHtml(input:string):string{
 if(typeof input!=="string"||input.length>20_000)return "";
 const lines=input.replace(/\r\n?/g,"\n").split("\n");
 if(lines.length>120)return "";
 // An explicit single checkbox or quote is unambiguous Markdown too.
 // Ordinary one-line paragraphs and headings keep their old plain-paste path.
 if(lines.length===1){
  const line=lines[0];
  const glyph=glyphChecklistRow(line);
  if(glyph)return renderGlyphChecklist(glyph);
  const task=/^\s{0,3}[-+*•–]\s+\[([ xX])\]\s+(.+)$/.exec(line);
  if(task&&task[2].trim())
   return '<div data-type="wave-check-item" data-done="'+
    (task[1].toLowerCase()==="x"?"true":"false")+
    '" data-shape="square"'+clipboardRtlAttribute(task[2])+'>'+safeMarkdownInline(task[2])+"</div>";
  const quote=quoteRow.exec(line);
  if(quote&&quote[1].trim())return renderQuotedRows([quote[1]])??"";
  return "";
 }
 if(lines.length<2)return "";
 const safe=(s:string)=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;")
  .replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
 const heading=/^\s{0,3}(#{1,6})\s+(.+?)\s*$/;
 const quote=quoteRow;
 const checkbox=/^\s{0,3}[-+*•–]\s+\[([ xX])\]\s+(.+)$/;
 const unordered=/^\s{0,3}[-+*•–]\s+(.+)$/;
 const ordered=/^\s{0,3}(\d{1,5})[.)]\s+(.+)$/;
 const fence=/^ {0,3}(\x60{3,12}|~{3,12})[ \t]*[\w-]{0,20}[ \t]*$/;
 let meaningful=0,html="",listType:"ul"|"ol"|null=null,expected=0,standaloneCode=false,hasHeading=false,hasBody=false;
 const close=()=>{if(listType){html+="</"+listType+">";listType=null;}};
 for(let i=0;i<lines.length;i++){
  const line=lines[i],trimmed=line.trim();
  const opening=fence.exec(line);
  if(opening){
   close();const code:string[]=[],start=i;
   let closed=false;
   for(i++;i<lines.length;i++){
    const ending=/^ {0,3}(\x60{3,}|~{3,})[ \t]*$/.exec(lines[i]);
    if(ending&&ending[1][0]===opening[1][0]&&ending[1].length>=opening[1].length){closed=true;break;}
    code.push(lines[i]);
   }
   if(!closed)return "";
   standaloneCode=code.length>0&&lines.slice(0,start).every(row=>!row.trim())&&lines.slice(i+1).every(row=>!row.trim());
   html+="<pre><code>"+safe(code.join("\n"))+"</code></pre>";meaningful++;continue;
  }
  if(!trimmed){close();continue;}
  // Indented rows belong to a validated contiguous parent list. When an
  // empty line or an unsupported checklist separates them, do not silently
  // promote child rows to root-level items. Leave plain paste untouched.
  if(/^ {2,}(?:[-+*•–☐☑☒]|\d{1,5}[.)])\s+/.test(line)||
     /^[ \t]*\t(?:[-+*•–☐☑☒]|\d{1,5}[.)])\s+/.test(line))return "";
  const glyph=glyphChecklistRow(line);
  if(glyph){close();html+=renderGlyphChecklist(glyph);meaningful++;continue;}
  if(/^ {0,3}[☐☑☒][ \t]*$/.test(line))return "";
  const h=heading.exec(line),q=quote.exec(line),check=checkbox.exec(line),u=unordered.exec(line),o=ordered.exec(line);
  if(check){
   if(!check[2].trim())return "";
   close();
   html+='<div data-type="wave-check-item" data-done="'+(check[1].toLowerCase()==="x"?"true":"false")+
     '" data-shape="square"'+clipboardRtlAttribute(check[2])+'>'+safeMarkdownInline(check[2])+"</div>";
   meaningful++;continue;
  }
  if(h){if(!h[2].trim())return "";hasHeading=true;close();html+="<h"+h[1].length+clipboardRtlAttribute(h[2])+">"+safeMarkdownInline(h[2])+"</h"+h[1].length+">";meaningful++;continue;}
  if(q){
   close();const rows=[q[1]];
   while(i+1<lines.length){
    const next=quote.exec(lines[i+1]);
    if(!next)break;
    rows.push(next[1]);i++;
   }
   if(!rows.some(row=>row.trim()))return "";
   const rendered=renderQuotedRows(rows);
   if(rendered===null)return "";
   html+=rendered;
   meaningful+=rows.length;continue;
  }
  if(trimmed==="---"||trimmed==="***"){close();html+="<hr>";meaningful++;continue;}
  // A Markdown heading followed by an indented list must retain the list
  // hierarchy. The earlier line-by-line parser flattened nested children.
  // Never silently flatten malformed nesting: leave the original paste intact.
  if(u||o){
   const rows:string[]=[];
   const listRow=/^ *(?:[-+*•–]|\d{1,5}[.)]) +.+$/;
   for(let j=i;j<lines.length&&listRow.test(lines[j]);j++)rows.push(lines[j]);
   if(rows.some(row=>/^ {2,}\S/.test(row))){
    const nested=nestedPlainClipboardHtml(rows,safeMarkdownInline);
    if(!nested)return "";
    close();html+=nested;meaningful+=rows.length;i+=rows.length-1;continue;
   }
  }
  if(u){
   if(!u[1].trim())return "";
   if(listType!=="ul"){close();html+="<ul>";listType="ul";}
   html+="<li><p"+clipboardRtlAttribute(u[1])+">"+safeMarkdownInline(u[1])+"</p></li>";meaningful++;continue;
  }
  if(o){
   if(!o[2].trim())return "";
   // Do not discard zero-padded list markers copied from Markdown.
   if(/^0\d/.test(o[1]))return "";
   const num=Number(o[1]);
   if(num<1||num>99999)return "";
   if(listType!=="ol"||num!==expected){
    close();html+='<ol'+(num!==1?' start="'+num+'"':"")+">";listType="ol";
   }
   expected=num+1;
   html+="<li><p"+clipboardRtlAttribute(o[2])+">"+safeMarkdownInline(o[2])+"</p></li>";meaningful++;continue;
  }
  close();hasBody=true;html+="<p"+clipboardRtlAttribute(line)+">"+safeMarkdownInline(line)+"</p>";
 }
 close();
 return meaningful>=2||standaloneCode||(hasHeading&&hasBody)?html:"";
}

/** Keep literal text literal, including blank lines, whitespace and markup.
 * A rejected rich clipboard must not collapse every line into one paragraph.
 * No inline Markdown interpretation or external-resource loading here. */
export function literalPlainClipboardHtml(input:string):string{
 if(typeof input!=="string"||!input.length||input.length>250_000)return "";
 const rows=input.replace(/\r\n?/g,"\n").split("\n");
 if(rows.length>MAX_PASTE_NODES)return "";
 const escape=(s:string)=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
 return rows.map(line=>"<p"+clipboardRtlAttribute(line)+">"+escape(line)+"</p>").join("");
}
