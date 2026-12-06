/**
 * True offline text exports. These are independent copies: the save checkmark
 * continues to save only inside Wave Notes. For audio/PDF attachments and
 * lossless editor round-tripping use the existing .wnote exchange format.
 */
import {zip} from "fflate";
import type {Note} from "./notes-store";
import type {WaveShareControl} from "./note-transfer";
import {loadImageFile} from "./image-files";
import {paintInk} from "./wave-ink";
import {directionForText} from "./wave-text-direction";
import {exportColorHex,xmlSafeExportText,splitExportContent,exportWordAlignment} from "./wave-export-content";
import {fitExportPhoto,paginateExportRows,rasterHorizontalOffset,wrapExportText,type ExportAlign,type ExportDirection,type ExportLayoutRow} from "./wave-export-layout";
import {renderWordMedia,wordImageParagraph,wordMediaRelationships,type WordMedia} from "./wave-docx-media";

export type NoteExportFormat="txt"|"html"|"docx"|"png"|"pdf";
type Exported={blob:Blob;name:string;mime:string};

const escapeHtml=(s:string)=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const escapeXml=(s:string)=>escapeHtml(xmlSafeExportText(s)).replace(/'/g,"&apos;");
const blocks=new Set(["P","DIV","H1","H2","H3","H4","H5","H6","LI","UL","OL","PRE","SECTION","ASIDE","BLOCKQUOTE","TABLE","TR"]);
const keep=new Set(["P","BR","DIV","H1","H2","H3","H4","H5","H6","STRONG","B","EM","I","U","S","DEL","SPAN","A","OL","UL","LI","BLOCKQUOTE","PRE","CODE","HR","TABLE","THEAD","TBODY","TR","TH","TD","SECTION","ASIDE"]);
const isColor=(s:string)=>/^#[0-9a-f]{3,8}$/i.test(s.trim());
function parseBody(note:Note):HTMLElement {
  const body=new DOMParser().parseFromString(note.body||"","text/html").body;
  // Export/share is an external disclosure: hidden Tape answers must not
  // appear in TXT, HTML, Word, PNG or PDF even with nested formatting.
  body.querySelectorAll("[data-wave-tape]").forEach(node=>{
    node.replaceWith(body.ownerDocument.createTextNode("[Скрытый ответ]"));
  });
  body.querySelectorAll("script,style,iframe,object,embed,form,meta,link,svg,template").forEach(node=>node.remove());
  return body;
}
function isExportBlock(node:Node):boolean{
 if(node.nodeType!==1)return false;
 const el=node as Element;
 return blocks.has(el.tagName)||["HR","IMG","AUDIO","VIDEO","THEAD","TBODY","TD","TH"].includes(el.tagName)||
  ["data-wave-image","data-wave-drawing","data-audio-note","data-wave-page-break","data-wave-fold","data-wave-callout"].some(attr=>el.hasAttribute(attr));
}
function directExportParts(el:Element){
 return splitExportContent(Array.from(el.childNodes),isExportBlock);
}
/** Section titles and callout kinds are stored as attributes, not child text.
 * Export them as ordinary escaped text; never copy arbitrary HTML attributes. */
export function noteExportBlockLabel(fold:boolean,title:string|null,kind:string|null):string{
 if(fold)return title?.trim()||"Раздел";
 switch(kind){
  case "tip":return "Совет";
  case "warning":return "Предупреждение";
  case "info":return "Информация";
  default:return "Важно";
 }
}
function exportedBlockLabel(el:Element):string{
 if(!el.hasAttribute("data-wave-fold")&&!el.hasAttribute("data-wave-callout"))return "";
 return noteExportBlockLabel(el.hasAttribute("data-wave-fold"),el.getAttribute("data-title"),el.getAttribute("data-kind"));
}
function plainNode(node:Node):string{
  if(node.nodeType===3)return node.textContent||"";
  if(node.nodeType!==1)return "";
  const el=node as Element,tag=el.tagName;
  if(tag==="BR")return "\n";
  if(el.hasAttribute("data-wave-page-break"))return "\n\n--- Новая страница ---\n\n";
  if(el.hasAttribute("data-wave-image"))return "[Фотография — вложение доступно в .wnote]\n";
  if(el.hasAttribute("data-wave-drawing"))return "[Рисунок — вложение доступно в .wnote]\n";
  if(el.hasAttribute("data-audio-note"))return "[Аудиозапись — вложение доступно в .wnote]\n";
  if(tag==="IMG")return "[Изображение — сохраните .wnote для передачи вложения]";
  if(tag==="AUDIO")return "[Аудиозапись — сохраните .wnote для передачи вложения]";
  const label=exportedBlockLabel(el);
  const inner=(label?label+"\n":"")+Array.from(node.childNodes).map(plainNode).join("");
  const check=el.getAttribute("data-type")==="wave-check-item"?(el.getAttribute("data-done")==="true"?"[x] ":"[ ] "):"";
  let list="";
  if(tag==="LI"&&el.parentElement){
    if(el.parentElement.tagName==="UL")list="• ";
    if(el.parentElement.tagName==="OL"){
      const start=Number(el.parentElement.getAttribute("start")||1);
      const index=Array.from(el.parentElement.children).indexOf(el);
      list=Number.isSafeInteger(start)&&start>=1&&index>=0?(start+index)+". ":"• ";
    }
  }
  return blocks.has(tag)?check+list+inner+"\n":inner;
}
export function plainNoteText(note:Note):string{
  if(note.kind==="pdf")throw Error("PDF уже является отдельным документом");
  return (note.title+"\n\n"+plainNode(parseBody(note))).replace(/\n{3,}/g,"\n\n").trim()+"\n";
}
function sanitizedBody(note:Note):string{
  const doc=document.implementation.createHTMLDocument("Wave Notes");
  const input=parseBody(note);
  const clean=(node:Node):Node=>{
    if(node.nodeType===3)return doc.createTextNode(node.textContent||"");
    if(node.nodeType!==1)return doc.createTextNode("");
    const el=node as HTMLElement, tag=el.tagName;
    if(["SCRIPT","STYLE","IFRAME","OBJECT","EMBED","FORM","META","LINK","SVG"].includes(tag))return doc.createTextNode("");
    if(tag==="IMG"||tag==="AUDIO")return doc.createTextNode("[Вложение — используйте .wnote]");
    if(el.hasAttribute("data-wave-image"))return doc.createTextNode("[Фотография — используйте .wnote]");
    if(el.hasAttribute("data-wave-drawing"))return doc.createTextNode("[Рисунок — используйте .wnote]");
    if(el.hasAttribute("data-audio-note"))return doc.createTextNode("[Аудиозапись — используйте .wnote]");
    if(el.hasAttribute("data-wave-page-break")){
      const page=doc.createElement("div");page.setAttribute("style","break-after:page;page-break-after:always;border-top:1px dashed #888;margin:24px 0");return page;
    }
    const safeTag=keep.has(tag)?tag.toLowerCase():"span";
    const out=doc.createElement(safeTag);
    if(["P","H1","H2","H3","H4","H5","H6","DIV"].includes(tag)&&el.getAttribute("dir")==="rtl")out.setAttribute("dir","rtl");
    if(tag==="A"){
      const href=el.getAttribute("href")||"";
      try{const url=new URL(href);if(["https:","http:"].includes(url.protocol)){
        out.setAttribute("href",url.href);out.setAttribute("rel","noopener noreferrer");
      }}catch{/* A non-web URL is rendered as plain link text. */}
    }
    const styles:string[]=[];
    for(const property of ["color","background-color"]){
      const v=el.style.getPropertyValue(property).trim();
      const hex=exportColorHex(v);
      if(hex)styles.push(property+":#"+hex);
      else if(isColor(v))styles.push(property+":"+v);
    }
    const size=el.style.getPropertyValue("font-size").trim();
    if(/^(?:[8-9]|[1-6][0-9]|7[0-2])px$/.test(size))styles.push("font-size:"+size);
    const align=el.style.getPropertyValue("text-align").trim();
    if(["left","right","center","justify"].includes(align))styles.push("text-align:"+align);
    if(styles.length)out.setAttribute("style",styles.join(";"));
    if(el.getAttribute("data-type")==="wave-check-item"){
      out.prepend(doc.createTextNode(el.getAttribute("data-done")==="true"?"☑ ":"☐ "));
    }
    const label=exportedBlockLabel(el);
    if(label){
      const heading=doc.createElement("strong");heading.textContent=label;
      out.appendChild(heading);out.appendChild(doc.createElement("br"));
    }
    // Keep numbered list starts in standalone HTML rather than silently
    // restarting each ordered list at one.
    if(tag==="OL"){
      const start=Number(el.getAttribute("start")||1);
      if(Number.isSafeInteger(start)&&start>=1&&start<=1000000)out.setAttribute("start",String(start));
    }
    Array.from(el.childNodes).forEach(child=>out.appendChild(clean(child)));
    return out;
  };
  const container=doc.createElement("div");
  Array.from(input.childNodes).forEach(child=>container.appendChild(clean(child)));
  return container.innerHTML;
}
export function noteHtmlDocument(note:Note):string{
  if(note.kind==="pdf")throw Error("Для PDF используйте исходный PDF или .wnote");
  const bg=note.style?.background;
  const color=note.style?.color;
  const paper=isColor(bg||"")?bg:"#ffffff";
  const ink=isColor(color||"")?color:"#222222";
  return "<!doctype html><html lang=\"ru\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"+
    "<title>"+escapeHtml(note.title)+"</title><style>body{box-sizing:border-box;max-width:850px;margin:36px auto;padding:24px;"+
    "font:16px/1.55 system-ui,sans-serif;background:"+paper+";color:"+ink+";overflow-wrap:anywhere}"+
    "table{border-collapse:collapse}td,th{border:1px solid #aaa;padding:6px}blockquote{border-left:3px solid #888;padding-left:12px}"+
    "@media(max-width:650px){body{margin:0;padding:16px}}</style></head><body><h1>"+
    escapeHtml(note.title)+"</h1>"+sanitizedBody(note)+"</body></html>";
}
export type RunStyle={bold?:boolean;italic?:boolean;underline?:boolean;strike?:boolean;color?:string;fontSize?:number;highlight?:string};
export function docxRun(s:string,style:RunStyle={}):string{
  if(!s)return "";
  const color=style.color&&/^[0-9a-f]{6}$/i.test(style.color)?style.color.toUpperCase():"";
  const background=style.highlight&&/^[0-9a-f]{6}$/i.test(style.highlight)?style.highlight.toUpperCase():"";
  const size=typeof style.fontSize==="number"&&Number.isFinite(style.fontSize)&&style.fontSize>=8&&style.fontSize<=72?
    Math.round(style.fontSize*1.5):undefined;
  const pr=(style.bold?"<w:b/>":"")+(style.italic?"<w:i/>":"")+
    (style.underline?'<w:u w:val="single"/>':"")+(style.strike?"<w:strike/>":"")+
    (color?'<w:color w:val="'+color+'"/>':"")+
    (background?'<w:shd w:fill="'+background+'"/>':"")+
    (size?'<w:sz w:val="'+size+'"/>':"");
  return "<w:r>"+(pr?"<w:rPr>"+pr+"</w:rPr>":"")+
    '<w:t xml:space="preserve">'+escapeXml(s)+"</w:t></w:r>";
}
function inlineWord(node:Node,style:RunStyle={}):string {
  if(node.nodeType===3)return docxRun(node.textContent||"",style);
  if(node.nodeType!==1)return "";
  const el=node as HTMLElement,tag=el.tagName;
  if(tag==="BR")return "<w:r><w:br/></w:r>";
  if(tag==="IMG"||tag==="AUDIO")return docxRun("[Вложение доступно в .wnote]",style);
  const next={...style};
  if(tag==="STRONG"||tag==="B")next.bold=true;
  if(tag==="EM"||tag==="I")next.italic=true;
  if(tag==="U")next.underline=true;
  if(["S","DEL","STRIKE"].includes(tag))next.strike=true;
  const decoration=el.style.getPropertyValue("text-decoration-line");
  if(decoration.includes("line-through"))next.strike=true;
  // Direction is paragraph-level in Word, inherited by nested spans.
  const ink=el.style.getPropertyValue("color").trim();
  const inkHex=exportColorHex(ink);if(inkHex)next.color=inkHex;
  const paper=el.style.getPropertyValue("background-color").trim();
  const paperHex=exportColorHex(paper);if(paperHex)next.highlight=paperHex;
  const size=el.style.getPropertyValue("font-size").trim();
  if(/^(?:[8-9]|[1-6][0-9]|7[0-2])px$/.test(size))next.fontSize=Number.parseInt(size,10);
  return Array.from(node.childNodes).map(child=>inlineWord(child,next)).join("");
}
/** WordprocessingML needs explicit bidi paragraphs to preserve RTL text
 * on devices and desktop Word, not only an HTML dir attribute. */
export function wordParagraph(content:string,heading=false,rtl=false,align=""):string{
  const justification=exportWordAlignment(align,rtl);
  const properties=(heading?'<w:pStyle w:val="Heading1"/>':"")+
    (rtl?'<w:bidi w:val="1"/>':"")+(justification?'<w:jc w:val="'+justification+'"/>':"");
  return "<w:p>"+(properties?"<w:pPr>"+properties+"</w:pPr>":"")+
    (content||docxRun(" "))+"</w:p>";
}
function wordBody(note:Note,root=parseBody(note),media=new Map<Element,{relation:string;index:number;width:number;height:number}>()):string{
  const paragraphs=[wordParagraph(docxRun(note.title,{bold:true}),true)];
  const traverse=(node:Node,leading=""):void=>{
    if(node.nodeType===3){
      const t=(node.textContent||"").trim();
      if(t||leading)paragraphs.push(wordParagraph(docxRun(leading+t)));
      return;
    }
    if(node.nodeType!==1)return;
    const el=node as Element,tag=el.tagName;
    if(el.hasAttribute("data-wave-page-break")){paragraphs.push("<w:p><w:r><w:br w:type=\"page\"/></w:r></w:p>");return;}
    if(el.hasAttribute("data-wave-image")||el.hasAttribute("data-wave-drawing")){
      const item=media.get(el);
      if(!item)throw Error("Не подготовлено изображение для Word");
      if(leading)paragraphs.push(wordParagraph(docxRun(leading)));
      paragraphs.push(wordImageParagraph(item.relation,item.index,item.width,item.height,el.getAttribute("data-align")||"center"));
      return;
    }
    if(el.hasAttribute("data-audio-note")){paragraphs.push(wordParagraph(docxRun("[Аудиозапись доступна в .wnote]")));return;}
    const label=exportedBlockLabel(el);
    if(label){paragraphs.push(wordParagraph(docxRun(label,{bold:true}),true,el.closest('[dir="rtl"]')!==null));Array.from(el.childNodes).forEach(child=>traverse(child));return;}
    if(["P","H1","H2","H3","H4","H5","H6","LI","BLOCKQUOTE","PRE"].includes(tag)||el.getAttribute("data-type")==="wave-check-item"){
      const prefix=el.getAttribute("data-type")==="wave-check-item"?(el.getAttribute("data-done")==="true"?"[x] ":"[ ] "):tag==="LI"?"• ":"";
      // Preserve ordered list starts and gaps in exported Word text. The
      // native note remains the editable source for full list semantics.
      const parent=el.parentElement;
      const isOrdered=tag==="LI"&&parent?.tagName==="OL";
      const ordinal=isOrdered?Number(parent.getAttribute("start")||1)+Array.from(parent.children).indexOf(el):0;
      const listPrefix=isOrdered&&Number.isSafeInteger(ordinal)&&ordinal>0?ordinal+". ":prefix;
      const rtl=el.closest("[dir]")?.getAttribute("dir")==="rtl";
      const align=(el as HTMLElement).style.textAlign;
      const parts=directExportParts(el);
      if((tag==="LI"||tag==="BLOCKQUOTE")&&parts.some(part=>part.kind==="block")){
        let pending=leading+listPrefix;
        for(const part of parts){
          if(part.kind==="inline"){
            const content=part.nodes.map(child=>inlineWord(child)).join("");
            if(content){paragraphs.push(wordParagraph(docxRun(pending)+content,false,rtl,align));pending="";}
          }else{
            const child=part.node as Element;
            if(pending&&!["P","H1","H2","H3","H4","H5","H6","PRE"].includes(child.tagName)){
              paragraphs.push(wordParagraph(docxRun(pending),false,rtl,align));pending="";
            }
            traverse(part.node,pending);pending="";
          }
        }
        if(pending)paragraphs.push(wordParagraph(docxRun(pending),false,rtl,align));
        return;
      }
      paragraphs.push(wordParagraph(docxRun(listPrefix)+inlineWord(node),/^H[1-6]$/.test(tag),rtl,align));
      if(leading)paragraphs[paragraphs.length-1]=wordParagraph(docxRun(leading+listPrefix)+inlineWord(node),/^H[1-6]$/.test(tag),rtl,align);
      return;
    }
    const children=Array.from(node.childNodes);
    if(children.every(c=>c.nodeType===3||c.nodeType===1&&!blocks.has((c as Element).tagName))){
      const rendered=inlineWord(node);if(rendered)paragraphs.push(wordParagraph(rendered,false,el.closest('[dir="rtl"]')!==null));
    }else children.forEach(child=>traverse(child));
  };
  Array.from(root.childNodes).forEach(child=>traverse(child));
  return paragraphs.join("");
}
async function docxBlob(note:Note):Promise<Blob>{
  const root=parseBody(note);
  // parseBody masks hidden Tape answers. Never disclose their media.
  const nodes=Array.from(root.querySelectorAll("[data-wave-image],[data-wave-drawing]"));
  if(nodes.length>24)throw Error("Word поддерживает не более 24 рисунков в одной заметке");
  const media=new Map<Element,{relation:string;index:number;width:number;height:number}>();
  const files:Record<string,Uint8Array>={};
  let used=0;
  for(let i=0;i<nodes.length;i++){
    const image:WordMedia=await renderWordMedia(nodes[i]);
    used+=image.bytes.length;
    if(used>24*1024*1024)throw Error("Слишком большой документ Word. Используйте .wnote");
    files["word/media/image"+(i+1)+".png"]=image.bytes;
    media.set(nodes[i],{relation:"rId"+(i+1),index:i+1,width:image.width,height:image.height});
  }
  const xml='<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'+
    ' xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'+
    ' xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"'+
    ' xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"'+
    ' xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>'+
    wordBody(note,root,media)+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>';
  const encode=new TextEncoder();
  files["[Content_Types].xml"]=encode.encode('<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  files["_rels/.rels"]=encode.encode('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  files["word/_rels/document.xml.rels"]=encode.encode(wordMediaRelationships(nodes.length));
  files["word/document.xml"]=encode.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+xml);
  const packed=await new Promise<Uint8Array>((resolve,reject)=>zip(files,{level:6},(error,data)=>error?reject(error):resolve(data)));
  return new Blob([packed.slice().buffer],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
}
/**
 * A raster copy of the note (text, photos, standalone drawings, photo ink).
 * Native .wnote remains the lossless editable format. Keep a strict pixel
 * budget for low-memory Android WebViews rather than creating giant canvases.
 */
type ExportItem={kind:"text";text:string;heading:boolean;direction?:ExportDirection;align?:ExportAlign}|{kind:"image";id:string;ink:string;width:number;align:ExportAlign}|{kind:"drawing";ink:string}|{kind:"break"};
function rasterTextStyle(el:Element):{direction:ExportDirection;align:ExportAlign}{
 const saved=el.closest("[dir]")?.getAttribute("dir");
 const direction=saved==="rtl"||saved==="ltr"?saved:directionForText(el.textContent||"");
 const align=(el as HTMLElement).style?.textAlign;
 return {direction,align:align==="center"||align==="left"||align==="right"?align:direction==="rtl"?"right":"left"};
}
function rasterInlineText(el:Element):string{
 return Array.from(el.childNodes).map(child=>child.nodeType===3?child.textContent||"":
  child.nodeType===1?(child as Element).tagName==="BR"?"\n":rasterInlineText(child as Element):"").join("");
}
function exportItems(note:Note):ExportItem[]{
 const body=parseBody(note),items:ExportItem[]=[];
 const visit=(node:Node,leading=""):void=>{
  if(node.nodeType===3){
   const value=(node.textContent||"").trim();
   if(value||leading)items.push({kind:"text",text:leading+value,heading:false});
   return;
  }
  if(node.nodeType!==1)return;
  const el=node as Element,tag=el.tagName;
  const label=exportedBlockLabel(el);
  if(label){
   items.push({kind:"text",text:label,heading:true});
   Array.from(el.childNodes).forEach(child=>visit(child));
   return;
  }
  if(el.hasAttribute("data-wave-image")){
   const id=el.getAttribute("data-image-id")||"";
   if(!/^[\w-]{1,128}$/.test(id))throw Error("У фотографии отсутствует идентификатор");
   const width=Number(el.getAttribute("data-width"))||320;
   const align=el.getAttribute("data-align");
   items.push({kind:"image",id,ink:el.getAttribute("data-ink")||"[]",width:Math.min(720,Math.max(120,width)),align:align==="left"||align==="right"?align:"center"});
   return;
  }
  if(el.hasAttribute("data-wave-page-break")){
   items.push({kind:"break"});return;
  }
  if(el.hasAttribute("data-wave-drawing")){
   items.push({kind:"drawing",ink:el.getAttribute("data-wave-ink")||"[]"});
   return;
  }
  if(["H1","H2","H3","H4","H5","H6","P","LI","BLOCKQUOTE","PRE"].includes(tag)||
      el.getAttribute("data-type")==="wave-check-item"){
   let value=rasterInlineText(el);
   const originalValue=value;
   if(el.getAttribute("data-type")==="wave-check-item")
     value=(el.getAttribute("data-done")==="true"?"☑ ":"☐ ")+value;
   else if(tag==="LI"){
     const parent=el.parentElement;
     if(parent?.tagName==="OL"){
       const start=Number(parent.getAttribute("start")||1);
       const index=Array.from(parent.children).indexOf(el);
       value=(Number.isSafeInteger(start)&&start>=1&&index>=0?(start+index)+". ":"• ")+value;
     }else value="• "+value;
   }
   const parts=directExportParts(el);
   if((tag==="LI"||tag==="BLOCKQUOTE")&&parts.some(part=>part.kind==="block")){
    let pending=leading+value.slice(0,value.length-originalValue.length);
    for(const part of parts){
     if(part.kind==="inline"){
      const text=part.nodes.map(child=>child.nodeType===3?child.textContent||"":child.nodeType===1?(child as Element).tagName==="BR"?"\n":rasterInlineText(child as Element):"").join("");
      if(text.trim()){items.push({kind:"text",text:pending+text,heading:false,...rasterTextStyle(el)});pending="";}
     }else{
      const child=part.node as Element;
      if(pending&&!["P","H1","H2","H3","H4","H5","H6","PRE"].includes(child.tagName)){
       items.push({kind:"text",text:pending,heading:false,...rasterTextStyle(el)});pending="";
      }
      visit(part.node,pending);pending="";
     }
    }
    if(pending)items.push({kind:"text",text:pending,heading:false,...rasterTextStyle(el)});
    return;
   }
   if((leading+value).trim())items.push({kind:"text",text:(leading+value).trim(),heading:/^H[1-6]$/.test(tag),...rasterTextStyle(el)});
   return;
  }
  if(tag==="BR"){items.push({kind:"text",text:"",heading:false});return;}
  if(el.hasAttribute("data-audio-note")){
   items.push({kind:"text",text:"[Аудиозапись сохранена внутри .wnote]",heading:false});return;
  }
  Array.from(el.childNodes).forEach(child=>visit(child));
 };
 Array.from(body.childNodes).forEach(child=>visit(child));
 return items;
}
async function loadExportImage(id:string):Promise<{image:HTMLImageElement;release:()=>void}>{
 const blob=await loadImageFile(id);
 if(!blob)throw Error("Невозможно экспортировать: фотография не найдена");
 const url=URL.createObjectURL(blob);
 try{
  const image=await new Promise<HTMLImageElement>((resolve,reject)=>{
   const element=new Image();
   element.onload=()=>resolve(element);
   element.onerror=()=>reject(Error("Не удалось открыть фотографию для экспорта"));
   element.src=url;
  });
  return {image,release:()=>URL.revokeObjectURL(url)};
 }catch(error){URL.revokeObjectURL(url);throw error;}
}
/** Each PDF page is rendered separately; no text or photo is sliced at a page edge. */
async function renderRasterPages(note:Note,format:"png"|"pdf",onPage:(blob:Blob)=>Promise<void>):Promise<void>{
 const width=1080,pad=60,lineHeight=46,maxHeight=12000;
 const heightLimit=format==="pdf"?Math.round(width*841.89/595.28):maxHeight;
 const contentWidth=width-pad*2;
 const working=document.createElement("canvas"),measure=working.getContext("2d");
 if(!measure)throw Error("Графический экспорт недоступен на устройстве");
 type RasterValue={kind:"text";text:string;font:number;direction:ExportDirection;align:ExportAlign}|
  {kind:"image";id:string;ink:string;width:number;align:ExportAlign}|{kind:"drawing";ink:string};
 const rows:ExportLayoutRow<RasterValue>[]=[];
 const dimensions=new Map<string,{width:number;height:number}>();
 const items:ExportItem[]=[{kind:"text",text:note.title,heading:true},...exportItems(note)];
 let consumedHeight=pad;
 const push=(row:ExportLayoutRow<RasterValue>)=>{
  if(row.kind==="row"){
   consumedHeight+=row.height+row.gap;
   if(consumedHeight>heightLimit*(format==="pdf"?30:1))throw Error("Заметка слишком длинная для этого экспорта. Используйте Word или HTML");
  }
  rows.push(row);
  if(rows.length>20000)throw Error("Слишком много блоков для графического экспорта");
 };
 for(const item of items){
  if(item.kind==="break"&&format==="pdf"){push({kind:"break"});continue;}
  if(item.kind==="text"||item.kind==="break"){
   const text=item.kind==="text"?item.text:"— Новая страница —";
   const font=item.kind==="text"&&item.heading?38:30;
   const direction=item.kind==="text"&&item.direction?item.direction:directionForText(text);
   const align=item.kind==="text"&&item.align?item.align:direction==="rtl"?"right":"left";
   measure.font=(font===38?"bold ":"")+font+"px sans-serif";
   const lines=wrapExportText(text,contentWidth,s=>measure.measureText(s).width);
   for(let i=0;i<lines.length;i++)push({kind:"row",height:lineHeight,gap:i===lines.length-1?15:0,
    value:{kind:"text",text:lines[i],font,direction,align}});
   continue;
  }
  if(item.kind==="image"){
   let size=dimensions.get(item.id);
   if(!size){
    const loaded=await loadExportImage(item.id);
    try{size={width:loaded.image.naturalWidth,height:loaded.image.naturalHeight};dimensions.set(item.id,size);}
    finally{loaded.release();}
   }
   const fitted=fitExportPhoto(size.width,size.height,contentWidth*item.width/720,Math.min(2500,heightLimit-2*pad));
   push({kind:"row",height:fitted.height,gap:22,value:{...item,width:fitted.width}});
  }else push({kind:"row",height:600,gap:22,value:item});
 }
 const pages=paginateExportRows(rows,heightLimit,pad,format==="pdf"?30:1);
 working.width=1;working.height=1;
 for(const page of pages){
  const canvas=document.createElement("canvas");canvas.width=width;
  canvas.height=format==="pdf"?heightLimit:Math.max(320,(page.length?page[page.length-1].y+page[page.length-1].height:pad)+pad);
  const ctx=canvas.getContext("2d");if(!ctx)throw Error("Не удалось создать изображение");
  try{
   const paper=note.style?.background||"";
   ctx.fillStyle=isColor(paper)?paper:"#ffffff";ctx.fillRect(0,0,canvas.width,canvas.height);
   ctx.textBaseline="top";
   for(const row of page){
    const value=row.value;
    if(value.kind==="text"){
     ctx.fillStyle=isColor(note.style?.color||"")?note.style!.color!:"#20242b";
     ctx.font=(value.font===38?"bold ":"")+value.font+"px sans-serif";
     ctx.direction=value.direction;ctx.textAlign=value.align;
     ctx.fillText(value.text,value.align==="right"?width-pad:value.align==="center"?width/2:pad,row.y);
    }else if(value.kind==="drawing"){
     ctx.fillStyle="#ffffff";ctx.fillRect(pad,row.y,contentWidth,row.height);
     paintInk(ctx,value.ink,pad,row.y,contentWidth,row.height);
    }else{
     const loaded=await loadExportImage(value.id);
     try{
      const x=rasterHorizontalOffset(value.align,value.width,contentWidth,pad);
      ctx.drawImage(loaded.image,x,row.y,value.width,row.height);
      paintInk(ctx,value.ink,x,row.y,value.width,row.height);
     }finally{loaded.release();}
    }
   }
   const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("PNG не удалось сохранить")),"image/png"));
   await onPage(blob);
  }finally{canvas.width=1;canvas.height=1;}
 }
}
async function pngBlob(note:Note):Promise<Blob>{
 let result:Blob|undefined;
 await renderRasterPages(note,"png",async blob=>{result=blob;});
 if(!result)throw Error("PNG не удалось сохранить");
 return result;
}
async function pdfBlob(note:Note):Promise<Blob>{
 const {PDFDocument}=await import("pdf-lib");
 const pdf=await PDFDocument.create();
 const pageWidth=595.28,pageHeight=841.89;
 let total=0;
 await renderRasterPages(note,"pdf",async snapshot=>{
  total+=snapshot.size;
  if(total>80*1024*1024)throw Error("PDF превышает 80 МБ. Используйте Word или разделите заметку");
  const image=await pdf.embedPng(new Uint8Array(await snapshot.arrayBuffer()));
  const page=pdf.addPage([pageWidth,pageHeight]);
  page.drawImage(image,{x:0,y:0,width:pageWidth,height:pageHeight});
 });
 const bytes=await pdf.save({useObjectStreams:true});
 return new Blob([new Uint8Array(bytes)],{type:"application/pdf"});
}
function filename(title:string,format:NoteExportFormat):string {
  const name=title.replace(/[<>:"/\\|?*\u0000-\u001f]/g,"").replace(/\s+/g," ").trim().slice(0,70);
  return (name||"Wave Notes")+"-"+Date.now()+"."+format;
}
export async function buildNoteExport(note:Note,format:NoteExportFormat):Promise<Exported>{
  if(note.kind==="pdf")throw Error("Для PDF используйте исходный PDF либо .wnote");
  if(note.body.length>2_000_000)throw Error("Заметка слишком велика для этого экспорта");
  const mime=format==="txt"?"text/plain;charset=utf-8":format==="html"?"text/html;charset=utf-8":format==="png"?"image/png":format==="pdf"?"application/pdf":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const blob=format==="txt"?new Blob(["\uFEFF"+plainNoteText(note)],{type:mime}):
    format==="html"?new Blob([noteHtmlDocument(note)],{type:mime}):format==="png"?await pngBlob(note):format==="pdf"?await pdfBlob(note):await docxBlob(note);
  return {blob,mime,name:filename(note.title,format)};
}
const EXPORT_BUNDLE_LIMIT=80*1024*1024;
/** Prefix each safe export filename with its ordinal to preserve every file,
 * even when several notes have identical titles. No directory traversal. */
export function noteExportBundleEntryName(index:number,title:string,format:NoteExportFormat):string{
 if(!Number.isSafeInteger(index)||index<0||index>=10)throw Error("Недопустимый номер файла");
 return String(index+1).padStart(2,"0")+"-"+filename(title,format);
}
export function validateNoteExportBundle(notes:readonly Note[]):void{
 if(notes.length<2||notes.length>10)throw Error("Для экспорта выберите от 2 до 10 заметок");
 if(notes.some(note=>note.kind==="pdf"))throw Error("Для исходных PDF используйте .wnote");
 if(new Set(notes.map(note=>note.id)).size!==notes.length)throw Error("Заметки для экспорта повторяются");
}
/** Each note retains its existing format-specific export rules, including
 * concealed Tape handling. Prepare everything before opening Share. */
export async function buildNoteExportBundle(notes:readonly Note[],format:NoteExportFormat,control?:WaveShareControl):Promise<Exported>{
 control?.checkpoint();
 validateNoteExportBundle(notes);
 const files:Record<string,Uint8Array>={};
 let total=0;
 for(let i=0;i<notes.length;i++){
  control?.checkpoint();
  const item=await buildNoteExport(notes[i],format);
  control?.checkpoint();
  if(item.blob.size>EXPORT_BUNDLE_LIMIT-total)throw Error("Архив экспорта превышает 80 МБ");
  total+=item.blob.size;
  files[noteExportBundleEntryName(i,notes[i].title,format)]=new Uint8Array(await item.blob.arrayBuffer());
  control?.checkpoint();
  control?.onProgress?.(i+1,notes.length);
 }
 control?.checkpoint();
 const packed=await new Promise<Uint8Array>((resolve,reject)=>zip(files,{level:0},(error,data)=>error?reject(error):resolve(data)));
 control?.checkpoint();
 if(packed.byteLength>EXPORT_BUNDLE_LIMIT)throw Error("Архив экспорта превышает 80 МБ");
 return {blob:new Blob([packed.slice().buffer],{type:"application/zip"}),mime:"application/zip",name:"WaveNotes-"+Date.now()+".zip"};
}
export async function shareNoteExportBundle(notes:readonly Note[],format:NoteExportFormat,control?:WaveShareControl):Promise<void>{
 await shareExported(await buildNoteExportBundle(notes,format,control),"Заметки Wave Notes",control);
}
export async function shareNoteExport(note:Note,format:NoteExportFormat,control?:WaveShareControl):Promise<void>{
 control?.checkpoint();
 const file=await buildNoteExport(note,format);
 control?.checkpoint();
 control?.onProgress?.(1,1);
 await shareExported(file,note.title,control);
}
async function shareExported({blob,name,mime}:Exported,title:string,control?:WaveShareControl):Promise<void>{
  control?.checkpoint();
  const {Capacitor}=await import("@capacitor/core");
  if(Capacitor.isNativePlatform()&&Capacitor.getPlatform()==="android"){
    const [{Filesystem,Directory},{Share}]=await Promise.all([
      import("@capacitor/filesystem"),import("@capacitor/share")
    ]);
    const encoded=await new Promise<string>((resolve,reject)=>{
      const reader=new FileReader();
      reader.onerror=()=>reject(reader.error||Error("Не удалось прочитать файл"));
      reader.onload=()=>resolve(String(reader.result||"").split(",")[1]||"");
      reader.readAsDataURL(blob);
    });
    control?.checkpoint();
    const output=await Filesystem.writeFile({directory:Directory.Cache,path:name,data:encoded});
    try{
      control?.checkpoint();
      control?.onHandoff?.();
      await Share.share({title,url:output.uri,dialogTitle:"Экспорт Wave Notes"});
    }catch(error){
      await Filesystem.deleteFile({directory:Directory.Cache,path:name}).catch(()=>undefined);
      throw error;
    }
    return;
  }
  control?.checkpoint();
  control?.onHandoff?.();
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");a.href=url;a.download=name;a.type=mime;
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
