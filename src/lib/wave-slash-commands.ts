import {TextSelection,type Selection} from "@tiptap/pm/state";
/** Small, pure command matching for the editor's slash palette.
 * Search covers localized labels and stable command IDs. The editor
 * remains offline and no text typed into a note is sent anywhere. */
export type SlashCommand={id:string;label:string;keywords?:readonly string[]};
/** Slash commands can follow existing text. Only the slash segment itself
 * is removed, keeping earlier text and marks untouched. URLs like a/b
 * or https:// are not parsed as editor commands. */
export function slashCommandAtCaret(textBefore:string):{query:string;length:number}|null{
 const match=/(?:^|\s)(\/([\p{L}\p{M}\p{N}\p{Zs}\p{Pd}]{0,40}))$/u.exec(textBefore);
 return match&&match.index+match[0].length===textBefore.length?{query:match[2],length:match[1].length}:null;
}
/** Search-only aliases for the already supported app languages. */
const LOCAL_COMMAND_ALIASES:Readonly<Record<string,readonly string[]>>={
 checklist:["тапсырма","тізім","task","to-do list","checkbox","құсбелгі"],
 checklist3:["үш тапсырма","three tasks","3 tasks","3 тапсырма"],
 checklist5:["бес тапсырма","five tasks","5 tasks","5 тапсырма"],
 checklist10:["он тапсырма","ten tasks","10 tasks","10 тапсырма"],
 heading1:["бірінші тақырып","heading 1","заголовок 1","h1"],
 heading3:["үшінші тақырып","heading 3","заголовок 3","h3"],
 heading4:["төртінші тақырып","heading 4","заголовок 4","h4"],
 heading5:["бесінші тақырып","heading 5","заголовок 5","h5"],
 heading6:["алтыншы тақырып","heading 6","заголовок 6","h6"],
 code:["код блогы","бағдарлама","code block"],
 bullets:["маркерлі тізім","bullet list"],
 numbered:["нөмірленген тізім","numbered list"],
 heading:["тақырып","heading","heading 2","екінші тақырып","заголовок 2","h2"],
 paragraph:["мәтін","абзац","paragraph","plain text"],
 quote:["дәйексөз","quote"],
 callout:["маңызды","important"],
 tip:["кеңес","tip"],
 warning:["ескерту","warning"],
 info:["ақпарат","information"],
 fold:["бөлім","section","collapsible section","жиналмалы бөлім"],
 foldnested:["ішкі бөлім","nested section"],
 gallery:["сурет","photo","gallery","image","фотогалерея"],
 camera:["фотосурет","camera"],
 drawing:["сурет салу","drawing"],
 audio:["аудио","микрофон","диктофон","звук","запись звука","record audio","voice recording","microphone","дыбыс жазу","дауыс жазу"],
 tape:["жасырын жауап","hidden answer","hide answer","жауапты жасыру"],
 date:["күн","date"],
 separator:["бөлгіш","separator","horizontal rule"],
 page:["бет","парақ","page break","new page"],
 page3:["үш бет","үш парақ","three pages","3 pages","3 бет","3 парақ"],
 page5:["бес бет","бес парақ","five pages","5 pages","5 бет","5 парақ"],
};
const normalizeTerm=(value:string)=>value.normalize("NFKC").toLowerCase().replace(/ё/g,"е").replace(/[\s\p{Pd}]+/gu," ").trim();
export function matchingSlashCommands<T extends SlashCommand>(
 commands:readonly T[], query:string
):T[]{
 // Detection limits the original typed code points; matching also bounds
 // the normalized term because NFKC can expand compatibility characters.
 if(Array.from(query).length>40)return [];
 const phrase=normalizeTerm(query.trim()).replace(/[\u0660-\u0669\u06F0-\u06F9]/gu,digit=>String(digit.charCodeAt(0)%16));
 if(Array.from(phrase).length>40)return [];
 if(!phrase)return query.trim()?[]:[...commands];
 // A numbered heading shortcut resolves its exact existing command.
 const heading=/^(?:(?:h|headings?|заголов(?:ок|ка|ки|ков)|тақырып(?:тар)?)\s*(\d+)|(\d+)\s*(?:headings?|заголов(?:ок|ка|ки|ков)|тақырып(?:тар)?))$/u.exec(phrase);
 if(heading){
  const level=Number(heading[1]??heading[2]);
  if(!Number.isSafeInteger(level)||level<1||level>6)return [];
  const id=level===2?"heading":"heading"+level;
  return commands.filter(item=>item.id===id);
 }
 // Existing bulk insertions also accept compact numeric shortcuts in
 // the three supported languages. Do not fall back to a different count.
 const bulk=/^(?:(\d+)\s*(tasks?|check\s*lists?|check\s*box(?:es)?|to\s*do(?:\s*lists?)?|чек\s*лист(?:ы|ов|а|у)?|задач(?:а|и|у|е|ей|ам|ами|ах)?|(?:список|списка|списки|списков)\s*дел|тапсырма(?:лар)?|істер\s*тізімі|(?:new\s+)?pages?(?:\s*breaks?)?|(?:нов(?:ая|ые|ых|ую)\s+)?страниц(?:а|ы|у|е|ей|ам|ами|ах)?|бет(?:тер)?|парақ(?:тар)?)|(tasks?|check\s*lists?|check\s*box(?:es)?|to\s*do(?:\s*lists?)?|чек\s*лист(?:ы|ов|а|у)?|задач(?:а|и|у|е|ей|ам|ами|ах)?|(?:список|списка|списки|списков)\s*дел|тапсырма(?:лар)?|істер\s*тізімі|(?:new\s+)?pages?(?:\s*breaks?)?|(?:нов(?:ая|ые|ых|ую)\s+)?страниц(?:а|ы|у|е|ей|ам|ами|ах)?|бет(?:тер)?|парақ(?:тар)?)\s*(\d+))$/u.exec(phrase);
 if(bulk){
  const count=Number(bulk[1]??bulk[4]);
  const noun=bulk[2]??bulk[3];
  const task=/^(?:task|check|to|чек|задач|спис|тапсырма|істер)/u.test(noun);
  const id=task?(count===1?"checklist":[3,5,10].includes(count)?"checklist"+count:null):
   (count===1?"page":[3,5].includes(count)?"page"+count:null);
  return id?commands.filter(item=>item.id===id):[];
 }
 const words=phrase.split(/\s+/);
 return commands.map((item,index)=>{
  const fields=[item.label,item.id,...(item.keywords??[]),...(Object.prototype.hasOwnProperty.call(LOCAL_COMMAND_ALIASES,item.id)?LOCAL_COMMAND_ALIASES[item.id]:[])].map(value=>normalizeTerm(value));
  if(!words.every(word=>fields.some(field=>field.includes(word))))return null;
  const rank=fields.some(field=>field===phrase)?0:
   fields.some(field=>field.startsWith(phrase))?1:
   fields.some(field=>field.split(/\s+/).some(token=>token.startsWith(phrase)))?2:
   words.every(word=>fields.some(field=>field.split(/\s+/).some(token=>token.startsWith(word))))?3:4;
  return {item,index,rank};
 }).filter((match):match is {item:T;index:number;rank:number}=>match!==null)
  .sort((a,b)=>a.rank-b.rank||a.index-b.index)
  .map(match=>match.item);
}
/** Existing page break + empty paragraph, repeated atomically by one
 * Tiptap insertContent chain. No page is created until user confirms. */
export function slashBlankPages(count:3|5):Array<{type:string}>{
 if(count!==3&&count!==5)throw Error("Поддерживаются только 3 или 5 страниц");
 return Array.from({length:count},()=>[{type:"wavePageBreak"},{type:"paragraph"}]).flat();
}
/** An editable outer section with a genuine nested child, not indented
 * plain text. Saved as existing WaveFold nodes and remains offline. */
export function slashNestedSection(){
 return {type:"waveFold",attrs:{title:"Новый раздел",collapsed:false},content:[
  {type:"paragraph"},
  {type:"waveFold",attrs:{title:"Вложенный раздел",collapsed:false},content:[{type:"paragraph"}]}
 ]};
}
export function nextSlashIndex(length:number,current:number,direction:-1|1):number{
 if(!Number.isSafeInteger(length)||length<=0)return 0;
 const at=Number.isSafeInteger(current)?Math.max(0,Math.min(length-1,current)):0;
 if(direction!==-1&&direction!==1)return at;
 return ((at+direction)%length+length)%length;
}

/** Jump through long command lists without wrapping at the ends.
 * Arrow navigation keeps the existing wraparound behaviour. */
export function jumpSlashIndex(length:number,current:number,direction:"previous"|"next",step=5):number{
 if(!Number.isSafeInteger(length)||length<=0)return 0;
 const at=Number.isSafeInteger(current)?Math.max(0,Math.min(length-1,current)):0;
 if(direction!=="previous"&&direction!=="next")return at;
 const jump=Number.isSafeInteger(step)&&step>0?step:5;
 return Math.max(0,Math.min(length-1,at+(direction==="previous"?-jump:jump)));
}

/** Slash commands are literal inside code, links and concealed answers. */
export function slashAtSelection(selection:Selection):{query:string;length:number}|null{
 if(!(selection instanceof TextSelection)||!selection.empty)return null;
 const caret=selection.$from,parent=caret.parent;
 if(!parent.isTextblock||parent.type.spec.code)return null;
 for(let depth=1;depth<=caret.depth;depth++){
  const node=caret.node(depth);
  if(node.type.name==="waveFold"&&node.attrs.collapsed===true)return null;
 }
 // A cursor in the middle of an existing word or URL must not turn its
 // prefix into a command. Whitespace or a hard break is a safe boundary.
 if(caret.parentOffset<parent.content.size){
  const following=parent.textBetween(caret.parentOffset,caret.parentOffset+1,"\n",node=>node.type.name==="hardBreak"?"\n":"\uFFFC");
  if(!/^\s$/u.test(following))return null;
 }
 const start=Math.max(0,caret.parentOffset-170);
 const before=parent.textBetween(start,caret.parentOffset,"\n",node=>node.type.name==="hardBreak"?"\n":"\uFFFC");
 const result=slashCommandAtCaret(before);
 if(!result)return null;
 const from=caret.parentOffset-result.length;
 if(from<0)return null;
 if(from===start&&start>0&&!/\s/u.test(parent.textBetween(start-1,start,"\n",node=>node.type.name==="hardBreak"?"\n":"\uFFFC")))return null;
 let protectedText=false;
 parent.nodesBetween(from,caret.parentOffset,node=>{
  if(node.isText&&node.marks.some(mark=>mark.type.name==="waveTape"||mark.type.name==="link"||mark.type.spec.code||mark.type.name==="code"))protectedText=true;
 });
 return protectedText?null:result;
}

/** Asynchronous media permission must not consume a command from a
 * different note, caret, edited document or protected range. */
export function confirmedSlashDeletion(original:Selection,current:Selection):{from:number;to:number}|null{
 if(original.$from.doc!==current.$from.doc||!original.eq(current))return null;
 const expected=slashAtSelection(original),actual=slashAtSelection(current);
 if(!expected||!actual||expected.query!==actual.query||expected.length!==actual.length)return null;
 return {from:current.from-actual.length,to:current.from};
}
