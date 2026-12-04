import type { Note } from "./notes-store";
import {readableText} from "./note-search";
import {copyTitleWithSuffix} from "./note-copy";
import {audioIdsInHtml} from "./audio-files";
import {imageIdsInHtml} from "./image-files";

/**
 * A returned .wnote has the same originId as the sender's original.
 * Exact original ID has priority over older received copies.
 * Never guess a match from titles: they are editable and non-unique.
 */
export function returnedNoteCandidates(
 notes: readonly Note[], originId: string, kind: "note" | "pdf",
): Note[] {
 if(!/^[\w-]{1,128}$/.test(originId))return [];
 return notes.filter(n=>(n.kind??"note")===kind&&(n.id===originId||n.originId===originId))
  .sort((a,b)=>Number(b.id===originId)-Number(a.id===originId)||b.updatedAt-a.updatedAt||a.id.localeCompare(b.id));
}
export function findReturnedOriginal(
 notes: readonly Note[], originId: string, kind: "note" | "pdf",
): Note | undefined {
 const candidates=returnedNoteCandidates(notes,originId,kind);
 return candidates.find(n=>n.id===originId)??(candidates.length===1?candidates[0]:undefined);
}

/**
 * A reversible, two-version copy. Leave both source notes unchanged.
 * Block structure and original HTML are retained, including audio references,
 * text styles, checklists, callouts and links.
 */
export function combineReturnedBodies(local: Note, received: Note): string {
 if(local.kind==="pdf"||received.kind==="pdf"){
  throw new Error("Объединение PDF пока не поддерживается: сохраните отдельную копию");
 }
 if(local.body===received.body)return local.body;
 return "<h2>Моя версия</h2>"+local.body+
  "<hr><h2>Полученная версия</h2>"+received.body;
}

/** User-visible safety copy before replacing an existing text note. */
export function replacementBackup(source: Note, id: string): Partial<Note> {
 if(source.kind==="pdf")throw new Error("Заменять PDF таким способом нельзя");
 const now=Date.now();
 return {
  ...source,id,title:copyTitleWithSuffix(source.title," — до замены"),
  originId:source.originId??source.id,
  pinned:false,manualOrder:undefined,createdAt:now,updatedAt:now,
 };
}

/** Compare only visible, Tape-concealed content. A matching prefix never
 * implies full equality when the incoming preview was truncated. */
export function returnedNoteComparison(local:Note,incoming:{comparisonText:string;visibleLength:number;comparisonTail?:string;comparisonFullText?:string}):string{
 const localText=readableText(local.body||"").trim();
 const received=incoming.comparisonFullText?.length===incoming.visibleLength?incoming.comparisonFullText:incoming.comparisonText;
 if(incoming.visibleLength===received.length&&localText===received)
  return "Видимый текст совпадает. Скрытые ответы и вложения могут отличаться.";
 if(localText.length!==incoming.visibleLength)
  return "Видимый текст отличается по длине: на устройстве "+localText.length+", в файле "+incoming.visibleLength+" символов.";
 if(incoming.visibleLength===received.length||!localText.startsWith(received)||
    (incoming.comparisonTail&& !localText.endsWith(incoming.comparisonTail)))
  return "Видимый текст отличается. Проверьте обе версии перед заменой.";
 return "Видимый текст может отличаться. Проверьте обе версии перед заменой.";
}

/** A brief local preview must follow the same concealed-text rules as the
 * incoming preview. Clip without splitting a Unicode surrogate pair. */
export function returnedLocalPreview(note:Note):string{
 if(note.kind==="pdf")return "";
 const text=readableText(note.body||"").trim();
 const clip=text.slice(0,180).replace(/[\uD800-\uDBFF]$/u,"");
 return clip.length<text.length?clip+"…":clip;
}

/** Metadata comparison is intentionally not content equality. Counts refer
 * to unique stored attachments; the actual image/audio bytes are not read. */
export function returnedMetadataDifferences(local:Note,incoming:{title:string;imageCount:number;audioCount:number;paperStyle?:Note["style"]}):string[]{
 const result:string[]=[];
 if(local.title!==incoming.title)result.push("Название отличается");
 const photos=imageIdsInHtml(local.body||"").length,audio=audioIdsInHtml(local.body||"").length;
 if(photos!==incoming.imageCount)result.push("Фотографии: "+photos+" → "+incoming.imageCount);
 if(audio!==incoming.audioCount)result.push("Аудиозаписи: "+audio+" → "+incoming.audioCount);
 if(incoming.paperStyle){
  const a=local.style??{},b=incoming.paperStyle;
  if((a.background??"#000000").toLowerCase()!==(b.background??"#000000").toLowerCase())result.push("Цвет листа отличается");
  if((a.paperMood??"solid")!==(b.paperMood??"solid"))result.push("Тема листа отличается");
  if((a.paperRule??"plain")!==(b.paperRule??"plain"))result.push("Разметка листа отличается");
  if((a.color??"#FFFFFF").toLowerCase()!==(b.color??"#FFFFFF").toLowerCase())result.push("Основной цвет текста отличается");
  if((a.fontFamily??"")!==(b.fontFamily??""))result.push("Основной шрифт отличается");
  if((a.fontSize??18)!==(b.fontSize??18))result.push("Основной размер текста отличается");
 }
 return result;
}

export function returnedVisibleDifference(local:Note,incoming:{comparisonText:string;visibleLength:number;comparisonFullText?:string}):{local:string;received:string}|null{
 if(local.kind==="pdf")return null;
 const localText=readableText(local.body||"").trim();
 if(incoming.comparisonFullText!==undefined&&incoming.comparisonFullText.length===incoming.visibleLength){
  const received=incoming.comparisonFullText;
  let at=0;while(at<localText.length&&at<received.length&&localText.charCodeAt(at)===received.charCodeAt(at))at++;
  if(at===localText.length&&at===received.length)return null;
  if(at>0&&(/[\uDC00-\uDFFF]/u.test(localText.charAt(at))||/[\uDC00-\uDFFF]/u.test(received.charAt(at))))at--;
  const clip=(text:string)=>{let start=Math.max(0,at-32),end=Math.min(text.length,at+64);
   if(start>0&&/[\uDC00-\uDFFF]/u.test(text.charAt(start)))start--;
   if(end<text.length&&/[\uDC00-\uDFFF]/u.test(text.charAt(end)))end++;
   return (start?"…":"")+text.slice(start,end)+(end<text.length?"…":"");};
  return {local:clip(localText),received:clip(received)};
 }
 const a=Array.from(localText.slice(0,12000).replace(/[\uD800-\uDBFF]$/u,""));
 const b=Array.from(incoming.comparisonText.replace(/[\uD800-\uDBFF]$/u,""));
 let at=0;
 while(at<a.length&&at<b.length&&a[at]===b[at])at++;
 if(at===a.length&&at===b.length)return null;
 // A truncated preview ending at the first possible difference cannot
 // prove that the rest of the source differs.
 if(at===b.length&&incoming.visibleLength>incoming.comparisonText.length)return null;
 if(at===a.length&&localText.length>12000)return null;
 const clip=(chars:string[],truncated:boolean)=>{const start=Math.max(0,at-32),end=Math.min(chars.length,at+64);return (start?"…":"")+chars.slice(start,end).join("")+(end<chars.length||truncated?"…":"");};
 return {local:clip(a,localText.length>12000),received:clip(b,incoming.visibleLength>incoming.comparisonText.length)};
}

/** Show a separate, bounded end-of-text difference if the long preview
 * includes a demonstrably different tail. Never call this the first diff. */
export function returnedTailDifference(local:Note,incoming:{comparisonTail?:string;visibleLength:number}):{local:string;received:string}|null{
 if(local.kind==="pdf"||!incoming.comparisonTail||incoming.visibleLength<=12000)return null;
 const text=readableText(local.body||"").trim();
 const tail=incoming.comparisonTail;
 if(text.length!==incoming.visibleLength||text.endsWith(tail))return null;
 const localTail=text.slice(-tail.length).replace(/^[\uDC00-\uDFFF]/u,"");
 const a=Array.from(localTail),b=Array.from(tail);
 let at=0;
 while(at<a.length&&at<b.length&&a[at]===b[at])at++;
 const clip=(chars:string[])=>{const start=Math.max(0,at-32),end=Math.min(chars.length,at+64);return "…"+chars.slice(start,end).join("")+(end<chars.length?"…":"");};
 return {local:clip(a),received:clip(b)};
}
