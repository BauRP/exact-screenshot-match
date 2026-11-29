import type {Note} from "./notes-store";
import {validReminderTime,reminderIsDue,reminderIsUpcoming} from "./note-reminders";
import {checklistSummary} from "./note-checklist-summary";
import {noteMarkupTokens,noteTagAttributes,openingNoteTags} from "./note-html-scan";

/**
 * Offline searches do not open the editor or alter saved notes.
 * Commands are optional shortcuts for the same filters shown in the UI.
 * @locked intentionally returns no results until protected notes exist.
 */
export type NoteSearchFilter = "all" | "todo" | "images" | "locked" | "reminders" | "overdue" | "pending" | "upcoming" | "audio" | "drawings" | "pages" | "pinned";
export type ParsedNoteQuery = {query:string;filter:NoteSearchFilter};
export function parseNoteQuery(input:string, selected:NoteSearchFilter="all"):ParsedNoteQuery {
  const trimmed=input.trim();
  const match=/^@(todo|images|locked|reminders|overdue|pending|upcoming|audio|drawings|pages|pinned)(?:\s+|$)/i.exec(trimmed);
  return {filter:match?match[1].toLowerCase() as NoteSearchFilter:selected,
    query:match?trimmed.slice(match[0].length).trim():trimmed};
}
/** Remove Tape-marked spans (and all nested markup) from previews.
 * A single regex would stop at the first inner </span> and reveal the rest.
 * This scanner is pure and also runs in the Node-based CI tests. */
export function concealTapeHtml(html:string):string{
 let out="",last=0,hiddenDepth=0;
 const spans:boolean[]=[];
 for(const match of noteMarkupTokens(html)){
  const at=match.index??0,token=match[0];
  if(hiddenDepth===0)out+=html.slice(last,at);
  if(match[1]?.toLowerCase()==="span"){
   if(token.startsWith("</")){
    const hidden=spans.pop()===true;
    if(hidden)hiddenDepth=Math.max(0,hiddenDepth-1);
    else if(hiddenDepth===0)out+=token;
   }else{
    const hidden=hiddenDepth>0||noteTagAttributes(match[2]).has("data-wave-tape");
    if(hidden&&hiddenDepth===0)out+=" [Скрытый ответ] ";
    spans.push(hidden);
    if(hidden)hiddenDepth++;
    else out+=token;
   }
  }else if(hiddenDepth===0&&match[1])out+=token;
  last=at+token.length;
 }
 if(hiddenDepth===0)out+=html.slice(last);
 return out;
}
const TEXT_BOUNDARIES=new Set(["p","div","h1","h2","h3","h4","h5","h6","br","hr","li","ul","ol","blockquote","pre","section","aside","table","tr","td","th","img","audio","video"]);
const HTML_ENTITIES:Record<string,string>={nbsp:" ",amp:"&",lt:"<",gt:">",quot:'"',apos:"'"};
export function readableText(html:string):string {
 // Inline formatting is not a word boundary. Real paragraphs and media are.
 const visible=concealTapeHtml(html);
 let out="",last=0;
 for(const match of noteMarkupTokens(visible)){
  const at=match.index??0;
  out+=visible.slice(last,at);
  if(TEXT_BOUNDARIES.has((match[1]||"").toLowerCase()))out+=" ";
  last=at+match[0].length;
 }
 out+=visible.slice(last);
 return out.replace(/&(#x[0-9a-f]+|#\d+|nbsp|amp|lt|gt|quot|apos);/gi,(entity,key:string)=>{
  const value=key.toLowerCase();
  if(value[0]!=="#")return HTML_ENTITIES[value]??entity;
  const code=value.startsWith("#x")?parseInt(value.slice(2),16):Number(value.slice(1));
  return Number.isInteger(code)&&code>0&&code<=0x10ffff&&!(code>=0xd800&&code<=0xdfff)?String.fromCodePoint(code):entity;
 }).replace(/\s+/g," ");
}
/** Script-friendly Russian/Kazakh lookup. Do not modify saved note spelling. */
export function normalizeSearchText(value:string):string {
 return value.normalize("NFKC").toLocaleLowerCase().replace(/ё/g,"е")
  .replace(/[\u0300-\u036f]/g,"").replace(/\s+/g," ").trim();
}
/** Normalizing Unicode can EXPAND a character (e.g. ﬃ -> ffi).
 * Translate a match offset back to the original note, so a preview never
 * skips the match or cuts from the wrong part of the note. */
function originalSnippetOffset(source:string,normalizedOffset:number):number{
 if(normalizedOffset<=0)return 0;
 let normalizedPos=0,sourcePos=0,previousWhitespace=false;
 for(const character of source){
  const whitespace=/\s/u.test(character);
  // normalizeSearchText collapses runs of spaces, newlines and tabs into
  // one. Counting every source whitespace shifts the preview away from hits.
  const part=whitespace?(previousWhitespace?"":" "):normalizeSearchText(character);
  if(normalizedPos+part.length>normalizedOffset)return sourcePos;
  normalizedPos+=part.length;
  sourcePos+=character.length;
  previousWhitespace=whitespace;
 }
 return source.length;
}
export function noteSearchSnippet(note:Note,query:string,maxLength=155):string {
 const source=readableText(note.body||"").trim();
 if(!source)return "";
 const normalized=normalizeSearchText(source);
 // Full search permits words in any order. Previews must show a real hit.
 const tokens=normalizeSearchText(parseNoteQuery(query).query).split(" ").filter(Boolean);
 let match=-1;
 for(const token of tokens){
  const at=normalized.indexOf(token);
  if(at>=0&&(match<0||at<match))match=at;
 }
 const start=match<0?0:originalSnippetOffset(source,Math.max(0,match-40));
 const fragment=source.slice(start,start+Math.max(30,maxLength));
 return (start?"…":"")+fragment+(start+fragment.length<source.length?"…":"");
}
export function noteMatchesSearch(note:Note,input:string,selected:NoteSearchFilter="all"):boolean {
  const {query,filter}=parseNoteQuery(input,selected);
  const body=note.body||"";
  if(filter==="locked")return false; // Lock flags do not exist yet.
  if(filter==="pinned"&&!note.pinned)return false;
  if(filter==="audio"||filter==="drawings"||filter==="pages"||filter==="images"){
   let found=false;
   for(const {name,attrs} of openingNoteTags(concealTapeHtml(body))){
    const type=(attrs.get("data-type")||"").toLowerCase();
    if(filter==="audio")found=attrs.has("data-audio-note")||[attrs.get("data-audio"),attrs.get("src"),attrs.get("data-src")].some(value=>value?.startsWith("audiodb:"));
    if(filter==="drawings")found=attrs.has("data-wave-drawing")||(attrs.get("data-ink")?.length??0)>=5;
    if(filter==="pages")found=attrs.has("data-wave-page-break");
    if(filter==="images")found=name==="img"||type==="image"||attrs.has("data-wave-image");
    if(found)break;
   }
   if(!found)return false;
  }
  if(filter==="reminders"&&validReminderTime(note.reminderAt)===undefined)return false;
  if(filter==="overdue"&&!reminderIsDue(note.reminderAt))return false;
  if(filter==="upcoming"&&!reminderIsUpcoming(note.reminderAt))return false;
  if(filter==="pending"&&checklistSummary(body).pending===0)return false;
  if(filter==="todo"&&checklistSummary(body).total===0&&
     ![...openingNoteTags(concealTapeHtml(body))].some(({name,attrs})=>name==="ul"&&attrs.get("data-type")?.toLowerCase()==="tasklist"))return false;
  if(!query)return true;
  const haystack=normalizeSearchText(note.title+" "+readableText(body));
  const tokens=normalizeSearchText(query).split(" ").filter(Boolean);
  return tokens.every(token=>haystack.includes(token));
}
