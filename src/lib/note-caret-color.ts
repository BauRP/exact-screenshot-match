/** Contrast follows paper, independently from font colour.
 * Composite translucent colors over a known opaque backdrop (white by
 * default). CSS shorthand, percentage channels and modern rgb are accepted. */
type RGBA=[number,number,number,number];
// CSS numeric tokens can include an explicit sign and exponent. Keep the
// existing bounded channel policy; never accept NaN, infinity or overflow.
const CSS_NUMBER="[+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:e[+-]?\\d+)?";
const CSS_NUMBER_TOKEN=new RegExp("^"+CSS_NUMBER+"$");
const CSS_PERCENT_TOKEN=new RegExp("^"+CSS_NUMBER+"%$");
const CSS_CHANNEL_TOKEN=new RegExp("^"+CSS_NUMBER+"%?$");
const CSS_HUE_TOKEN=new RegExp("^("+CSS_NUMBER+")(deg|turn|rad|grad)?$");
/** CSS has two distinct functional syntaxes: comma-separated legacy
 * channels, or space-separated channels with optional slash alpha.
 * Reject mixed or missing separators so saved appearance and actual CSS agree. */
function paperColorParts(value:string):string[]|undefined{
 if(value.includes(",")){
  if(value.includes("/"))return undefined;
  const parts=value.split(",").map(part=>part.trim());
  return (parts.length===3||parts.length===4)&&parts.every(part=>part&&!/\s/.test(part))?parts:undefined;
 }
 const sections=value.trim().split("/");
 if(sections.length>2)return undefined;
 const channels=sections[0].trim().split(/\s+/);
 if(channels.length!==3||channels.some(part=>!part))return undefined;
 if(sections.length===1)return channels;
 const alpha=sections[1].trim();
 return alpha&&!/\s/.test(alpha)?[...channels,alpha]:undefined;
}
// Static CSS basic named colors: no browser lookup, computed CSS or resource
// loading. Imported names and their hexadecimal forms share the same paint.
const BASIC_PAPER_COLORS:Readonly<Record<string,string>>={
 black:"#000000",silver:"#c0c0c0",gray:"#808080",grey:"#808080",white:"#ffffff",
 maroon:"#800000",red:"#ff0000",purple:"#800080",fuchsia:"#ff00ff",magenta:"#ff00ff",
 green:"#008000",lime:"#00ff00",olive:"#808000",yellow:"#ffff00",
 navy:"#000080",blue:"#0000ff",teal:"#008080",aqua:"#00ffff",cyan:"#00ffff",
 orange:"#ffa500",rebeccapurple:"#663399",
 // Common imported notebook and highlight names, all static sRGB values.
 aliceblue:"#f0f8ff",antiquewhite:"#faebd7",beige:"#f5f5dc",bisque:"#ffe4c4",
 blanchedalmond:"#ffebcd",cornsilk:"#fff8dc",floralwhite:"#fffaf0",ghostwhite:"#f8f8ff",
 honeydew:"#f0fff0",ivory:"#fffff0",lavender:"#e6e6fa",lavenderblush:"#fff0f5",
 lemonchiffon:"#fffacd",lightblue:"#add8e6",lightcyan:"#e0ffff",lightgoldenrodyellow:"#fafad2",
 lightgray:"#d3d3d3",lightgrey:"#d3d3d3",lightgreen:"#90ee90",lightpink:"#ffb6c1",
 lightsalmon:"#ffa07a",lightyellow:"#ffffe0",linen:"#faf0e6",mintcream:"#f5fffa",
 mistyrose:"#ffe4e1",moccasin:"#ffe4b5",oldlace:"#fdf5e6",papayawhip:"#ffefd5",
 peachpuff:"#ffdab9",pink:"#ffc0cb",powderblue:"#b0e0e6",seashell:"#fff5ee",
 snow:"#fffafa",thistle:"#d8bfd8",wheat:"#f5deb3",whitesmoke:"#f5f5f5"
};
function parsePaperColor(value:string):RGBA|undefined{
 // Limit direct rendering calls as well as the persistence validator.
 if(typeof value!=="string"||value.length>100)return undefined;
 // CSS whitespace is ASCII only; NBSP and other Unicode spaces are not
 // valid separators in a CSS numeric color. Keep validation and painting aligned.
 if(/[^\S\t\n\f\r ]/u.test(value))return undefined;
 const rawInput=value.trim().toLowerCase();
 if(rawInput==="transparent")return [0,0,0,0];
 const input=Object.prototype.hasOwnProperty.call(BASIC_PAPER_COLORS,rawInput)?BASIC_PAPER_COLORS[rawInput]:rawInput;
 const hex=/^#([\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.exec(input);
 if(hex){
  const h=hex[1],full=h.length<=4?h.split("").map(c=>c+c).join(""):h;
  return [parseInt(full.slice(0,2),16),parseInt(full.slice(2,4),16),parseInt(full.slice(4,6),16),full.length===8?parseInt(full.slice(6,8),16)/255:1];
 }
 const hsl=/^hsla?\(([\s\S]*)\)$/.exec(input);
 if(hsl){
  const parts=paperColorParts(hsl[1]);
  if(!parts)return undefined;
  const hue=CSS_HUE_TOKEN.exec(parts[0]);
  const percent=(s:string)=>CSS_PERCENT_TOKEN.test(s)?Number(s.slice(0,-1))/100:NaN;
  const s=percent(parts[1]),l=percent(parts[2]);
  const a=parts.length===4?(parts[3].endsWith("%")?percent(parts[3]):CSS_NUMBER_TOKEN.test(parts[3])?Number(parts[3]):NaN):1;
  if(!hue||![s,l,a].every(v=>Number.isFinite(v)&&v>=0&&v<=1))return undefined;
  const degrees=Number(hue[1])*(hue[2]==="turn"?360:hue[2]==="rad"?180/Math.PI:hue[2]==="grad" ? .9 : 1);
  if(!Number.isFinite(degrees))return undefined;
  const h=((degrees%360)+360)%360;
  const channel=(n:number)=>{const k=(n+h/30)%12;return 255*(l-s*Math.min(l,1-l)*Math.max(-1,Math.min(k-3,9-k,1)));};
  return [channel(0),channel(8),channel(4),a];
 }
 const rgb=/^rgba?\(([\s\S]*)\)$/.exec(input);
 if(!rgb)return undefined;
 const raw=paperColorParts(rgb[1]);
 if(!raw)return undefined;
 // Legacy comma RGB requires all three channels to use the same unit.
 // Modern space-separated RGB allows mixing numbers and percentages.
 if(rgb[1].includes(",")&&raw.slice(0,3).some(part=>part.endsWith("%")!==raw[0].endsWith("%")))return undefined;
 const channel=(part:string,max:number)=>{
  if(!CSS_CHANNEL_TOKEN.test(part))return NaN;
  return part.endsWith("%")?Number(part.slice(0,-1))*max/100:Number(part);
 };
 const values=raw.slice(0,3).map(v=>channel(v,255)),alpha=raw.length===4?channel(raw[3],1):1;
 if(values.some(v=>!Number.isFinite(v)||v<0||v>255)||!Number.isFinite(alpha)||alpha<0||alpha>1)return undefined;
 return [values[0],values[1],values[2],alpha];
}
/** Accept only bounded, supported CSS color values; no URLs or CSS functions
 * that can load resources. Used for the optional remembered paper color. */
export function validNotePaperColor(value:unknown):value is string{
 return typeof value==="string"&&value.length<=100&&parsePaperColor(value)!==undefined;
}
/** Exact opaque sRGB colors can be displayed in the six-digit picker
 * without rounding or overwriting a translucent saved color. */
export function opaquePaperHex(value:string):string|null{
 if(value.length>100)return null;
 const color=parsePaperColor(value);
 if(!color||color[3]!==1)return null;
 const channels=color.slice(0,3);
 if(channels.some(v=>Math.abs(v-Math.round(v))>1e-8))return null;
 return "#"+channels.map(v=>Math.round(v).toString(16).padStart(2,"0")).join("").toUpperCase();
}
export function noteCaretColor(bg:string,backdrop="#FFFFFF"):"#000000"|"#FFFFFF"{
 const under=parsePaperColor(backdrop)??[255,255,255,1];
 const color=parsePaperColor(bg);
 // A rejected CSS background is not painted by the browser. If the
 // caller supplies its actual backdrop, use that rather than assume dark.
 if(!color){
  if(arguments.length<2)return "#FFFFFF"; // Retain legacy one-argument fallback.
  const rgb=under.slice(0,3).map(v=>v*under[3]+255*(1-under[3]));
  return relativeLuminance(rgb)>Math.sqrt(.0525)-.05?"#000000":"#FFFFFF";
 }
 const rgb=color.slice(0,3).map((v,i)=>v*color[3]+(under[i]*under[3]+255*(1-under[3]))*(1-color[3]));
 return relativeLuminance(rgb)>Math.sqrt(.0525)-.05?"#000000":"#FFFFFF";
}
function relativeLuminance(rgb:readonly number[]):number{
 const c=rgb.map(v=>{const x=v/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;});
 return .2126*c[0]+.7152*c[1]+.0722*c[2];
}
/** Compare actual sRGB contrast, not a linear average of encoded bytes.
 * Keep the existing card palette whenever it meets 4.5:1; use the
 * matching black/white fallback for marginal custom backgrounds. */
export function noteCardColors(background:string):{ink:string;muted:string}{
 const bg=parsePaperColor(background);
 if(!bg||bg[3]!==1)return {ink:"#FFFFFF",muted:"#FFFFFF"};
 const l=relativeLuminance(bg.slice(0,3));
 const contrast=(hex:string)=>{
  const other=relativeLuminance(parsePaperColor(hex)!.slice(0,3));
  return (Math.max(l,other)+.05)/(Math.min(l,other)+.05);
 };
 const fallback=noteCaretColor(background);
 const light=fallback==="#000000";
 const ink=light?"#18181B":"#FFFFFF",muted=light?"#3F3F46":"#E5E7EB";
 return {ink:contrast(ink)>=4.5?ink:fallback,muted:contrast(muted)>=4.5?muted:fallback};
}

function compositePaperColor(top:RGBA,under:readonly number[]):number[]{
 return top.slice(0,3).map((value,index)=>value*top[3]+under[index]*(1-top[3]));
}
function opaquePaperRgb(bg:string,backdrop:string):number[]{
 const under=compositePaperColor(parsePaperColor(backdrop)??[255,255,255,1],[255,255,255]);
 return compositePaperColor(parsePaperColor(bg)??[0,0,0,0],under);
}
/** Preview the actual background instead of blending transparent paper
 * with the unrelated popover background. No saved color is changed. */
export function opaquePaperPreview(bg:string,backdrop:string):string{
 return "rgb("+opaquePaperRgb(bg,backdrop).map(value=>Math.round(value)).join(", ")+")";
}
/** Choose the better worst-case contrast on base paper and decoration.
 * Each group contains optional layers in painting order, bottom first.
 * These are bounded, known paper colors, not arbitrary CSS gradients. */
// Cache only the small built-in paper configurations. Typing and moving
// the caret repeatedly evaluate the same paint layers; never keep note
// content or an unbounded history of colors in this cache.
const paperSampleCache=new Map<string,number[][]>();
const MAX_PAPER_SAMPLE_CACHE=32;
/** Mixed RGB gradients can have a luminance minimum between the fixed
 * samples. Find it on the segment, but skip monotone channel changes.
 * Bounded iterations run only on cache misses of the existing paint model. */
function darkestPaperSegment(left:readonly number[],right:readonly number[]):number[]|null{
 const delta=right.map((value,index)=>value-left[index]);
 if(!delta.some(value=>value>0)||!delta.some(value=>value<0))return null;
 const at=(t:number)=>left.map((value,index)=>value+delta[index]*t);
 let lo=0,hi=1;
 for(let i=0;i<20;i++){
  const a=lo+(hi-lo)/3,b=hi-(hi-lo)/3;
  if(relativeLuminance(at(a))<=relativeLuminance(at(b)))hi=b;else lo=a;
 }
 const sample=at((lo+hi)/2);
 return relativeLuminance(sample)<Math.min(relativeLuminance(left),relativeLuminance(right))?sample:null;
}
function paperLayerSamples(bg:string,backdrop:string,groups:readonly (readonly string[])[]):number[][]{
 const cacheable=bg.length<=100&&backdrop.length<=100&&groups.length<=3&&groups.every(group=>group.length<=2&&group.every(color=>color.length<=100));
 const key=cacheable?JSON.stringify([bg,backdrop,groups]):null;
 const cached=key===null?undefined:paperSampleCache.get(key);
 if(cached&&key!==null){
  paperSampleCache.delete(key);paperSampleCache.set(key,cached);
  return cached;
 }
 let samples=[opaquePaperRgb(bg,backdrop)];
 for(const group of groups){
  const overlays=group.map(parsePaperColor).filter((value):value is RGBA=>value!==undefined);
  const previous=samples;
  samples=previous.flatMap(sample=>{
   const stops=[sample,...overlays.map(overlay=>compositePaperColor(overlay,sample))];
   const result=[...stops];
   // Opposing RGB channel changes can have a darker interior than either
   // endpoint (sRGB luminance is nonlinear). Also sample intermediate
   // overlay coverage, including the anti-aliased edges of paper ruling.
   for(let i=0;i<stops.length;i++)for(let j=i+1;j<stops.length;j++){
    const left=stops[i],right=stops[j];
    for(const t of [.25,.5,.75])result.push(left.map((v,k)=>v+(right[k]-v)*t));
    const darkest=darkestPaperSegment(left,right);
    if(darkest)result.push(darkest);
   }
   return result;
  });
  // Built-in paper has at most three bounded layer groups. Deduplicate
  // identical RGB triples to keep uniform backgrounds inexpensive.
  samples=[...new Map(samples.map(rgb=>[rgb.join(","),rgb])).values()];
 }
 if(key!==null){
  if(paperSampleCache.size>=MAX_PAPER_SAMPLE_CACHE)paperSampleCache.delete(paperSampleCache.keys().next().value!);
  paperSampleCache.set(key,samples);
 }
 return samples;
}
export function layeredPaperCaretColor(bg:string,backdrop:string,groups:readonly (readonly string[])[]):"#000000"|"#FFFFFF"{
 const luminance=paperLayerSamples(bg,backdrop,groups).map(relativeLuminance);
 const black=(Math.min(...luminance)+.05)/.05,white=1.05/(Math.max(...luminance)+.05);
 return black>=white?"#000000":"#FFFFFF";
}

/** Contrast of saved text against the composite base paper. Advisory only;
 * do not change user formatting, and do not guess unsupported CSS colors. */
export function paperInkContrast(ink:string,bg:string,backdrop:string):number|null{
 const foreground=parsePaperColor(ink);
 if(!foreground)return null;
 const paper=opaquePaperRgb(bg,backdrop);
 const text=compositePaperColor(foreground,paper);
 const a=relativeLuminance(text),b=relativeLuminance(paper);
 return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
}

/** Lowest sampled ink contrast on the actual base, decoration and ruling.
 * When text changes from lighter to darker than sampled paper (including
 * translucent ink), an intermediate gradient can have equal luminance.
 * Warn conservatively; never modify saved formatting. Advisory only. */
export function layeredPaperInkContrast(ink:string,bg:string,backdrop:string,groups:readonly (readonly string[])[]):number|null{
 const foreground=parsePaperColor(ink);
 if(!foreground)return null;
 const samples=paperLayerSamples(bg,backdrop,groups);
 const measured=samples.map(paper=>{
  const a=relativeLuminance(compositePaperColor(foreground,paper)),b=relativeLuminance(paper);
  return {delta:a-b,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
 });
 if(measured.some(sample=>sample.delta>=0)&&measured.some(sample=>sample.delta<=0))return 1;
 return Math.min(...measured.map(sample=>sample.ratio));
}
