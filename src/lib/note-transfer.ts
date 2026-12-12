/**
 * Single-note exchange (.wnote). Unlike full backups, imports always create
 * an independent copy. Import never writes to existing note IDs or folders.
 * The ZIP includes note HTML, styling and all supported PDF/audio attachments.
 */
import { zip, unzip, strToU8, strFromU8 } from "fflate";
import {audioIdsInHtml,loadAudioFile,saveNewAudioFile,deleteAudioFile} from "./audio-files";
import {loadPdfFile,saveNewPdfFile,deletePdfFile} from "./pdf-files";
import {createNote,createNotesBatch,parseStoredNotes,type Note} from "./notes-store";
import {copyTitleWithSuffix} from "./note-copy";
import {readableText} from "./note-search";
import {normalizeSearchText} from "./note-search";
import {imageIdsInHtml,loadImageFile,saveNewImageFile,deleteImageFile,imageBlobFromBytes} from "./image-files";
import {rewriteNoteAttachmentIds} from "./note-attachment-refs";

const LIMIT=80*1024*1024;
const ID=/^[a-zA-Z0-9_-]{1,128}$/;
type Envelope={format:"wave-notes-single";version:1;createdAt:number;originId:string;note:Note;audioIds:string[];audioTypes?:Record<string,string>;imageIds?:string[];hasPdf:boolean};
const AUDIO_MIME=/^audio\/(?:mp4|webm|ogg|wav|aac|3gpp)(?:;\s*codecs=[a-z0-9.,-]+)?$/i;
const safeAudioMime=(value:unknown):value is string=>typeof value==="string"&&value.length<=100&&AUDIO_MIME.test(value);
/** Restore playback type on imported recordings. Older .wnote archives have
 * no MIME metadata; recognise common audio headers instead of saving every
 * recording as an unknown application/octet-stream Blob. */
export function transferAudioMime(bytes:Uint8Array,declared?:string):string{
 if(bytes.length>=12&&String.fromCharCode(...bytes.slice(4,8))==="ftyp"){
  // 3GPP uses the same ISO media container signature as M4A, but
  // its major brand identifies the correct extension for external apps.
  const brand=String.fromCharCode(...bytes.slice(8,12));
  return /^3gp[0-9a-z]$/i.test(brand)?"audio/3gpp":"audio/mp4";
 }
 if(bytes.length>=4&&bytes[0]===0x1a&&bytes[1]===0x45&&bytes[2]===0xdf&&bytes[3]===0xa3)return "audio/webm";
 if(bytes.length>=4&&String.fromCharCode(...bytes.slice(0,4))==="OggS")return "audio/ogg";
 if(bytes.length>=12&&String.fromCharCode(...bytes.slice(0,4))==="RIFF"&&String.fromCharCode(...bytes.slice(8,12))==="WAVE")return "audio/wav";
 return safeAudioMime(declared)?declared:"";
}

async function pack(files:Record<string,Uint8Array>):Promise<Uint8Array>{
 return new Promise((resolve,reject)=>zip(files,{level:0},(err,output)=>err?reject(err):resolve(output)));
}
async function unpack(blob:Blob,expandedLimit=LIMIT,checkpoint?:()=>void):Promise<Record<string,Uint8Array>>{
 checkpoint?.();
 if(!Number.isSafeInteger(expandedLimit)||expandedLimit<0||expandedLimit>LIMIT)throw Error("Некорректный предел архива");
 if(blob.size>LIMIT)throw Error("Файл заметки больше 80 МБ");
 let sum=0;let count=0;let blocked=false;
 const seen=new Set<string>();

 const bytes=new Uint8Array(await blob.arrayBuffer());
 checkpoint?.();
 return new Promise((resolve,reject)=>{
  unzip(bytes,{filter(entry){
   count+=1;sum+=entry.originalSize;
   if(!Number.isSafeInteger(entry.originalSize)||entry.originalSize<0||seen.has(entry.name)||count>150||entry.originalSize>expandedLimit||sum>expandedLimit){blocked=true;return false;}
   seen.add(entry.name);
   return true;
  }},(err,files)=>{
   if(blocked)reject(Error("Содержимое архива превышает безопасный размер или содержит повторяющиеся файлы"));
   else if(err)reject(err);
   else {
    try{
     checkpoint?.();
     const actual=Object.values(files).reduce((total,entry)=>total+entry.byteLength,0);
     if(actual>expandedLimit||Object.keys(files).length!==seen.size)throw Error("Распакованный архив не соответствует допустимому размеру или составу");
     resolve(files);
    }catch(error){reject(error);}
   }
  });
 });
}
function parseManifest(files:Record<string,Uint8Array>):Envelope{
 const raw=files["manifest.json"];
 if(!raw||raw.length>1024*1024)throw Error("Нет корректного описания заметки");
 let obj:unknown;
 try{obj=JSON.parse(strFromU8(raw));}catch{throw Error("Повреждено описание заметки");}
 if(!obj||typeof obj!=="object")throw Error("Неправильный формат заметки");
 const p=obj as Partial<Envelope>;
 const n=p.note;
 if(p.format!=="wave-notes-single"||p.version!==1||!n||typeof p.originId!=="string"||!ID.test(p.originId)||typeof n.id!=="string"||!ID.test(n.id)||
    typeof n.title!=="string"||n.title.length>250||typeof n.body!=="string"||n.body.length>2_000_000||
    !Array.isArray(p.audioIds)||p.audioIds.length>50||typeof p.hasPdf!=="boolean"||
    (n.kind!==undefined&&n.kind!=="note"&&n.kind!=="pdf")||
    p.audioIds.some(id=>typeof id!=="string"||!ID.test(id))||
    (p.audioTypes!==undefined&&(!p.audioTypes||typeof p.audioTypes!=="object"||Array.isArray(p.audioTypes)||
      Object.entries(p.audioTypes).some(([id,mime])=>!p.audioIds!.includes(id)||!safeAudioMime(mime))))||
    (p.imageIds!==undefined&&(!Array.isArray(p.imageIds)||p.imageIds.length>50||p.imageIds.some(id=>typeof id!=="string"||!ID.test(id)))))throw Error("Недопустимые данные заметки");
 // Refuse ambiguous, duplicated and unexpected archive members before writing
 // any binary attachment to IndexedDB. A .wnote is not a general ZIP importer.
 const imageIds=p.imageIds||[];
 const declared=[...p.audioIds,...imageIds];
 if(new Set(p.audioIds).size!==p.audioIds.length||
    new Set(imageIds).size!==imageIds.length)throw Error("В архиве повторяются идентификаторы вложений");
 const expected=new Set(["manifest.json",...p.audioIds.map(id=>"audio/"+id+".blob"),
    ...imageIds.map(id=>"images/"+id+".blob"),...(p.hasPdf?["document.pdf"]:[])]);
 if(Object.keys(files).some(name=>!expected.has(name))||Object.keys(files).length!==expected.size)
   throw Error("Неожиданное или отсутствующее содержимое архива");
 const audioRefs=audioIdsInHtml(n.body);
 const imageRefs=imageIdsInHtml(n.body);
 if(audioRefs.some(id=>!p.audioIds!.includes(id))||
    p.audioIds.some(id=>!audioRefs.includes(id))||
    imageRefs.some(id=>!imageIds.includes(id))||
    imageIds.some(id=>!imageRefs.includes(id)))
   throw Error("Вложения архива не совпадают с содержимым заметки");
 const refs=audioIdsInHtml(n.body);
 if(refs.some(id=>!p.audioIds!.includes(id)))throw Error("Вложение заметки отсутствует в описании");
 for(const id of p.audioIds){
  if(!files["audio/"+id+".blob"]?.byteLength)throw Error("Отсутствует аудиозапись");
 }

 for(const id of imageIds){
  if(!files["images/"+id+".blob"]?.byteLength)throw Error("Отсутствует фотография");
  imageBlobFromBytes(files["images/"+id+".blob"]);
 }
 if(p.hasPdf){
  const pdf=files["document.pdf"];
  if(n.kind!=="pdf"||!pdf?.byteLength)throw Error("Отсутствует оригинал PDF");
  // A ZIP may claim to contain a PDF while providing arbitrary bytes.
  // Do not create a local note until its document has a genuine header.
  const limit=Math.min(pdf.length,1024);
  let valid=false;
  for(let i=0;i+4<limit;i++)if(pdf[i]===37&&pdf[i+1]===80&&pdf[i+2]===68&&pdf[i+3]===70&&pdf[i+4]===45){
    valid=true;break;
  }
  if(!valid)throw Error("Повреждённый PDF в переданной заметке");
 }
 if(n.kind==="pdf"&&!p.hasPdf)throw Error("Не указан PDF");
 // Normalize imported metadata through the same rules as a saved note.
 // In particular batch import must not bypass reminder/color/type validation.
 // Body and attachment IDs remain exactly as validated above.
 const normalized=parseStoredNotes(JSON.stringify([n]))[0];
 if(!normalized||normalized.id!==n.id)throw Error("Недопустимые данные заметки");
 return {...p,note:normalized} as Envelope;
}
/** Only dates representable by JavaScript Date may enter the preview. */
export function waveTransferDate(value:unknown):number|null{
 return typeof value==="number"&&Number.isFinite(value)&&value>0&&value<=8640000000000000?value:null;
}
/** Preview only: untrusted attachments are not stored and all concealed
 * Tape text is stripped before the user chooses a conflict resolution. */
export async function inspectWaveFile(file:File,control?:WaveImportControl):Promise<{title:string;originId:string;kind:"note"|"pdf";containsPdf:boolean;audioCount:number;imageCount:number;preview:string;comparisonText:string;comparisonTail:string;comparisonFullText?:string;visibleLength:number;modifiedAt:number|null;paperStyle:NonNullable<Note["style"]>}>{
 control?.checkpoint();
 const envelope=parseManifest(await unpack(file,LIMIT,control?.checkpoint));
 control?.checkpoint();
 control?.onProgress?.(1,1);
 control?.checkpoint();
 // Only visible text may enter the import preview or comparison; the full
 // .wnote remains unchanged and keeps its own concealed Tape data.
 const visible=envelope.note.kind==="pdf"?"":readableText(envelope.note.body||"").trim();
 const preview=visible.slice(0,180).replace(/[\uD800-\uDBFF]$/u,"");
 const modifiedAt=waveTransferDate(envelope.note.updatedAt);
 return {title:envelope.note.title,originId:envelope.originId,kind:envelope.note.kind==="pdf"?"pdf":"note",
  containsPdf:envelope.hasPdf,audioCount:envelope.audioIds.length,imageCount:envelope.imageIds?.length||0,
  preview,comparisonText:visible.slice(0,12000).replace(/[\uD800-\uDBFF]$/u,""),comparisonTail:visible.length>12000?visible.slice(-512).replace(/^[\uDC00-\uDFFF]/u,""):"",
  // Validated manifest is at most 1 MiB; transient concealed visible text only.
  comparisonFullText:visible.length>12000?visible:undefined,visibleLength:visible.length,modifiedAt,paperStyle:envelope.note.style??{}};
}
export type WaveShareControl={checkpoint:()=>void;onProgress?:(done:number,total:number)=>void;onHandoff?:()=>void};
export async function makeWaveNote(note:Note,control?:WaveShareControl):Promise<Blob>{
 return (await buildWaveNote(note,control,LIMIT)).blob;
}
/** Shared uncompressed budget mirrors the receiving ZIP guard. */
export function remainingWaveBundleBytes(remaining:number,used:number):number{
 if(!Number.isSafeInteger(remaining)||remaining<0||remaining>LIMIT||!Number.isSafeInteger(used)||used<0||used>remaining)
  throw Error("Распакованные заметки превышают общий предел 80 МБ");
 return remaining-used;
}
/** Capture metadata before any attachment read or progress callback. */
function snapshotTransferNote(note:Note):Note{
 return {...note,style:note.style?{...note.style}:undefined,pdf:note.pdf?{...note.pdf,
  overlays:note.pdf.overlays?.map(overlay=>({...overlay,runs:overlay.runs?.map(run=>({...run}))}))}:undefined};
}
async function buildWaveNote(note:Note,control:WaveShareControl|undefined,budget:number):Promise<{blob:Blob;expandedBytes:number}>{
 note=snapshotTransferNote(note);
 control?.checkpoint();
 const audioIds=audioIdsInHtml(note.body);
 const imageIds=imageIdsInHtml(note.body);
 if(!ID.test(note.id)||(note.originId!==undefined&&!ID.test(note.originId))||
    note.title.length>250||note.body.length>2_000_000||
    audioIds.length>50||imageIds.length>50)
  throw Error("Заметка или число вложений превышает предел формата .wnote");
 const files:Record<string,Uint8Array>={},audioTypes:Record<string,string>=Object.create(null);
 let totalBytes=0;
 const add=(path:string,bytes:Uint8Array)=>{
  if(bytes.byteLength>budget-totalBytes)throw Error("Вложения заметки превышают доступный предел 80 МБ");
  totalBytes+=bytes.byteLength;
  files[path]=bytes;
 };
 for(const id of audioIds){
  control?.checkpoint();
  const blob=await loadAudioFile(id);
  control?.checkpoint();
  if(!blob)throw Error("Не найдена прикреплённая аудиозапись");
  if(blob.size>budget-totalBytes)throw Error("Аудиовложения превышают доступный предел 80 МБ");
  const bytes=new Uint8Array(await blob.arrayBuffer());
  control?.checkpoint();
  add("audio/"+id+".blob",bytes);
  if(safeAudioMime(blob.type))audioTypes[id]=blob.type;
 }
 for(const id of imageIds){
  control?.checkpoint();
  const blob=await loadImageFile(id);
  control?.checkpoint();
  if(!blob)throw Error("Не найдена прикреплённая фотография");
  if(blob.size>budget-totalBytes)throw Error("Фотографии превышают доступный предел 80 МБ");
  const bytes=new Uint8Array(await blob.arrayBuffer());
  control?.checkpoint();
  add("images/"+id+".blob",bytes);
 }
 if(note.kind==="pdf"){
  control?.checkpoint();
  const data=await loadPdfFile(note.id);
  control?.checkpoint();
  if(!data)throw Error("Исходный PDF не найден");
  if(data.byteLength>budget-totalBytes)throw Error("PDF превышает доступный предел 80 МБ");
  add("document.pdf",new Uint8Array(data));
 }
 const originId=note.originId&&ID.test(note.originId)?note.originId:note.id;
 const manifest=strToU8(JSON.stringify({
  format:"wave-notes-single",version:1,createdAt:Date.now(),originId,note,audioIds,
  audioTypes,imageIds,hasPdf:note.kind==="pdf"
 } satisfies Envelope));
 if(manifest.byteLength>1024*1024)throw Error("Текст заметки превышает предел обмена .wnote");
 add("manifest.json",manifest);
 // Do not offer an archive our own importer would refuse (missing or
 // invalid attachments, malformed metadata or mismatched references).
 parseManifest(files);
 control?.checkpoint();
 const binary=await pack(files);
 control?.checkpoint();
 if(binary.byteLength>LIMIT)throw Error("Размер заметки превышает 80 МБ");
 return {blob:new Blob([binary.slice().buffer],{type:"application/octet-stream"}),expandedBytes:totalBytes};
}
/** Each .wnote in the outer ZIP is individually editable after unpacking.
 * The batch never merges note identities or creates an unsupported format. */
export async function makeWaveNotesBundle(notes:readonly Note[],control?:WaveShareControl):Promise<Blob>{
 control?.checkpoint();
 if(notes.length<2||notes.length>10)throw Error("Для передачи выберите от 2 до 10 заметок");
 if(new Set(notes.map(note=>note.id)).size!==notes.length)throw Error("Заметка выбрана повторно");
 notes=notes.map(snapshotTransferNote);
 const files:Record<string,Uint8Array>={};
 let total=0,remaining=LIMIT;
 for(let i=0;i<notes.length;i++){
  const {blob,expandedBytes}=await buildWaveNote(notes[i],control,remaining);
  remaining=remainingWaveBundleBytes(remaining,expandedBytes);
  total+=blob.size;
  if(total>LIMIT)throw Error("Выбранные заметки превышают предел 80 МБ");
  files["WaveNotes-"+String(i+1).padStart(2,"0")+".wnote"]=new Uint8Array(await blob.arrayBuffer());
  control?.checkpoint();
  control?.onProgress?.(i+1,notes.length);
 }
 control?.checkpoint();
 const bytes=await pack(files);
 control?.checkpoint();
 if(bytes.byteLength>LIMIT)throw Error("Архив заметок превышает 80 МБ");
 return new Blob([bytes.slice().buffer],{type:"application/zip"});
}
export async function shareWaveNotes(notes:readonly Note[],control?:WaveShareControl):Promise<void>{
 const blob=await makeWaveNotesBundle(notes,control);
 return shareWaveBlob(blob,"WaveNotes-"+Date.now()+"-"+crypto.randomUUID()+".zip","Заметки Wave Notes",control);
}
export async function shareWaveNote(note:Note,control?:WaveShareControl):Promise<void>{
 const blob=await makeWaveNote(note,control);
 control?.onProgress?.(1,1);
 return shareWaveBlob(blob,"WaveNotes-"+Date.now()+"-"+crypto.randomUUID()+".wnote","Заметка Wave Notes",control);
}
/** Keep the exported file available after a successful Android handoff.
 * On failure (including a partial write) remove only this temporary file,
 * and preserve the original error even if cleanup itself fails. */
export async function withWaveShareCache<T>(write:()=>Promise<T>,handoff:(value:T)=>Promise<void>,cleanup:()=>Promise<unknown>):Promise<void>{
 try{const output=await write();await handoff(output);}
 catch(error){try{await cleanup();}catch{/* original failure wins */}throw error;}
}
/** Release failed browser downloads immediately; successful downloads
 * retain the existing 60-second URL lifetime. */
export async function withWaveDownloadUrl(blob:Blob,name:string):Promise<void>{
 const url=URL.createObjectURL(blob);
 let anchor:HTMLAnchorElement|undefined;
 let handedOff=false;
 try{
  anchor=document.createElement("a");anchor.href=url;anchor.download=name;
  document.body.append(anchor);anchor.click();handedOff=true;
 }finally{
  try{anchor?.remove();}finally{
   if(handedOff)setTimeout(()=>URL.revokeObjectURL(url),60000);
   else URL.revokeObjectURL(url);
  }
 }
}
/** Share a single locally stored recording without including the note text,
 * metadata or other attachments. Never fetch a URL from imported HTML. */
export function storedWaveAudioId(src:string):string|null{
 const match=/^audiodb:([a-zA-Z0-9_-]{1,128})$/.exec(src);
 return match?.[1]??null;
}
export async function prepareWaveAudioShare(blob:Blob):Promise<{blob:Blob;extension:string}>{
 if(!blob.size||blob.size>LIMIT)throw Error("Аудиозапись пуста или превышает 80 МБ");
 const mime=transferAudioMime(new Uint8Array(await blob.slice(0,12).arrayBuffer()),blob.type).split(";")[0].toLowerCase();
 const extensions:Record<string,string>={"audio/mp4":"m4a","audio/webm":"webm","audio/ogg":"ogg","audio/wav":"wav","audio/aac":"aac","audio/3gpp":"3gp"};
 const extension=extensions[mime];
 if(!extension)throw Error("Неизвестный формат аудиозаписи");
 return {blob:blob.slice(0,blob.size,mime),extension};
}
export async function shareStoredWaveAudio(src:string,control?:WaveShareControl):Promise<void>{
 control?.checkpoint();
 const id=storedWaveAudioId(src);
 if(!id)throw Error("Эта аудиозапись не поддерживает отдельную отправку");
 const original=await loadAudioFile(id);
 control?.checkpoint();
 if(!original)throw Error("Аудиофайл не найден");
 const prepared=await prepareWaveAudioShare(original);
 control?.checkpoint();
 control?.onProgress?.(1,1);
 control?.checkpoint();
 return shareWaveBlob(prepared.blob,"WaveAudio-"+Date.now()+"-"+crypto.randomUUID()+"."+prepared.extension,"Аудиозапись Wave Notes",control);
}
async function shareWaveBlob(blob:Blob,name:string,title:string,control?:WaveShareControl):Promise<void>{
 control?.checkpoint();
 const {Capacitor}=await import("@capacitor/core");
 if(Capacitor.isNativePlatform()&&Capacitor.getPlatform()==="android"){
  const [{Filesystem,Directory},{Share}]=await Promise.all([import("@capacitor/filesystem"),import("@capacitor/share")]);
  const encoded=await new Promise<string>((resolve,reject)=>{
   const reader=new FileReader();reader.onerror=()=>reject(reader.error||Error("Ошибка чтения файла"));
   reader.onabort=()=>reject(Error("Чтение файла отменено"));
   reader.onload=()=>{
    const data=reader.result;
    if(typeof data!=="string"){reject(Error("Ошибка чтения файла"));return;}
    const separator=data.indexOf(",");
    if(separator<0||!data.slice(0,separator).endsWith(";base64")||separator===data.length-1){
     reject(Error("Ошибка чтения файла"));return;
    }
    resolve(data.slice(separator+1));
   };
   reader.readAsDataURL(blob);
  });
  control?.checkpoint();
  await withWaveShareCache(
   ()=>Filesystem.writeFile({directory:Directory.Cache,path:name,data:encoded}),
   async output=>{control?.checkpoint();control?.onHandoff?.();await Share.share({title,url:output.uri});},
   ()=>Filesystem.deleteFile({directory:Directory.Cache,path:name})
  );
  return;
 }
 control?.checkpoint();control?.onHandoff?.();
 await withWaveDownloadUrl(blob,name);
}
/** Validate the entire outer archive and every embedded .wnote BEFORE
 * creating a single media file or changing the notes database. */
async function unpackWaveNotesBundle(file:Blob,control?:WaveImportControl):Promise<Array<{files:Record<string,Uint8Array>;manifest:Envelope}>>{
 control?.checkpoint();
 const outer=await unpack(file,LIMIT,control?.checkpoint);
 control?.checkpoint();
 const names=Object.keys(outer).sort();
 if(names.length<2||names.length>10)throw Error("Архив должен содержать от 2 до 10 заметок");
 const prepared:Array<{files:Record<string,Uint8Array>;manifest:Envelope}>=[];
 let remaining=LIMIT;
 for(let i=0;i<names.length;i++){
  control?.checkpoint();
  const expected="WaveNotes-"+String(i+1).padStart(2,"0")+".wnote";
  if(names[i]!==expected)throw Error("Неожиданное имя файла в архиве заметок");
  const bytes=outer[names[i]];
  if(!bytes?.byteLength)throw Error("Пустая заметка внутри архива");
  const files=await unpack(new Blob([bytes.slice().buffer],{type:"application/octet-stream"}),remaining,control?.checkpoint);
  remaining-=Object.values(files).reduce((sum,entry)=>sum+entry.byteLength,0);
  if(remaining<0)throw Error("Распакованные заметки превышают общий предел 80 МБ");
  prepared.push({files,manifest:parseManifest(files)});
  control?.onProgress?.(i+1,names.length);
  control?.checkpoint();
 }
 return prepared;
}
/** Preview metadata only; concealed Tape bodies are not disclosed. */
export type WaveBundleEntry={title:string;originId:string;kind:"note"|"pdf";audioCount:number;imageCount:number;modifiedAt?:number|null};
export async function inspectWaveNotesBundle(file:File,control?:WaveImportControl):Promise<{titles:string[];originIds:string[];count:number;entries:WaveBundleEntry[]}>{
 const all=await unpackWaveNotesBundle(file,control);
 const entries=all.map(({manifest:p}):WaveBundleEntry=>({title:p.note.title,originId:p.originId,kind:p.hasPdf?"pdf":"note",audioCount:p.audioIds.length,imageCount:p.imageIds?.length??0,modifiedAt:waveTransferDate(p.note.updatedAt)}));
 return {titles:entries.map(entry=>entry.title),originIds:entries.map(entry=>entry.originId),count:entries.length,entries};
}
export type WaveBundleFilter="all"|"new"|"existing"|"pdf"|"note"|"media"|"plain"|"photos"|"audio"|"multiple";
/** Filters affect only the visible manifest rows; original archive indices
 * are retained for atomic import. Match lineage and kind, never titles. */
export function filterWaveBundleEntries(entries:readonly WaveBundleEntry[],notes:readonly Note[],query:string,filter:WaveBundleFilter):{index:number;entry:WaveBundleEntry;existing:boolean;localVersions:number;archiveVersions:number}[]{
 const normalized=normalizeSearchText(query);
 // Never truncate a long query into a broader visible selection. This
 // filter also controls bulk archive operations, not just search display.
 if(Array.from(normalized).length>100||(!normalized&&query.trim()))return [];
 const words=normalized.split(/\s+/).filter(Boolean);
 const lineageCounts=new Map<string,number>(),localCounts=new Map<string,number>();
 const lineageKey=(entry:WaveBundleEntry)=>entry.kind+":"+entry.originId;
 for(const entry of entries){const key=lineageKey(entry);lineageCounts.set(key,(lineageCounts.get(key)??0)+1);}
 // Count each local record once per distinct lineage key, including
 // copies. No candidate sorting or repeated scan per archive entry.
 for(const note of notes){
  const kind=note.kind??"note";
  if(kind!=="note"&&kind!=="pdf")continue;
  for(const id of new Set([note.id,note.originId])){
   if(typeof id!=="string"||!/^[\w-]{1,128}$/.test(id))continue;
   const key=kind+":"+id;
   if(lineageCounts.has(key))localCounts.set(key,(localCounts.get(key)??0)+1);
  }
 }
 return entries.flatMap((entry,index)=>{
  const localVersions=localCounts.get(lineageKey(entry))??0;
  const archiveVersions=lineageCounts.get(lineageKey(entry))??1;
  const existing=localVersions>0;
  if(filter==="new"&&existing||filter==="existing"&&!existing||
    filter==="pdf"&&entry.kind!=="pdf"||filter==="note"&&entry.kind!=="note"||
    filter==="media"&&entry.audioCount+entry.imageCount===0||
    filter==="photos"&&entry.imageCount===0||filter==="audio"&&entry.audioCount===0||
    filter==="multiple"&&localVersions<=1&&archiveVersions<=1||
    filter==="plain"&&(entry.kind!=="note"||entry.audioCount+entry.imageCount>0))return [];
  const title=normalizeSearchText(entry.title);
  return words.every(word=>title.includes(word))?[{index,entry,existing,localVersions,archiveVersions}]:[];
 });
}
/** Count selected manifest entries only. No access to actual attachment bytes. */
export function waveBundleSelectionSummary(entries:readonly WaveBundleEntry[],selected:ReadonlySet<number>):{notes:number;pdf:number;photos:number;audio:number}{
 const result={notes:0,pdf:0,photos:0,audio:0};
 entries.forEach((entry,index)=>{
  if(!selected.has(index))return;
  if(entry.kind==="pdf")result.pdf++;else result.notes++;
  result.photos+=entry.imageCount;result.audio+=entry.audioCount;
 });
 return result;
}
/** Toggle only distinct visible manifest indices, preserving hidden choices. */
export function invertWaveBundleSelection(count:number,selected:ReadonlySet<number>,visible:readonly number[]):Set<number>{
 const next=new Set(selected);
 if(!Number.isSafeInteger(count)||count<2||count>10)return next;
 for(const index of new Set(visible)){
  if(!Number.isSafeInteger(index)||index<0||index>=count)continue;
  if(next.has(index))next.delete(index);else next.add(index);
 }
 return next;
}
/** Preserve archive order and reject ambiguous/invalid selections. */
export function selectedWaveBundleIndices(count:number,indices?:readonly number[]):number[]{
 if(!Number.isSafeInteger(count)||count<2||count>10)throw Error("Некорректный архив заметок");
 if(indices===undefined)return Array.from({length:count},(_,i)=>i);
 if(!indices.length||indices.length>count)throw Error("Выберите заметки из архива");
 // Snapshot before validation: Array.prototype.some skips sparse slots.
 const selected=Array.from(indices);
 if(selected.length!==indices.length||new Set(selected).size!==selected.length||
    selected.some(i=>!Number.isSafeInteger(i)||i<0||i>=count))throw Error("Выберите заметки из архива");
 return selected.sort((a,b)=>a-b);
}
/** Import control only applies before the durable commit. Checkpoints are
 * synchronous; cancelling never modifies an existing note or published copy. */
export type WaveImportControl={checkpoint:()=>void;onProgress?:(done:number,total:number)=>void};
type StagedIds={audio:string[];images:string[];pdf:string[]};
async function cleanupStagedNotes(created:StagedIds):Promise<void>{
 await Promise.allSettled([
  ...created.audio.map(id=>deleteAudioFile(id)),
  ...created.images.map(id=>deleteImageFile(id)),
  ...created.pdf.map(id=>deletePdfFile(id))
 ]);
}
/** Only a committed create-only write establishes ownership. A failed
 * add (including a duplicate ID) must never authorize deleting old data.
 * In an ambiguous timeout, prefer a possible orphan to deleting an
 * attachment whose ownership was never established. */
export async function stageWaveAttachment(ids:string[],id:string,write:()=>Promise<void>):Promise<void>{
 if(ids.includes(id))throw Error("Повторный ID вложения");
 await write();
 ids.push(id);
}
/** Stage attachments without publishing a note. Roll back only attachments
 * that this import has successfully created. */
async function stageReceivedNote(
 files:Record<string,Uint8Array>,p:Envelope,folderId:string,created:StagedIds,control?:WaveImportControl
):Promise<Note>{
 control?.checkpoint();
 const audioMap=new Map<string,string>(),imageMap=new Map<string,string>();
 for(const old of p.audioIds){
  control?.checkpoint();
  const fresh=crypto.randomUUID(),bytes=files["audio/"+old+".blob"];
  await stageWaveAttachment(created.audio,fresh,()=>saveNewAudioFile(fresh,new Blob([bytes.slice().buffer],{type:transferAudioMime(bytes,p.audioTypes?.[old])})));
  audioMap.set(old,fresh);
 }
 for(const old of p.imageIds||[]){
  control?.checkpoint();
  const fresh=crypto.randomUUID(),bytes=files["images/"+old+".blob"];
  await stageWaveAttachment(created.images,fresh,()=>saveNewImageFile(fresh,imageBlobFromBytes(bytes)));
  imageMap.set(old,fresh);
 }
 const body=rewriteNoteAttachmentIds(p.note.body,audioMap,imageMap),id=crypto.randomUUID();
 if(p.hasPdf){
  control?.checkpoint();
  await stageWaveAttachment(created.pdf,id,()=>saveNewPdfFile(id,files["document.pdf"].slice().buffer));
 }
 control?.checkpoint();
 return {...p.note,id,originId:p.originId,body,folderId,
  title:copyTitleWithSuffix(p.note.title," — получено"),createdAt:Date.now(),updatedAt:Date.now(),
  pinned:false,manualOrder:undefined};
}
/** Import all 2–10 editable .wnote entries with ONE durable note-list write.
 * If any stage or the final write fails, originals stay untouched, and
 * staged images/audio/PDFs are reclaimed. No conflict is auto-merged. */
export async function receiveWaveNotesBundle(file:File,folderId:string,indices?:readonly number[],beforeCommit?:()=>void,control?:WaveImportControl):Promise<Note[]>{
 control?.checkpoint();
 // Freeze the requested selection before any asynchronous ZIP work.
 const requested=indices===undefined?undefined:Array.from(indices);
 const all=await unpackWaveNotesBundle(file,control?{checkpoint:control.checkpoint}:undefined);
 control?.checkpoint();
 const chosen=selectedWaveBundleIndices(all.length,requested);
 const created:StagedIds={audio:[],images:[],pdf:[]};
 try{
  const notes:Note[]=[];
  for(const index of chosen){
   control?.checkpoint();
   const item=all[index];notes.push(await stageReceivedNote(item.files,item.manifest,folderId,created,control));
   control?.onProgress?.(notes.length,chosen.length);
  }
  control?.checkpoint();
  beforeCommit?.();
  control?.checkpoint();
  return createNotesBatch(notes);
 }catch(error){
  await cleanupStagedNotes(created);
  throw error;
 }
}
export async function receiveWaveNote(file:File,folderId:string,beforeCommit?:()=>void,control?:WaveImportControl):Promise<Note>{
 control?.checkpoint();
 const files=await unpack(file,LIMIT,control?.checkpoint),p=parseManifest(files);
 control?.checkpoint();
 const created:StagedIds={audio:[],images:[],pdf:[]};
 try{
  const note=await stageReceivedNote(files,p,folderId,created,control);
  control?.onProgress?.(1,1);
  control?.checkpoint();
  beforeCommit?.();
  control?.checkpoint();
  return createNote(note);
 }
 catch(error){await cleanupStagedNotes(created);throw error;}
}
