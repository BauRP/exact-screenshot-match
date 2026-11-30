/** Contrast follows paper, independently from font colour.
 * Composite translucent colors over a known opaque backdrop (white by
 * default). CSS shorthand, percentage channels and modern rgb are accepted. */
type RGBA=[number,number,number,number];
function parsePaperColor(value:string):RGBA|undefined{
 const input=value.trim().toLowerCase();
 if(input==="transparent")return [0,0,0,0];
 const hex=/^#([\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.exec(input);
 if(hex){
  const h=hex[1],full=h.length<=4?h.split("").map(c=>c+c).join(""):h;
  return [parseInt(full.slice(0,2),16),parseInt(full.slice(2,4),16),parseInt(full.slice(4,6),16),full.length===8?parseInt(full.slice(6,8),16)/255:1];
 }
 const rgb=/^rgba?\((.*)\)$/.exec(input);
 if(!rgb)return undefined;
 const raw=rgb[1].trim().split(/[\s,\/]+/);
 if(raw.length!==3&&raw.length!==4)return undefined;
 const channel=(part:string,max:number)=>{
  if(!/^(?:\d+(?:\.\d*)?|\.\d+)%?$/.test(part))return NaN;
  return part.endsWith("%")?Number(part.slice(0,-1))*max/100:Number(part);
 };
 const values=raw.slice(0,3).map(v=>channel(v,255)),alpha=raw.length===4?channel(raw[3],1):1;
 if(values.some(v=>!Number.isFinite(v)||v<0||v>255)||!Number.isFinite(alpha)||alpha<0||alpha>1)return undefined;
 return [values[0],values[1],values[2],alpha];
}
export function noteCaretColor(bg:string,backdrop="#FFFFFF"):"#000000"|"#FFFFFF"{
 const color=parsePaperColor(bg);
 if(!color)return "#FFFFFF";
 const under=parsePaperColor(backdrop)??[255,255,255,1];
 const rgb=color.slice(0,3).map((v,i)=>v*color[3]+(under[i]*under[3]+255*(1-under[3]))*(1-color[3]));
 const c=rgb.map(v=>{const x=v/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;});
 const brightness=.2126*c[0]+.7152*c[1]+.0722*c[2];
 return brightness>Math.sqrt(.0525)-.05?"#000000":"#FFFFFF";
}
