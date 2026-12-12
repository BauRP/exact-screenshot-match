/** Appearance choices are visual-only and separate from the text colour.
 * Paper rulings may layer with pastel themes; choosing a solid palette colour
 * automatically disables the pastel theme while preserving the paper ruling.
 */
import {noteCaretColor,validNotePaperColor,layeredPaperCaretColor,layeredPaperInkContrast} from "./note-caret-color";

export type PaperMood="solid"|"mist"|"warm"|"sage"|"sky"|"lavender";
export type PaperRule="plain"|"lined"|"grid"|"dots"|"margin"|"linedWide"|"gridFine"|"gridWide"|"linedFine"|"dotsFine"|"marginRight";
export const PAPER_MOODS:{id:PaperMood;name:string;background:string;gradient:string}[]=[
 {id:"solid",name:"Обычный цвет",background:"#FDE68A",gradient:""},
 {id:"mist",name:"Мягкий туман",background:"#E8E6DD",gradient:"radial-gradient(ellipse at 45% 5%,rgba(255,255,255,.6),transparent 75%)"},
 {id:"warm",name:"Тёплая бумага",background:"#EFE8DF",gradient:"linear-gradient(140deg,rgba(255,255,255,.18),rgba(204,187,165,.15))"},
 {id:"sage",name:"Пастельный зелёный",background:"#DCE8E1",gradient:"radial-gradient(ellipse at 80% 20%,rgba(255,255,255,.45),transparent 70%)"},
 {id:"sky",name:"Спокойный голубой",background:"#DCE6F3",gradient:"linear-gradient(150deg,rgba(255,255,255,.45),rgba(186,205,231,.15))"},
 {id:"lavender",name:"Сиреневая бумага",background:"#E9E2F4",gradient:"radial-gradient(ellipse at 25% 0%,rgba(255,255,255,.48),transparent 75%)"},
];
export const PAPER_RULES:{id:PaperRule;name:string}[]=[
 {id:"plain",name:"Чистый лист"},{id:"lined",name:"В линейку"},
 {id:"grid",name:"В клетку"},{id:"dots",name:"В точку"},
 {id:"margin",name:"Линейка с полем"},
 {id:"linedWide",name:"Широкая линейка"},{id:"gridFine",name:"Мелкая клетка"},{id:"gridWide",name:"Крупная клетка"},
 {id:"linedFine",name:"Узкая линейка"},{id:"dotsFine",name:"Мелкие точки"},
 {id:"marginRight",name:"Линейка с правым полем"},
];
export const validPaperMood=(value:unknown):value is PaperMood=>PAPER_MOODS.some(m=>m.id===value);
export const validPaperRule=(value:unknown):value is PaperRule=>PAPER_RULES.some(m=>m.id===value);
/** Actual ruling period in CSS pixels, shared by paint and the menu. */
export function paperRuleSpacing(rule:PaperRule):number|null{
 switch(rule){
  case "lined":case "margin":case "marginRight":return 28;
  case "linedFine":case "dots":return 20;
  case "linedWide":case "gridWide":return 36;
  case "grid":return 24;
  case "gridFine":return 16;
  case "dotsFine":return 12;
  default:return null;
 }
}
export function paperRuleDescription(rule:PaperRule):string{
 const step=paperRuleSpacing(rule);
 if(step===null)return "Без разметки";
 return "Шаг "+step+" px"+(rule==="margin"?" · поле слева":rule==="marginRight"?" · поле справа":"");
}
/** Share the actual painted decorative layers with contrast calculation. */
function paperMoodLayers(mood:PaperMood):string[][]{
 if(mood==="mist")return [["rgba(255,255,255,.6)"]];
 if(mood==="warm")return [["rgba(255,255,255,.18)","rgba(204,187,165,.15)"]];
 if(mood==="sage")return [["rgba(255,255,255,.45)"]];
 if(mood==="sky")return [["rgba(255,255,255,.45)","rgba(186,205,231,.15)"]];
 if(mood==="lavender")return [["rgba(255,255,255,.48)"]];
 return [];
}
function paperRulePalette(mood:PaperMood,background:string,backdrop?:string){
 const groups=paperMoodLayers(mood);
 const surface=backdrop??"#FFFFFF";
 const dark=(groups.length?layeredPaperCaretColor(background,surface,groups):
  noteCaretColor(background,surface))==="#FFFFFF";
 return {
  line:dark?"rgba(226,232,240,.26)":"rgba(66,84,112,.15)",
  dot:dark?"rgba(226,232,240,.34)":"rgba(66,84,112,.22)",
  marginInk:dark?"rgba(251,113,133,.56)":"rgba(216,79,90,.3)"
 };
}
/** Dark custom paper needs brighter ruling, without modifying stored styles. */
export function paperAppearance(mood:PaperMood,rule:PaperRule,background?:string,backdrop?:string):{backgroundImage?:string;backgroundSize?:string}{
 const active=PAPER_MOODS.find(m=>m.id===mood);
 const theme=active?.gradient||"";
 const paperColor=background||active?.background||"#FDE68A";
 const {line,dot,marginInk}=paperRulePalette(mood,paperColor,backdrop);
 const margin=`linear-gradient(to ${rule==="marginRight"?"left":"right"},transparent 0,transparent 35px,${marginInk} 35px,${marginInk} 37px,transparent 37px)`;
 // One exact period per row (28/20/36 CSS px), rather than accumulating
 // an extra pixel on every line. Grid spacing and notebook margins stay unchanged.
 const ruled=(step:number)=>`repeating-linear-gradient(to bottom,transparent 0,transparent ${step-1}px,${line} ${step-1}px,${line} ${step}px)`;
 const step=paperRuleSpacing(rule)??28;
 const overlay=rule==="margin"||rule==="marginRight"
  ? margin+","+ruled(step)
  :rule==="lined"||rule==="linedFine"||rule==="linedWide"?ruled(step)
  :rule==="grid"||rule==="gridFine"||rule==="gridWide"
  ? `linear-gradient(to right,${line} 1px,transparent 1px),linear-gradient(to bottom,${line} 1px,transparent 1px)`
  :rule==="dots"||rule==="dotsFine"?`radial-gradient(${dot} 1px,transparent 1.3px)`:"";
 const layers=[overlay,theme].filter(Boolean);
 // Keep each overlay on its own size. In particular the notebook margin
 // must not repeat at the ruling interval, and the gradient is full-page.
 const gridSize=`${step}px ${step}px`;
 const sizes=rule==="grid"||rule==="gridFine"||rule==="gridWide"?[gridSize,gridSize]:rule==="dots"||rule==="dotsFine"?[`${step}px ${step}px`]:
  rule==="margin"||rule==="marginRight"?["auto","auto"]:rule==="lined"||rule==="linedWide"||rule==="linedFine"?["auto"]:[];
 if(theme)sizes.push("auto");
 return {backgroundImage:layers.length?layers.join(","):undefined,
   backgroundSize:sizes.length?sizes.join(","):undefined};
}

/** The notebook ruling belongs to the scrolling sheet, not to the
 * viewport. Keep decorative gradients on their previous viewport anchor.
 * Preview swatches use paperAppearance unchanged. */
export function paperEditorAppearance(mood:PaperMood,rule:PaperRule,background?:string,backdrop?:string){
 const appearance=paperAppearance(mood,rule,background,backdrop);
 const count=rule==="plain"?0:rule==="grid"||rule==="gridFine"||rule==="gridWide"||rule==="margin"||rule==="marginRight"?2:validPaperRule(rule)?1:0;
 const attachments=Array.from({length:count},()=>"local");
 if(PAPER_MOODS.some(item=>item.id===mood&&item.gradient))attachments.push("scroll");
 return {...appearance,backgroundAttachment:attachments.length?attachments.join(","):undefined};
}

/** Switching to a decorative mood must not forget a custom solid colour
 * chosen earlier during the same editor session. No storage-schema change. */
export function paperMoodBackground(mood:PaperMood,solidBackground:string):string{
 if(mood==="solid")return solidBackground;
 return PAPER_MOODS.find(item=>item.id===mood)?.background??solidBackground;
}

/** Old notes lack a remembered color. Keep their existing appearance and
 * use the established background as a fallback, rather than inventing it. */
export function rememberedSolidPaperColor(mood:PaperMood,background:string,saved:unknown):string{
 return mood!=="solid"&&validNotePaperColor(saved)?saved:background;
}
/** Save a separate solid color only when needed. An old themed note saved
 * unchanged acquires no new field and does not get a spurious edit timestamp. */
export function solidPaperColorForSave(mood:PaperMood,background:string,solid:string):string|undefined{
 return mood!=="solid"&&solid!==background&&validNotePaperColor(solid)?solid:undefined;
}

/** Sample the endpoints of the existing decorative gradients and ruling
 * colors, including notebook margin intersections. This improves the
 * minimum cursor contrast without modifying the saved paper or ink. */
function paperContrastLayers(mood:PaperMood,rule:PaperRule,background:string,backdrop:string):string[][]{
 const groups=paperMoodLayers(mood);
 const palette=paperRulePalette(mood,background,backdrop);
 if(rule!=="plain"){
  const line=rule==="dots"||rule==="dotsFine"?palette.dot:palette.line;
  groups.push([line]);
  if(rule==="grid"||rule==="gridFine"||rule==="gridWide")groups.push([line]);
  if(rule==="margin"||rule==="marginRight")groups.push([palette.marginInk]);
 }
 return groups;
}
export function paperCaretColor(mood:PaperMood,rule:PaperRule,background:string,backdrop:string):"#000000"|"#FFFFFF"{
 return layeredPaperCaretColor(background,backdrop,paperContrastLayers(mood,rule,background,backdrop));
}
/** Match the same paper/ruling layers used for the caret, without changing ink. */
export function paperTextContrast(ink:string,mood:PaperMood,rule:PaperRule,background:string,backdrop:string):number|null{
 return layeredPaperInkContrast(ink,background,backdrop,paperContrastLayers(mood,rule,background,backdrop));
}
