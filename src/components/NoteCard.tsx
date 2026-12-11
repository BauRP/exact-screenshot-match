import { useEffect, useRef } from "react";
import type React from "react";
import type { Note, ViewMode } from "@/lib/notes-store";
import { Check, FileText, FileType2, Star } from "lucide-react";
import { formatBytes } from "@/lib/pdf-files";
import {reminderLabel} from "@/lib/note-reminders";
import {checklistSummary} from "@/lib/note-checklist-summary";
import {noteSearchSnippet,readableText} from "@/lib/note-search";
import {noteCardColors} from "@/lib/note-caret-color";
import {normalizedCardColor} from "@/lib/note-appearance";

function stripHtml(html: string) {
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function formatDate(ts: number) {
  const d = new Date(ts);
  return d.toLocaleDateString("ru-RU", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Shared geometry for notes and their native in-feed ad slots. */
export function noteCardShell(view: ViewMode) {
  const layout = view === "grid"
    ? "aspect-[4/5] p-4 flex flex-col"
    : view === "table"
      ? "min-h-[142px] flex items-center gap-4 p-3"
      : "min-h-[154px] p-4 flex flex-col gap-2";
  return `relative min-w-0 rounded-2xl border border-border bg-card/70 backdrop-blur ${layout}`;
}

export function NoteCard({
  note,
  view,
  selected,
  selectionMode = false,
  onToggle,
  onOpen,
  onMove,
  onMoveUp,
  onMoveDown,
  onPin,
  pinDisabled=false,
  canMoveUp = false,
  canMoveDown = false,
  searchQuery,
}: {
  note: Note;
  view: ViewMode;
  selected: boolean;
  selectionMode?: boolean;
  onToggle: () => void;
  onOpen: () => void;
  onMove: (targetId:string)=>void;
  onMoveUp?:()=>void;
  onMoveDown?:()=>void;
  onPin?:()=>void;
  pinDisabled?:boolean;
  canMoveUp?:boolean;
  canMoveDown?:boolean;
  searchQuery?:string;
}) {
  const isPdf = note.kind === "pdf";
  const isFavorite = Boolean(note.pinned)||Boolean(isPdf&&note.pdf?.favorite);
  const pressTimer = useRef<number | null>(null);
  const pressPointer=useRef<number|null>(null);
  const longPressed = useRef(false);
  const dragging=useRef<number|null>(null);
  const dropTarget=useRef<string|null>(null);
  const startPos = useRef({ x: 0, y: 0 });

  const clearPress = () => {
    pressPointer.current=null;
    if (pressTimer.current !== null) {
      window.clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  };

  useEffect(()=>()=>{if(pressTimer.current!==null)window.clearTimeout(pressTimer.current);},[]);
  // Short tap opens the record; holding ~450ms toggles selection.
  const onPointerDown = (e: React.PointerEvent) => {
    if (!e.isPrimary||e.button!==0||pressPointer.current!==null||dragging.current!==null) return;
    longPressed.current = false;
    startPos.current = { x: e.clientX, y: e.clientY };
    clearPress();
    pressPointer.current=e.pointerId;
    pressTimer.current = window.setTimeout(() => {
      pressTimer.current = null;
      longPressed.current = true;
      // Haptic feedback is optional; a blocked vibration must not lose selection.
      try{navigator.vibrate?.(15);}catch{/* no haptics */}
      onToggle();
    }, 450);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if(pressPointer.current!==e.pointerId)return;
    if (Math.abs(e.clientX - startPos.current.x) > 10 || Math.abs(e.clientY - startPos.current.y) > 10) clearPress();
  };
  const finishPress=(e:React.PointerEvent)=>{
    if(pressPointer.current===e.pointerId)clearPress();
  };
  const handleClick = () => {
    if (longPressed.current) {
      longPressed.current = false;
      return;
    }
    clearPress();
    // While multi-select is active, a short tap toggles instead of opening.
    if (selectionMode) onToggle();
    else onOpen();
  };

  // Older imported cards may carry a valid short HEX. Display exactly
  // the same color as the bulk picker without rewriting the saved note.
  const cardBg = normalizedCardColor(note.cardColor??"")??undefined;
  const reminder=reminderLabel(note.reminderAt);
  const checklist=isPdf?null:checklistSummary(note.body);
  // Keep status in the normal preview line; floating tags hid note dates
  // and overlapped controls in table/list/grid layouts.
  const badges=[checklist?.total?`☑ ${checklist.done}/${checklist.total}`:"",reminder].filter(Boolean);
  const preview=isPdf
    ? `PDF · ${note.pdf?.pageCount ?? 0} стр. · ${formatBytes(note.pdf?.size ?? 0)}`
    : [...badges,(searchQuery?noteSearchSnippet(note,searchQuery,140):readableText(note.body).slice(0,140))||"Пусто…"].join(" · ");
  const cardColors=cardBg?noteCardColors(cardBg):undefined;
  const ink = cardColors?.ink;
  const muted = cardBg?cardColors?.muted:undefined;
  const pinControl=onPin&&!selectionMode?(
    <span className="inline-flex shrink-0 items-center gap-1">
      {isPdf&&note.pdf?.favorite&&<Star aria-label="PDF в избранном" className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400"/>}
      <button type="button" aria-label={(note.pinned?"Открепить заметку: ":"Закрепить заметку: ")+note.title}
        aria-pressed={Boolean(note.pinned)} disabled={pinDisabled}
        title={note.pinned?"Открепить заметку":"Закрепить заметку"}
        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg hover:bg-secondary/70 focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40"
        onPointerDown={e=>{e.stopPropagation();clearPress();}}
        onPointerUp={e=>{e.stopPropagation();clearPress();}}
        onClick={e=>{e.stopPropagation();clearPress();onPin();}}>
        <Star aria-hidden="true" className={note.pinned?"h-4 w-4 fill-amber-400 text-amber-400":"h-4 w-4"} />
      </button>
    </span>
  ):isFavorite?<Star aria-label={note.pinned?"Закреплено":"В избранном"} className="h-4 w-4 shrink-0 fill-amber-400 text-amber-400"/>:null;
  return (
    <div
      data-wave-note-id={note.id}
      role="checkbox"
      aria-checked={selected}
      tabIndex={0}
      onClick={handleClick}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finishPress}
      onPointerCancel={finishPress}
      onPointerLeave={finishPress}
      onContextMenu={(e) => e.preventDefault()}
      style={{ WebkitTouchCallout: "none",backgroundColor:cardBg,color:ink } as React.CSSProperties}
      onKeyDown={(e) => {
        // Nested reorder buttons own their keyboard activation.
        if(e.target!==e.currentTarget)return;
        if (e.key === " ") { e.preventDefault(); onToggle(); }
        if (e.key === "Enter") {e.preventDefault();if(selectionMode)onToggle();else onOpen();}
      }}
      className={`group cursor-pointer select-none transition-all active:scale-[0.98] ${noteCardShell(view)} ${selectionMode?"pl-12 ":""} ${
        selected ? "border-primary ring-2 ring-primary/40" : "hover:border-primary/40"
      }`}
    >
      {selectionMode && <button type="button" aria-label="Перетащить заметку"
        className="absolute left-1.5 top-2 z-20 grid h-10 w-9 touch-none place-items-center rounded-lg text-muted-foreground hover:bg-secondary/70"
        onClick={e=>e.stopPropagation()}
        onPointerDown={e=>{
          e.stopPropagation();
          if(!e.isPrimary||dragging.current!==null||(e.pointerType==="mouse"&&e.button!==0))return;
          e.preventDefault();clearPress();
          try{e.currentTarget.setPointerCapture(e.pointerId);}catch{return;}
          dragging.current=e.pointerId;dropTarget.current=null;
        }}
        onPointerMove={e=>{
          if(dragging.current!==e.pointerId)return;e.stopPropagation();e.preventDefault();
          const target=document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-wave-note-id]");
          const id=target?.getAttribute("data-wave-note-id");
          dropTarget.current=id&&id!==note.id?id:null;
          const scroll=e.currentTarget.closest("main") as HTMLElement|null;
          if(scroll){const bounds=scroll.getBoundingClientRect();if(e.clientY<bounds.top+48)scroll.scrollTop-=13;else if(e.clientY>bounds.bottom-48)scroll.scrollTop+=13;}
        }}
        onPointerUp={e=>{
          if(dragging.current!==e.pointerId)return;
          e.stopPropagation();e.preventDefault();
          // The final pointer coordinate wins; dropping on whitespace, an
          // advertisement or the original card is an intentional no-op.
          const target=document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-wave-note-id]");
          const dest=target?.getAttribute("data-wave-note-id");
          dragging.current=null;dropTarget.current=null;
          if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
          if(dest&&dest!==note.id)onMove(dest);
        }}
        onPointerCancel={e=>{if(dragging.current!==e.pointerId)return;e.stopPropagation();dragging.current=null;dropTarget.current=null;}}
        onLostPointerCapture={e=>{if(dragging.current===e.pointerId){dragging.current=null;dropTarget.current=null;}}}>
        <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
      </button>}
      {selectionMode&&selected&&<div role="group" aria-label="Изменить порядок заметки"
        className="absolute right-1.5 top-9 z-20 flex flex-col gap-1">
        <button type="button" aria-label={"Переместить заметку выше: "+note.title}
          disabled={!canMoveUp} className="grid h-9 w-9 place-items-center rounded-md border border-border bg-card text-sm disabled:opacity-30"
          onPointerDown={e=>{e.stopPropagation();clearPress();}} onClick={e=>{e.stopPropagation();onMoveUp?.();}}>↑</button>
        <button type="button" aria-label={"Переместить заметку ниже: "+note.title}
          disabled={!canMoveDown} className="grid h-9 w-9 place-items-center rounded-md border border-border bg-card text-sm disabled:opacity-30"
          onPointerDown={e=>{e.stopPropagation();clearPress();}} onClick={e=>{e.stopPropagation();onMoveDown?.();}}>↓</button>
      </div>}
      {selected && (
        <span className="absolute right-2 top-2 z-10 grid h-5 w-5 place-items-center rounded-full bg-primary text-primary-foreground">
          <Check className="h-3 w-3" strokeWidth={3} />
        </span>
      )}
        {view === "table" ? (
          <>
            <div
              className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
                isPdf ? "bg-destructive/15 text-destructive" : "bg-primary/10 text-primary"
              }`}
            >
              {isPdf ? <FileType2 className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="truncate font-semibold">{note.title}</h3>
              <p className="truncate text-xs text-muted-foreground" style={{color:muted}}>{preview}</p>
            </div>
            <span style={{color:muted}} className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              {formatDate(note.updatedAt)}
            </span>
            {pinControl}
          </>
        ) : (
          <>
            <div className="flex items-start gap-2">
              <div
                className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${
                  isPdf ? "bg-destructive/15 text-destructive" : "bg-primary/10 text-primary"
                }`}
              >
                {isPdf ? <FileType2 className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
              </div>
              <h3 className="line-clamp-2 min-w-0 flex-1 font-display text-base font-semibold leading-tight">
                {note.title}
              </h3>
            </div>

            <p
              style={{color:muted}}
              className={`text-sm text-muted-foreground ${
                view === "grid" ? "line-clamp-6 flex-1" : "line-clamp-2"
              }`}
            >
              {preview}
            </p>
            <div className="mt-auto flex items-center justify-between pt-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                <span style={{color:muted}}>{formatDate(note.updatedAt)}</span>
              </span>
              {pinControl}
            </div>
          </>
        )}
    </div>
  );
}
