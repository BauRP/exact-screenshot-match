import { useEffect, useRef, useState } from "react";
import {editedPickerHex,colorPickerPoint,colorPickerKeyboard} from "@/lib/note-appearance";
import type React from "react";

/** Curated tonal palette: neutrals, then muted → vivid tones per hue. */
export const PALETTE = [
  "#FFFFFF", "#D4D4D8", "#A1A1AA", "#52525B", "#27272A", "#000000",
  "#FCA5A5", "#FDBA74", "#FDE68A", "#86EFAC", "#7DD3FC", "#C4B5FD",
  "#EF4444", "#F97316", "#EAB308", "#22C55E", "#0EA5E9", "#8B5CF6",
  "#991B1B", "#9A3412", "#854D0E", "#166534", "#075985", "#5B21B6",
];

/** Shared color picker: curated swatches, preview, custom wheel and hex field. */
export function ColorGrid({
  colors,
  value,
  onChange,
}: {
  colors: string[];
  value: string;
  onChange: (c: string) => void;
}) {
  const [hex, setHex] = useState(value.toUpperCase());
  const hexDirty=useRef(false);
  useEffect(() => {hexDirty.current=false;setHex(value.toUpperCase());}, [value]);
  const commitHex = (raw: string) => {
    const next=editedPickerHex(raw,hexDirty.current);
    hexDirty.current=false;
    if(next){setHex(next);onChange(next);}
    else setHex(value.toUpperCase());
  };
  // Swatches and the HSV control are explicit choices, including clicking
  // the currently selected color. Cancel a previous uncommitted HEX draft
  // so its later blur cannot overwrite the new choice.
  const chooseColor=(color:string)=>{
    hexDirty.current=false;
    setHex(color.toUpperCase());
    onChange(color);
  };
  const [custom, setCustom] = useState(false);
  return (
    <div className="w-full space-y-3 p-1">
      <div className="flex items-center gap-2">
        <span
          aria-hidden
          className="h-8 w-8 shrink-0 rounded-lg border border-border shadow-inner"
          style={{ background: value }}
        />
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Color</p>
          <p className="truncate font-mono text-xs">{value.toUpperCase()}</p>
        </div>
      </div>
      <div className="grid grid-cols-6 gap-1.5">
        {colors.map((c) => {
          const selected = value.toLowerCase() === c.toLowerCase();
          return (
            <button
              key={c}
              type="button"
              onPointerDown={(e) => e.preventDefault()}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => chooseColor(c)}
              aria-label={c}
              aria-pressed={selected}
              className={`aspect-square w-full rounded-full border border-border/60 transition-transform active:scale-90 ${
                selected ? "ring-2 ring-primary ring-offset-2 ring-offset-popover" : ""
              }`}
              style={{ background: c }}
            />
          );
        })}
      </div>
      <div className="flex items-center gap-2 border-t border-border pt-3">
        <button
          type="button"
          aria-label="Custom color"
          aria-expanded={custom}
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => setCustom((v) => !v)}
          className={`h-8 w-8 shrink-0 rounded-lg border bg-[conic-gradient(from_0deg,#ef4444,#eab308,#22c55e,#0ea5e9,#8b5cf6,#ef4444)] ${custom ? "border-primary ring-2 ring-primary/40" : "border-border"}`}
        />
        <input
          value={hex}
          onChange={(e) => {hexDirty.current=true;setHex(e.target.value);}}
          onBlur={(e) => commitHex(e.currentTarget.value)}
          onKeyDown={(e) => {
            if(e.nativeEvent.isComposing||e.keyCode===229)return;
            if(e.key==="Enter"){e.preventDefault();commitHex(e.currentTarget.value);}
            if(e.key==="Escape"){e.preventDefault();hexDirty.current=false;setHex(value.toUpperCase());}
          }}
          maxLength={7}
          spellCheck={false}
          className="h-8 min-w-0 flex-1 rounded-lg border border-border bg-secondary/40 px-2 font-mono text-xs uppercase outline-none focus:border-primary"
        />
      </div>
      {custom && <HsvPicker value={value} onChange={chooseColor} />}
    </div>
  );
}

function hexToHsv(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  const n = m ? parseInt(m[1], 16) : 0xffffff;
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, max ? d / max : 0, max];
}

function hsvToHex(h: number, s: number, v: number) {
  const f = (k: number) => {
    const x = (k + h / 60) % 6;
    return Math.round((v - v * s * Math.max(0, Math.min(x, 4 - x, 1))) * 255);
  };
  return "#" + [f(5), f(3), f(1)].map((c) => c.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** In-app dark color picker (saturation/brightness area + hue strip); replaces the OS dialog. */
function HsvPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const [hsv, setHsv] = useState(() => hexToHsv(value));
  useEffect(() => {
    if (hsvToHex(...hsv) !== value.toUpperCase()) setHsv(hexToHsv(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const gesture=useRef<{id:number;kind:"sv"|"hue"}|null>(null);
  const currentHsv=useRef(hsv);
  currentHsv.current=hsv;
  const set = (next: [number, number, number]) => {
    const previous=currentHsv.current;
    if(previous.every((part,index)=>part===next[index]))return;
    currentHsv.current=next;
    setHsv(next);
    // Hue remains adjustable even if saturation or brightness is zero.
    const color=hsvToHex(...next);
    if(color!==hsvToHex(...previous))onChange(color);
  };
  const keyboard=(e:React.KeyboardEvent<HTMLDivElement>,kind:"sv"|"hue")=>{
    if(e.nativeEvent.isComposing||e.keyCode===229||e.altKey||e.ctrlKey||e.metaKey||gesture.current)return;
    const next=colorPickerKeyboard(currentHsv.current,kind,e.key,e.shiftKey);
    if(!next)return;
    e.preventDefault();e.stopPropagation();set(next);
  };
  const updatePointer=(e:React.PointerEvent<HTMLDivElement>,kind:"sv"|"hue")=>{
    const point=colorPickerPoint(e.clientX,e.clientY,e.currentTarget.getBoundingClientRect());
    if(!point)return;
    const [h,s,v]=currentHsv.current;
    const next:[number,number,number]=kind==="sv"?[h,point[0],1-point[1]]:[Math.min(359.9,point[0]*360),s,v];
    if(!gesture.current)return;
    set(next);
  };
  const pointerHandlers=(kind:"sv"|"hue")=>({
    onPointerDown:(e:React.PointerEvent<HTMLDivElement>)=>{
      if(gesture.current||!e.isPrimary||(e.pointerType==="mouse"&&e.button!==0))return;
      e.preventDefault();
      try{e.currentTarget.setPointerCapture(e.pointerId);}catch{return;}
      gesture.current={id:e.pointerId,kind};
      updatePointer(e,kind);
    },
    onPointerMove:(e:React.PointerEvent<HTMLDivElement>)=>{
      if(gesture.current?.id!==e.pointerId||gesture.current.kind!==kind)return;
      e.preventDefault();updatePointer(e,kind);
    },
    onPointerUp:(e:React.PointerEvent<HTMLDivElement>)=>{
      if(gesture.current?.id!==e.pointerId||gesture.current.kind!==kind)return;
      updatePointer(e,kind);gesture.current=null;
      if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
    },
    onPointerCancel:(e:React.PointerEvent<HTMLDivElement>)=>{
      if(gesture.current?.id!==e.pointerId||gesture.current.kind!==kind)return;
      gesture.current=null;
      if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
    },
    onLostPointerCapture:(e:React.PointerEvent<HTMLDivElement>)=>{
      if(gesture.current?.id===e.pointerId&&gesture.current.kind===kind)gesture.current=null;
    }
  });
  const [h, s, v] = hsv;
  return (
    <div className="space-y-2 rounded-xl border border-border bg-secondary/30 p-2">
      <div
        tabIndex={0} role="group" aria-label="Насыщенность и яркость цвета"
        onKeyDown={e=>keyboard(e,"sv")}
        className="relative h-32 w-full cursor-crosshair touch-none rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
        style={{
          background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${h} 100% 50%))`,
        }}
        {...pointerHandlers("sv")}
      >
        <span
          className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-foreground shadow"
          style={{ left: `${s * 100}%`, top: `${(1 - v) * 100}%`, background: hsvToHex(h, s, v) }}
        />
      </div>
      <div
        tabIndex={0} role="slider" aria-label="Оттенок цвета" aria-valuemin={0} aria-valuemax={360} aria-valuenow={Math.round(h)}
        onKeyDown={e=>keyboard(e,"hue")}
        className="relative h-4 w-full cursor-pointer touch-none rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
        style={{ background: "linear-gradient(to right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)" }}
        {...pointerHandlers("hue")}
      >
        <span
          className="pointer-events-none absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-foreground shadow"
          style={{ left: `${(h / 360) * 100}%`, background: `hsl(${h} 100% 50%)` }}
        />
      </div>
    </div>
  );
}

