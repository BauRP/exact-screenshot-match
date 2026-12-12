/** Editor-wide display controls. Content changes remain per-note. */
export const TOOLBAR_TOOLS=[
 {id:"audio",label:"Микрофон"},
 {id:"drawing",label:"Рисование"},
 {id:"camera",label:"Камера"},
 {id:"gallery",label:"Галерея"},
 {id:"outline",label:"Оглавление"},
 {id:"search",label:"Поиск"},
 {id:"checklist",label:"Списки дел"},
 {id:"insert",label:"Вставка блоков"},
 {id:"pin",label:"Закрепить заметку"},
 {id:"paperMood",label:"Оформление листа"},
 {id:"paperRule",label:"Разметка бумаги"},
 {id:"direction",label:"Направление текста"},
 {id:"formatting",label:"Жирный, курсив, подчёркивание"},
 {id:"pageActions",label:"Страницы и блоки"},
] as const;
export type EditorTool=(typeof TOOLBAR_TOOLS)[number]["id"];
export type SpellcheckLanguage="auto"|"ru"|"kk"|"en"|"ar"|"he"|"fa"|"ur";
export const SPELLCHECK_LANGUAGES=[
 {value:"auto",label:"Как в приложении"},
 {value:"ru",label:"Русский"},
 {value:"kk",label:"Қазақша"},
 {value:"en",label:"English"},
 {value:"ar",label:"العربية"},
 {value:"he",label:"עברית"},
 {value:"fa",label:"فارسی"},
 {value:"ur",label:"اردو"},
] as const;
export function validSpellcheckLanguage(input:unknown):SpellcheckLanguage{
 return input==="ru"||input==="kk"||input==="en"||input==="ar"||input==="he"||input==="fa"||input==="ur"?input:"auto";
}
export type EditorPreferences={
 spellcheck:boolean;
 spellcheckLanguage:SpellcheckLanguage;
 caseSensitive:boolean;
 livePageSplit:boolean;
 hiddenToolbar:EditorTool[];
 toolbarOrder:EditorTool[];
};
const KEY="wave.editor.preferences.v1";
let volatilePreferences:EditorPreferences|undefined;
let pendingPreferences:Partial<EditorPreferences>={};
let preferencesReadable=false;
// Retain the last successfully read or saved layout if storage becomes
// temporarily inaccessible, even before the first failed write.
let lastReadablePreferences:EditorPreferences|undefined;
export const EDITOR_PREFS_CHANGED="wave-editor-preferences-changed";
const ALL=new Set<string>(TOOLBAR_TOOLS.map(tool=>tool.id));
const DEFAULT:EditorPreferences={spellcheck:true,spellcheckLanguage:"auto",caseSensitive:false,livePageSplit:false,hiddenToolbar:[],toolbarOrder:TOOLBAR_TOOLS.map(tool=>tool.id)};
export function validHiddenToolbar(input:unknown):EditorTool[]{
 if(!Array.isArray(input))return [];
 return [...new Set(input.filter((id):id is EditorTool=>typeof id==="string"&&ALL.has(id)))];
}
/** Persist a full permutation of known controls. Old settings can omit
 * toolbarOrder: unknown IDs are discarded and new tools added at the end. */
export function validToolbarOrder(input:unknown):EditorTool[]{
 const supplied=Array.isArray(input)?input:[];
 const unique=validHiddenToolbar(supplied);
 // The page navigation is a separate row, so it can be shown or hidden,
 // but must not pretend to move between buttons in the upper toolbar.
 return [...unique.filter(id=>id!=="pageActions"),
   ...TOOLBAR_TOOLS.map(tool=>tool.id).filter(id=>id!=="pageActions"&&!unique.includes(id)),
   "pageActions"];
}
export function moveToolbarTool(order:readonly EditorTool[],tool:EditorTool,direction:"up"|"down"|"first"|"last"):EditorTool[]{
 const next=validToolbarOrder(order),index=next.indexOf(tool);
 if(!["up","down","first","last"].includes(direction))return next;
 const target=direction==="first"?0:direction==="last"?next.length-2:index+(direction==="up"?-1:1);
 if(tool==="pageActions"||index<0||target<0||target>=next.length-1||target===index)return next;
 const [moved]=next.splice(index,1);
 next.splice(target,0,moved);
 return next;
}
/** Move directly to a numbered slot (one-based), excluding the fixed
 * page-actions row. All hidden tools retain their relative order. */
export function moveToolbarToolToPosition(order:readonly EditorTool[],tool:EditorTool,position:number):EditorTool[]{
 const next=validToolbarOrder(order),index=next.indexOf(tool),target=position-1;
 if(tool==="pageActions"||index<0||!Number.isSafeInteger(position)||target<0||target>=next.length-1||target===index)return next;
 const [moved]=next.splice(index,1);next.splice(target,0,moved);
 return next;
}
function copyEditorPreferences(value:EditorPreferences):EditorPreferences{
 return {...value,hiddenToolbar:[...value.hiddenToolbar],toolbarOrder:[...value.toolbarOrder]};
}
export function readEditorPreferences():EditorPreferences{
 if(typeof window==="undefined")return copyEditorPreferences(DEFAULT);
 // Merge pending local fields into a fresh shared snapshot when available.
 try{
  const stored=window.localStorage.getItem(KEY);
  preferencesReadable=true;
  let raw:any=null;
  try{raw=JSON.parse(stored||"null");}catch{/* A malformed preference is recoverable on the next save. */}
  const next:EditorPreferences={
   spellcheck:typeof raw?.spellcheck==="boolean"?raw.spellcheck:true,
   spellcheckLanguage:validSpellcheckLanguage(raw?.spellcheckLanguage),
   caseSensitive:typeof raw?.caseSensitive==="boolean"?raw.caseSensitive:false,
   livePageSplit:raw?.livePageSplit===true,
   hiddenToolbar:validHiddenToolbar(raw?.hiddenToolbar),
   toolbarOrder:validToolbarOrder(raw?.toolbarOrder),
  };
  const merged=copyEditorPreferences({...next,...pendingPreferences});
  lastReadablePreferences=copyEditorPreferences(merged);
  if(volatilePreferences)volatilePreferences=copyEditorPreferences(merged);
  // Recover pending local fields on the next readable snapshot, without
  // requiring another edit or overwriting unrelated remote preferences.
  if(Object.keys(pendingPreferences).length){
   try{window.localStorage.setItem(KEY,JSON.stringify(merged));volatilePreferences=undefined;pendingPreferences={};}catch{}
  }
  return merged;
 }catch{preferencesReadable=false;return copyEditorPreferences(volatilePreferences??lastReadablePreferences??DEFAULT);}
}
export function saveEditorPreferences(patch:Partial<EditorPreferences>):EditorPreferences{
 patch={...patch};
 const base=readEditorPreferences();
 const next:EditorPreferences={
  spellcheck:typeof patch.spellcheck==="boolean"?patch.spellcheck:base.spellcheck,
  spellcheckLanguage:patch.spellcheckLanguage===undefined?base.spellcheckLanguage:validSpellcheckLanguage(patch.spellcheckLanguage),
  caseSensitive:typeof patch.caseSensitive==="boolean"?patch.caseSensitive:base.caseSensitive,
  livePageSplit:typeof patch.livePageSplit==="boolean"?patch.livePageSplit:base.livePageSplit,
  hiddenToolbar:patch.hiddenToolbar===undefined?base.hiddenToolbar:validHiddenToolbar(patch.hiddenToolbar),
  toolbarOrder:patch.toolbarOrder===undefined?base.toolbarOrder:validToolbarOrder(patch.toolbarOrder),
 };
 if(typeof window!=="undefined"){
  // Private browsing or full storage must not crash a toolbar action.
  // Retain the current in-memory preferences when persistence is blocked.
  volatilePreferences=copyEditorPreferences(next);
  lastReadablePreferences=copyEditorPreferences(next);
  const owns=(key:keyof EditorPreferences)=>Object.prototype.hasOwnProperty.call(patch,key);
  if(owns("spellcheck")&&typeof patch.spellcheck==="boolean")pendingPreferences.spellcheck=next.spellcheck;
  if(owns("caseSensitive")&&typeof patch.caseSensitive==="boolean")pendingPreferences.caseSensitive=next.caseSensitive;
  if(owns("livePageSplit")&&typeof patch.livePageSplit==="boolean")pendingPreferences.livePageSplit=next.livePageSplit;
  if(owns("spellcheckLanguage")&&patch.spellcheckLanguage!==undefined)pendingPreferences.spellcheckLanguage=next.spellcheckLanguage;
  if(owns("hiddenToolbar")&&patch.hiddenToolbar!==undefined)pendingPreferences.hiddenToolbar=[...next.hiddenToolbar];
  if(owns("toolbarOrder")&&patch.toolbarOrder!==undefined)pendingPreferences.toolbarOrder=[...next.toolbarOrder];
  try{if(preferencesReadable){window.localStorage.setItem(KEY,JSON.stringify(next));volatilePreferences=undefined;pendingPreferences={};}}catch{/* Local display preference only. */}
  window.dispatchEvent(new Event(EDITOR_PREFS_CHANGED));
 }
 return next;
}

/** One-tap professional toolbar layouts, stored by the existing preferences
 * system. They change controls only, not note content or spelling settings. */
export function toolbarPreset(mode:"writing"|"media"|"tasks"|"pages"|"all"):Pick<EditorPreferences,"hiddenToolbar"|"toolbarOrder">{
 const all=TOOLBAR_TOOLS.map(tool=>tool.id);
 if(mode==="writing")return {
  hiddenToolbar:["audio","drawing","camera","gallery"],
  toolbarOrder:validToolbarOrder(["search","outline","checklist","insert","audio","drawing","camera","gallery"]),
 };
 if(mode==="tasks")return {
  hiddenToolbar:["audio","drawing","camera","gallery","paperMood","paperRule"],
  toolbarOrder:validToolbarOrder(["checklist","insert","search","outline","formatting","direction","pin"]),
 };
 if(mode==="pages")return {
  hiddenToolbar:["audio","drawing","camera","gallery","paperMood","paperRule"],
  toolbarOrder:validToolbarOrder(["outline","search","direction","insert","formatting","checklist","pageActions"]),
 };
 if(mode==="media")return {
  hiddenToolbar:[],
  toolbarOrder:validToolbarOrder(["camera","gallery","drawing","audio","insert","search","outline","checklist"]),
 };
 return {hiddenToolbar:[],toolbarOrder:all};
}

/** Update one tool without resetting layout or spelling preferences. */
export function toolbarVisibilityPatch(hidden:readonly EditorTool[],tool:EditorTool,visible:boolean):Pick<EditorPreferences,"hiddenToolbar">{
 const next=validHiddenToolbar(hidden);
 if(!ALL.has(tool))return {hiddenToolbar:next};
 return {hiddenToolbar:visible?next.filter(id=>id!==tool):validHiddenToolbar([...next,tool])};
}

/** Keep valid regional dictionary variants; explicit user selection wins. */
export function editorSpellcheckLang(preference:SpellcheckLanguage,documentLang:string):string{
 if(preference!=="auto")return validSpellcheckLanguage(preference)==="auto"?"ru":preference;
 const lang=documentLang.trim();
 if(!lang||lang.length>80)return "ru";
 // OS/app locale identifiers sometimes use underscores (kk_KZ). Only
 // normalise a complete locale-shaped token, never arbitrary text.
 const normalized=/^[A-Za-z]{2,8}(?:[-_][A-Za-z0-9]{1,8})+$/.test(lang)?lang.replace(/_/g,"-"):lang;
 try{return Intl.getCanonicalLocales(normalized)[0]??"ru";}catch{return "ru";}
}

/** Only an exact layout match is a selected preset; customised layouts
 * must not be labelled as the last preset. Hidden-tool order is irrelevant. */
export function matchesToolbarPreset(prefs:Pick<EditorPreferences,"hiddenToolbar"|"toolbarOrder">,mode:Parameters<typeof toolbarPreset>[0]):boolean{
 const preset=toolbarPreset(mode),hidden=validHiddenToolbar(prefs.hiddenToolbar),order=validToolbarOrder(prefs.toolbarOrder);
 return hidden.length===preset.hiddenToolbar.length&&preset.hiddenToolbar.every(id=>hidden.includes(id))&&
  order.every((id,index)=>id===preset.toolbarOrder[index]);
}

export function toolbarToolMatches(tool:typeof TOOLBAR_TOOLS[number],query:string):boolean{
 const norm=(value:string)=>value.normalize("NFKC").toLowerCase().replace(/ё/g,"е").replace(/[\s\p{Pd}]+/gu," ").trim();
 // Do not truncate a nonempty filter into a broader bulk visibility action.
 if(Array.from(query.trim()).length>80)return false;
 const normalized=norm(query);
 // Compatibility characters can expand after normalization. Do not allow
 // a visually short filter to become an unbounded bulk visibility query.
 if(Array.from(normalized).length>80||(!normalized&&query.trim()))return false;
 const words=normalized.split(/\s+/).filter(Boolean);
 const aliases:Record<EditorTool,string>={
  audio:"звук запись диктофон аудио voice sound recording microphone voice recorder дыбыс дыбыс жазу микрофон",
  drawing:"рисунок кисть карандаш эскиз sketch draw сурет сурет салу қалам",
  camera:"фото снимок фотография camera photograph фотосурет түсіру",
  gallery:"изображение картинка фотографии альбом image gallery суреттер галереясы",
  outline:"содержание заголовки структура outline contents мазмұны тақырыптар",
  search:"найти поиск find search іздеу",
  checklist:"задача задачи список дел списка дел чеклист чек лист галочки todo to do task tasks checklist check list checkbox тапсырма тапсырмалар істер тізімі құсбелгі",
  insert:"добавить вставка таблица цитата блок информационный блок скрыть ответ tape callout insert table quote collapsible section nested section fold кірістіру дәйексөз кесте",
  pin:"закрепление булавка pin бекіту",
  paperMood:"фон цвет тема бумага background theme paper mood page background қағаз түсі",
  paperRule:"линейка в линейку клетка в клетку точки в точку разлиновка поля тетрадь dotted graph paper notebook margins grid lines ruling ruled paper squared paper торкөз сызықтар жиек",
  direction:"rtl ltr арабский иврит персидский урду направление справа налево text direction arabic hebrew persian urdu العربية עברית فارسی اردو мәтін бағыты",
  formatting:"шрифт размер стиль формат текст полужирный наклонный зачёркивание выравнивание надстрочный подстрочный цвет текста выделение текста подсветка bold italic underline strikethrough alignment font font family font size text formatting text style text color highlight қаріп пішімдеу туралау мәтін түсі",
  pageActions:"новая страница страницы лист листы перенос разрыв разделение нумерация пагинация page break page actions new page pagination бет парақ жаңа бет",
 };
 const field=norm(tool.label+" "+tool.id+" "+aliases[tool.id]);
 return words.every(word=>field.includes(word));
}

/** Apply a visibility change to all matching tools without touching the
 * layout order or unrelated hidden buttons. Empty matches are a no-op. */
export function toolbarMatchingVisibilityPatch(hidden:readonly EditorTool[],query:string,visible:boolean):Pick<EditorPreferences,"hiddenToolbar">{
 const current=validHiddenToolbar(hidden),matches=TOOLBAR_TOOLS.filter(tool=>toolbarToolMatches(tool,query)).map(tool=>tool.id);
 return {hiddenToolbar:visible?current.filter(id=>!matches.includes(id)):validHiddenToolbar([...current,...matches])};
}

/** Filter the ordering view without renumbering slots or moving hidden tools.
 * The separate page-action row remains outside the upper-toolbar order. */
export function toolbarOrderingRows(order:readonly EditorTool[],hidden:readonly EditorTool[],query:string):{id:EditorTool;label:string;position:number;visible:boolean}[]{
 const invisible=new Set(validHiddenToolbar(hidden));
 return validToolbarOrder(order).flatMap((id,index)=>{
  if(id==="pageActions")return [];
  const tool=TOOLBAR_TOOLS.find(item=>item.id===id);
  return tool&&toolbarToolMatches(tool,query)?[{id,label:tool.label,position:index+1,visible:!invisible.has(id)}]:[];
 });
}

/** Summarize the existing filtered controls before bulk visibility actions.
 * The action buttons reflect the real mixed state, not the last click. */
export function toolbarMatchVisibility(hidden:readonly EditorTool[],query:string):{total:number;visible:number;hidden:number}{
 const invisible=new Set(validHiddenToolbar(hidden));
 const matches=TOOLBAR_TOOLS.filter(tool=>toolbarToolMatches(tool,query));
 const hiddenCount=matches.filter(tool=>invisible.has(tool.id)).length;
 return {total:matches.length,visible:matches.length-hiddenCount,hidden:hiddenCount};
}
