/** Bounded, pure layout shared by offline visual exports. */
export type ExportAlign="left"|"center"|"right";
export type ExportDirection="ltr"|"rtl";
export type ExportLayoutRow<T>={kind:"row";height:number;gap:number;value:T}|{kind:"break"};
export function fitExportPhoto(w:number,h:number,maxWidth:number,maxHeight:number):{width:number;height:number}{
 if(![w,h,maxWidth,maxHeight].every(n=>Number.isFinite(n)&&n>0))throw Error("Некорректный размер изображения");
 const scale=Math.min(maxWidth/w,maxHeight/h);
 return {width:Math.max(1,Math.floor(w*scale)),height:Math.max(1,Math.floor(h*scale))};
}
export function paginateExportRows<T>(rows:readonly ExportLayoutRow<T>[],pageHeight:number,pad:number,maxPages:number):{value:T;y:number;height:number}[][]{
 if(!Number.isFinite(pageHeight)||!Number.isFinite(pad)||pad<0||pageHeight<=2*pad||!Number.isSafeInteger(maxPages)||maxPages<1)throw Error("Некорректная разметка экспорта");
 const pages:{value:T;y:number;height:number}[][]=[[]];
 let y=pad;
 const advance=()=>{if(pages.length>=maxPages)throw Error("Превышен предел страниц. Используйте Word или HTML");pages.push([]);y=pad;};
 for(const row of rows){
  if(row.kind==="break"){advance();continue;}
  if(!Number.isFinite(row.height)||!Number.isFinite(row.gap)||row.height<=0||row.gap<0||row.height>pageHeight-2*pad)throw Error("Блок слишком велик для страницы");
  if(y+row.height>pageHeight-pad)advance();
  pages[pages.length-1].push({value:row.value,y,height:row.height});
  y+=row.height+row.gap;
 }
 return pages;
}
export function rasterHorizontalOffset(align:ExportAlign,width:number,contentWidth:number,pad:number):number{
 return align==="center"?pad+(contentWidth-width)/2:align==="right"?pad+contentWidth-width:pad;
}
export function wrapExportText(text:string,limit:number,measure:(s:string)=>number):string[]{
 if(!Number.isFinite(limit)||limit<=0)throw Error("Некорректная ширина строки");
 const lines:string[]=[];
 for(const paragraph of text.replace(/\r\n?/g,"\n").split("\n")){
  let line="";
  for(const token of paragraph.split(/(\s+)/u)){
   if(!token)continue;
   if(/^\s+$/u.test(token)){if(line)line+=" ";continue;}
   if(line&&measure(line+token)>limit){lines.push(line.trimEnd());line="";}
   for(const char of token){
    if(line&&measure(line+char)>limit){lines.push(line);line="";}
    line+=char;
   }
  }
  lines.push(line.trimEnd());
 }
 return lines;
}
