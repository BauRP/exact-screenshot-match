import {validReminderTime} from "./note-reminders";
import {folderExists} from "./folders-store";
import {combineReturnedBodies,replacementBackup} from "./wave-note-conflicts";
import { useSyncExternalStore } from "react";
import { markBackupDirty } from "./backup-signals";
import { NEW_NOTE_YELLOW,NEW_NOTE_INK } from "./note-appearance";
import { validPaperMood,validPaperRule } from "./note-paper";
import { validNotePaperColor } from "./note-caret-color";
import {notePageMemory} from "./note-page-memory";
import {reorderCardsAtPosition} from "./note-list-history";
import {validReminderRepeat,nextRecurringReminder,type ReminderRepeat} from "./note-reminders";

export type NoteKind = "note" | "pdf";

/** A styled slice of an overlay's text; unset fields fall back to the overlay. */
export type PdfTextRun = {
  text: string;
  fontSize?: number;
  fontFamily?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: string;
};

export type PdfTextOverlay = {
  id: string;
  page: number;
  /** Position/size in page-relative units (0..1). */
  xPct: number;
  yPct: number;
  widthPct: number;
  heightPct: number;
  text: string;
  /** True when the box masks existing PDF text that was replaced. */
  cover: boolean;
  /** Exact source text rectangle to erase after a genuine edit. Keep independent of ruler changes. */
  eraseXPct?: number;
  eraseYPct?: number;
  eraseWidthPct?: number;
  eraseHeightPct?: number;
  /** Sampled uniform background behind the source glyphs when available. */
  eraseColor?: string;
  sourceFontId?: string;
  sourceFontName?: string;
  sourceFontCss?: string;
  sourceFontExact?: boolean;
  sourceBaselinePct?: number;
  /** Inline text formatting (PDF points for the size). */
  fontSize?: number;
  fontFamily?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: string;
  /** Per-character formatting; `text` always mirrors the joined runs. */
  runs?: PdfTextRun[];
};

export type PdfMeta = {
  fileName: string;
  size: number;
  pageCount: number;
  author?: string;
  producer?: string;
  createdAt?: number;
  favorite?: boolean;
  overlays?: PdfTextOverlay[];
};

export type Note = {
  id: string;
  title: string;
  body: string;
  createdAt: number;
  updatedAt: number;
  pinned?: boolean;
  reminderAt?: number;
  reminderRepeat?: ReminderRepeat;
  folderId?: string;
  cardColor?: string;
  manualOrder?: number;
  /** Original note ID in a transferred .wnote copy. */
  originId?: string;
  kind?: NoteKind;
  pdf?: PdfMeta;
  style?: {
    fontFamily?: string;
    fontSize?: number;
    color?: string;
    background?: string;
    paperMood?: import("./note-paper").PaperMood;
    paperRule?: import("./note-paper").PaperRule;
    /** Optional previous solid paper color, retained under decorative themes. */
    solidPaperColor?: string;
  };
};


export type ViewMode = "list" | "grid" | "table";
export type SortMode = "created" | "updated" | "alpha" | "manual";
export type NotesDatabaseStatus = "idle" | "loading" | "ready" | "error";

type DatabaseSnapshot = {
  notes: Note[];
  view: ViewMode;
  sort: SortMode;
  hydrated: boolean;
  status: NotesDatabaseStatus;
  error: string | null;
  revision: number;
};

const NOTES_KEY = "sn.notes.v1";
const VIEW_KEY = "sn.view.v1";
const SORT_KEY = "sn.sort.v1";

const EMPTY_NOTES: Note[] = [];
const DEFAULT_VIEW: ViewMode = "list";
const DEFAULT_SORT: SortMode = "updated";

const listeners = new Set<() => void>();

let state: DatabaseSnapshot = {
  notes: EMPTY_NOTES,
  view: DEFAULT_VIEW,
  sort: DEFAULT_SORT,
  hydrated: false,
  status: "idle",
  error: null,
  revision: 0,
};

let initPromise: Promise<void> | null = null;
/** Latest notes bytes accepted by this instance. Protect against stale writes from
 * another browser tab or a restore performed while this editor was open. */
let lastStoredNotesRaw: string | null = null;
let cachedSortedNotes: Note[] = EMPTY_NOTES;
let cachedSortedKey = "";

function isBrowserStorageAvailable() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeNote(input: unknown): Note | null {
  if (!isRecord(input)) return null;

  const now = Date.now();
  const rawId = input.id;
  const rawTitle = input.title;
  const rawBody = input.body;
  const rawCreatedAt = input.createdAt;
  const rawUpdatedAt = input.updatedAt;
  const rawFolderId = input.folderId;
  const rawStyle = input.style;

  const id = typeof rawId === "string" && rawId.trim() ? rawId : createId();
  const title = typeof rawTitle === "string" && rawTitle.trim() ? rawTitle : "Без названия";
  const body = typeof rawBody === "string" ? rawBody : "";
  const createdAt = typeof rawCreatedAt === "number" && Number.isFinite(rawCreatedAt) ? rawCreatedAt : now;
  const updatedAt = typeof rawUpdatedAt === "number" && Number.isFinite(rawUpdatedAt) ? rawUpdatedAt : createdAt;
  const folderId = typeof rawFolderId === "string" && rawFolderId.trim() ? rawFolderId : "all";

  const style = isRecord(rawStyle)
    ? {
        fontFamily: typeof rawStyle.fontFamily === "string" ? rawStyle.fontFamily : undefined,
        fontSize: typeof rawStyle.fontSize === "number" ? rawStyle.fontSize : undefined,
        color: typeof rawStyle.color === "string" ? rawStyle.color : undefined,
        background: typeof rawStyle.background === "string" ? rawStyle.background : undefined,
        paperMood: validPaperMood(rawStyle.paperMood) ? rawStyle.paperMood : undefined,
        paperRule: validPaperRule(rawStyle.paperRule) ? rawStyle.paperRule : undefined,
        solidPaperColor: validNotePaperColor(rawStyle.solidPaperColor) ? rawStyle.solidPaperColor : undefined,
      }
    : undefined;

  return {
    id,
    title,
    body,
    createdAt,
    updatedAt,
    pinned: input.pinned === true,
    reminderAt: validReminderTime(input.reminderAt),
    reminderRepeat: validReminderRepeat(input.reminderRepeat),
    folderId,
    cardColor: typeof input.cardColor === "string" && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(input.cardColor) ? input.cardColor : undefined,
    manualOrder: typeof input.manualOrder === "number" && Number.isSafeInteger(input.manualOrder) && input.manualOrder>=0 ? input.manualOrder : undefined,
    originId: typeof input.originId === "string" && /^[\w-]{1,128}$/.test(input.originId) ? input.originId : undefined,
    kind: input.kind === "pdf" ? "pdf" : "note",
    pdf: isRecord(input.pdf)
      ? {
          fileName: typeof input.pdf.fileName === "string" ? input.pdf.fileName : "document.pdf",
          size: typeof input.pdf.size === "number" ? input.pdf.size : 0,
          pageCount: typeof input.pdf.pageCount === "number" ? input.pdf.pageCount : 0,
          author: typeof input.pdf.author === "string" ? input.pdf.author : undefined,
          producer: typeof input.pdf.producer === "string" ? input.pdf.producer : undefined,
          createdAt: typeof input.pdf.createdAt === "number" ? input.pdf.createdAt : undefined,
          favorite: input.pdf.favorite === true,
          overlays: Array.isArray(input.pdf.overlays)
            ? (input.pdf.overlays as PdfTextOverlay[]).filter((item) => isRecord(item))
            : [],
        }
      : undefined,
    style,
  };

}

/** Reject records whose identity or body would be fabricated by normalization.
 * Otherwise a subsequent save could overwrite another note or silently erase
 * an existing body. Keep the original localStorage bytes untouched on error. */
export function parseStoredNotes(raw: string | null): Note[] {
  if (raw === null) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) throw new Error("Unexpected notes database format");
    const seen = new Set<string>();
    for (const item of parsed) {
      if (!isRecord(item) || typeof item.id !== "string" || !item.id.trim() ||
          typeof item.body !== "string" || (item.title !== undefined && typeof item.title !== "string")) {
        throw new Error("Invalid note identity or text body");
      }
      if (seen.has(item.id)) throw new Error("Duplicate note identity");
      seen.add(item.id);
    }
    return parsed.map(item => normalizeNote(item)!);
  } catch {
    throw new Error("Saved notes could not be parsed. Original data is preserved.");
  }
}

function parseStoredView(raw: string | null): ViewMode {
  return raw === "grid" || raw === "table" || raw === "list" ? raw : DEFAULT_VIEW;
}

function parseStoredSort(raw: string | null): SortMode {
  return raw === "created" || raw === "alpha" || raw === "updated" || raw === "manual" ? raw : DEFAULT_SORT;
}

function commit(patch: Partial<DatabaseSnapshot>) {
  state = {
    ...state,
    ...patch,
    revision: state.revision + 1,
  };
  if(patch.notes && patch.status!=="error"){
    void import("./native-reminders").then(mod=>mod.queueNativeReminderSync(state.notes)).catch(console.error);
  }
  emit();
}

function emit() {
  // The durable database is already committed. A broken subscriber must
  // not turn a successful save into a rejected attachment transaction.
  listeners.forEach(listener=>{
    try{listener();}catch(error){console.warn("Notes observer failed",error);}
  });
}

/**
 * Persist first and notify React only after the storage write succeeded.
 * A failed write must NEVER make an unsaved edit look successfully stored.
 */
function persistNotes(nextNotes: Note[]) {
  try {
    if (!isBrowserStorageAvailable()) throw new Error("Local notes storage is unavailable");
    // Optimistic concurrency: another tab or restore may have changed the
    // database since this instance loaded it. Never silently overwrite it.
    const current=window.localStorage.getItem(NOTES_KEY);
    if(current!==lastStoredNotesRaw)throw new Error(
      "Notes changed in another window or after a restore. Reopen the app before saving.");
    const serialized=JSON.stringify(nextNotes);
    window.localStorage.setItem(NOTES_KEY,serialized);
    lastStoredNotesRaw=serialized;
    // This occurs only after a committed save, never on editor onUpdate.
    markBackupDirty();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Storage write failed";
    commit({ status: "error", error: message });
    throw new Error("Unable to save notes: " + message);
  }
}

/** Two keys form one user action: the new manual ranks AND the selected
 * manual sort. Never tell the user "saved" if only one key was written.
 * In particular a quota/security error on sn.sort.v1 must not leave
 * silently reordered notes on disk with the old active sorting mode. */
function persistManualOrder(nextNotes:Note[],nextSort:SortMode="manual"):void{
 try{
  if(!isBrowserStorageAvailable())throw new Error("Local notes storage is unavailable");
  const storage=window.localStorage;
  const oldNotes=storage.getItem(NOTES_KEY);
  if(oldNotes!==lastStoredNotesRaw)throw new Error(
   "Notes changed in another window or after a restore. Reopen the app before saving.");
  const oldSort=storage.getItem(SORT_KEY);
  const serialized=JSON.stringify(nextNotes);
  try{
   storage.setItem(NOTES_KEY,serialized);
   storage.setItem(SORT_KEY,nextSort);
  }catch(error){
   let rollbackFailed=false;
   // Some storage implementations throw after writing. Read back before
   // restoring each key, and restore both independently if necessary.
   for(const [key,previous] of [[SORT_KEY,oldSort],[NOTES_KEY,oldNotes]] as const){
    try{
     if(storage.getItem(key)===previous)continue;
     if(previous===null)storage.removeItem(key);
     else storage.setItem(key,previous);
    }catch(rollbackError){
     rollbackFailed=true;
     console.error("Manual note ordering rollback failed",key,rollbackError);
    }
   }
   if(rollbackFailed)throw new Error(
    "Manual ordering could not be rolled back. Reopen the app before changing notes.",{cause:error});
   throw error;
  }
  lastStoredNotesRaw=serialized;
  markBackupDirty();
 }catch(error){
  const message=error instanceof Error?error.message:"Storage write failed";
  commit({status:"error",error:message});
  throw new Error("Unable to save notes: "+message);
 }
}

function persistPreference(key: string, value: string) {
  if (!isBrowserStorageAvailable()) throw new Error("Preferences storage is unavailable");
  try {
    window.localStorage.setItem(key, value);
  } catch (error) {
    const message=error instanceof Error?error.message:"Storage write failed";
    commit({status:"error",error:message});
    throw new Error("Unable to save preference: "+message);
  }
}

function readDatabaseFromStorage(): Pick<DatabaseSnapshot, "notes" | "view" | "sort"> {
  if (!isBrowserStorageAvailable()) {
    return { notes: [], view: DEFAULT_VIEW, sort: DEFAULT_SORT };
  }

  const rawNotes = window.localStorage.getItem(NOTES_KEY);
  const rawView = window.localStorage.getItem(VIEW_KEY);
  const rawSort = window.localStorage.getItem(SORT_KEY);

  const notes=parseStoredNotes(rawNotes);
  // Only a fully validated database becomes our write baseline.
  lastStoredNotesRaw=rawNotes;
  return {
    notes,
    view: parseStoredView(rawView),
    sort: parseStoredSort(rawSort),
  };
}

function initializeSynchronously() {
  if (state.hydrated || typeof window === "undefined") return;
  try {
    const database = readDatabaseFromStorage();
    state = {
      ...state,
      ...database,
      hydrated: true,
      status: "ready",
      error: null,
      revision: state.revision + 1,
    };
  } catch (error) {
    state = {
      ...state,
      hydrated: true,
      status: "error",
      error: error instanceof Error ? error.message : "Storage initialization failed",
      revision: state.revision + 1,
    };
  }
}

export function initializeNotesDatabase(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (state.hydrated) return Promise.resolve();
  if (initPromise) return initPromise;

  state = {
    ...state,
    status: "loading",
    error: null,
    revision: state.revision + 1,
  };

  initPromise = Promise.resolve()
    .then(() => readDatabaseFromStorage())
    .then((database) => {
      state = {
        ...state,
        ...database,
        hydrated: true,
        status: "ready",
        error: null,
        revision: state.revision + 1,
      };
    })
    .catch((error: unknown) => {
      state = {
        ...state,
        notes: [],
        view: DEFAULT_VIEW,
        sort: DEFAULT_SORT,
        hydrated: true,
        status: "error",
        error: error instanceof Error ? error.message : "Storage initialization failed",
        revision: state.revision + 1,
      };
    })
    .finally(() => {
      emit();
    });

  emit();
  return initPromise;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  void initializeNotesDatabase();
  return () => {
    listeners.delete(listener);
  };
}

function getClientSnapshot() {
  return state;
}

function getServerSnapshot(): DatabaseSnapshot {
  return {
    notes: EMPTY_NOTES,
    view: DEFAULT_VIEW,
    sort: DEFAULT_SORT,
    hydrated: false,
    status: "idle",
    error: null,
    revision: 0,
  };
}

function useDatabaseSnapshot() {
  return useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
}

/** Pinned notes stay first, while the selected sort mode applies equally
 * inside pinned and unpinned groups. Manual order never crosses pin groups. */
export function sortNotes(list: Note[], mode: SortMode): Note[] {
 const compare=(a:Note,b:Note):number=>{
  if(mode==="manual")return (a.manualOrder??Number.MAX_SAFE_INTEGER)-(b.manualOrder??Number.MAX_SAFE_INTEGER)||b.updatedAt-a.updatedAt;
  if(mode==="alpha")return a.title.localeCompare(b.title,"ru",{sensitivity:"base"});
  if(mode==="created")return b.createdAt-a.createdAt;
  return b.updatedAt-a.updatedAt;
 };
 return [
  ...list.filter(note=>note.pinned).sort(compare),
  ...list.filter(note=>!note.pinned).sort(compare),
 ];
}

function getSortedSnapshot(): Note[] {
  const key = `${state.sort}|${state.revision}|${state.notes.length}`;
  if (key !== cachedSortedKey) {
    cachedSortedNotes = sortNotes(state.notes, state.sort);
    cachedSortedKey = key;
  }
  return cachedSortedNotes;
}

function createId() {
  const cryptoObject = typeof crypto !== "undefined" ? crypto : null;
  if (cryptoObject && typeof cryptoObject.randomUUID === "function") {
    return cryptoObject.randomUUID();
  }
  return `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function ensureReadyForMutation() {
  if (!state.hydrated) initializeSynchronously();
  if (state.status === "error") {
    throw new Error("Notes storage has an error. Writes are blocked to protect existing data.");
  }
}

export function useNotes(): Note[] {
  const snapshot = useDatabaseSnapshot();
  if (!snapshot.hydrated) return EMPTY_NOTES;
  return getSortedSnapshot();
}

export function useView(): ViewMode {
  return useDatabaseSnapshot().view;
}

export function useHydrated(): boolean {
  const snapshot = useDatabaseSnapshot();
  return snapshot.hydrated && snapshot.status !== "loading";
}

export function useNotesDatabaseStatus(): NotesDatabaseStatus {
  return useDatabaseSnapshot().status;
}

export function useNotesDatabaseError(): string | null {
  return useDatabaseSnapshot().error;
}

export function useSort(): SortMode {
  return useDatabaseSnapshot().sort;
}

export function setView(nextView: ViewMode) {
  ensureReadyForMutation();
  persistPreference(VIEW_KEY,nextView);
  commit({view:nextView,status:state.status==="idle"?"ready":state.status});
}

export function setSort(nextSort: SortMode) {
  ensureReadyForMutation();
  persistPreference(SORT_KEY,nextSort);
  commit({sort:nextSort,status:state.status==="idle"?"ready":state.status});
}

/** A sort choice is a reversible preference, not a rewrite of note ranks.
 * A concurrent preference change must not be overwritten by Undo/Redo. */
export function setSortIfCurrent(expected:SortMode,next:SortMode):boolean{
 ensureReadyForMutation();
 if(!["created","updated","alpha","manual"].includes(next))throw Error("Неизвестный режим сортировки");
 if(state.sort!==expected||parseStoredSort(window.localStorage.getItem(SORT_KEY))!==expected)
  throw Error("Сортировка уже изменена. Отмена недоступна.");
 if(expected===next)return false;
 setSort(next);
 return true;
}

/** Small snapshot of ordering metadata, never a copy of note contents. */
export type NoteOrderSnapshot={sort:SortMode;rows:{id:string;rank:number|undefined;folder:string;pinned:boolean}[]};
export function captureNoteOrder():NoteOrderSnapshot{
 ensureReadyForMutation();
 return {sort:state.sort,rows:state.notes.map(note=>({id:note.id,rank:note.manualOrder,folder:note.folderId??"all",pinned:Boolean(note.pinned)}))};
}
/** Restore only ranking and sort, atomically. A later folder/pin change,
 * addition, deletion or reorder invalidates the whole operation. Text,
 * media and timestamps are intentionally taken from the current note. */
export function restoreNoteOrder(expected:NoteOrderSnapshot,target:NoteOrderSnapshot):boolean{
 ensureReadyForMutation();
 const current=captureNoteOrder();
 const valid=(snapshot:NoteOrderSnapshot)=>["created","updated","alpha","manual"].includes(snapshot.sort)&&
  snapshot.rows.length===current.rows.length&&new Set(snapshot.rows.map(row=>row.id)).size===snapshot.rows.length&&
  snapshot.rows.every(row=>row.rank===undefined||Number.isSafeInteger(row.rank)&&row.rank>=0);
 if(!valid(expected)||!valid(target))throw Error("Порядок заметок изменился. Отмена недоступна.");
 const old=new Map(expected.rows.map(row=>[row.id,row]));
 const desired=new Map(target.rows.map(row=>[row.id,row]));
 if(current.sort!==expected.sort||current.rows.some(row=>{
  const from=old.get(row.id),to=desired.get(row.id);
  return !from||!to||row.rank!==from.rank||row.folder!==from.folder||row.pinned!==from.pinned||
   row.folder!==to.folder||row.pinned!==to.pinned;
 }))throw Error("Порядок заметок изменился. Отмена недоступна.");
 if(current.sort===target.sort&&current.rows.every(row=>row.rank===desired.get(row.id)!.rank))return false;
 const next=state.notes.map(note=>({...note,manualOrder:desired.get(note.id)!.rank}));
 persistManualOrder(next,target.sort);
 commit({notes:next,sort:target.sort,hydrated:true,status:"ready",error:null});
 return true;
}
/** Find neighbours in the same folder and pin group, without treating an
 * interleaved unrelated card as a boundary. Only the supplied page is used. */
export function noteOrderNeighbors(notes:readonly Note[],id:string):{previous?:string;next?:string}{
 const at=notes.findIndex(note=>note.id===id);
 if(at<0)return {};
 const current=notes[at];
 const same=(note:Note)=>(note.folderId??"all")===(current.folderId??"all")&&Boolean(note.pinned)===Boolean(current.pinned);
 let previous:string|undefined,next:string|undefined;
 for(let i=at-1;i>=0;i--)if(same(notes[i])){previous=notes[i].id;break;}
 for(let i=at+1;i<notes.length;i++)if(same(notes[i])){next=notes[i].id;break;}
 return {previous,next};
}

/** One linear scan provides both neighbours for every card. Reuse the
 * index while the visible ordering is unchanged; folder and pin groups
 * remain independent even when their slots are interleaved. */
export function noteOrderNeighborIndex(notes:readonly Note[]):Map<string,{previous?:string;next?:string}>{
 const result=new Map<string,{previous?:string;next?:string}>(),last=new Map<string,string>();
 for(const note of notes){
  const key=JSON.stringify([note.folderId??"all",Boolean(note.pinned)]);
  const previous=last.get(key);
  result.set(note.id,{previous,next:undefined});
  if(previous!==undefined)result.get(previous)!.next=note.id;
  last.set(key,note.id);
 }
 return result;
}

/** Move one saved note without affecting native ad slots or binary files. */
/** A group operation must not silently move a subset of a stale selection. */
function validReorderSelection(notes:readonly Note[],ids:readonly string[]):boolean{
 if(!ids.length||new Set(ids).size!==ids.length)return false;
 const live=new Set(notes.map(note=>note.id));
 // Array.every skips holes: a sparse selection must not move only its
 // surviving IDs. The snapshot has an explicit undefined for each hole.
 return live.size===notes.length&&Array.from(ids).every(id=>live.has(id));
}

export function moveNoteBefore(sourceId:string,targetId:string):boolean{
 ensureReadyForMutation();
 if(!validReorderSelection(state.notes,[sourceId,targetId]))return false;
 const ordered=sortNotes(state.notes,state.sort);
 const from=ordered.findIndex(x=>x.id===sourceId),to=ordered.findIndex(x=>x.id===targetId);
 if(from<0||to<0)return false;
 if(Boolean(ordered[from].pinned)!==Boolean(ordered[to].pinned)||
    (ordered[from].folderId??"all")!==(ordered[to].folderId??"all"))return false;
 // Preserve every slot of other folders and pin groups, exactly as the
 // multi-note reorder commands do. A drop before the current successor
 // changes nothing and must not switch sorting or consume a storage write.
 const group=ordered.filter(n=>(n.folderId??"all")===(ordered[from].folderId??"all")&&Boolean(n.pinned)===Boolean(ordered[from].pinned));
 const source=group.findIndex(n=>n.id===sourceId),target=group.findIndex(n=>n.id===targetId);
 if(source+1===target)return false;
 const groupIds=new Set(group.map(n=>n.id));
 const slots=ordered.flatMap((n,i)=>groupIds.has(n.id)?[i]:[]);
 const [moving]=group.splice(source,1);
 group.splice(group.findIndex(n=>n.id===targetId),0,moving);
 slots.forEach((slot,i)=>{ordered[slot]=group[i];});
 const ranks=new Map(ordered.map((note,k)=>[note.id,k]));
 const next=state.notes.map(note=>({...note,manualOrder:ranks.get(note.id)}));
 persistManualOrder(next);
 commit({notes:next,sort:"manual",status:"ready",error:null});
 return true;
}
/** Place a selection at an exact position in its own group using one durable write. */
export function moveSelectedNotesToPosition(ids:readonly string[],position:number,expectedGroup:readonly string[],folder:string,pinned:boolean):boolean{
 ensureReadyForMutation();
 const ordered=reorderCardsAtPosition(sortNotes(state.notes,state.sort),ids,position,expectedGroup,{folder,pinned});
 if(!ordered)return false;
 const ranks=new Map(ordered.map((note,index)=>[note.id,index]));
 const next=state.notes.map(note=>({...note,manualOrder:ranks.get(note.id)}));
 persistManualOrder(next);
 commit({notes:next,sort:"manual",hydrated:true,status:"ready",error:null});
 return true;
}
/** Move selected notes one position, keeping order inside each folder/pin
 * group and preserving the content and attachments. One durable write.
 * A legacy missing folderId means the same root as the explicit "all". */
export function moveSelectedNotesByOne(noteIds:readonly string[],direction:"up"|"down"):number{
 ensureReadyForMutation();
 if(direction!=="up"&&direction!=="down")return 0;
 if(!validReorderSelection(state.notes,noteIds))return 0;
 const ids=new Set(noteIds);
 const sorted=sortNotes(state.notes,state.sort);
 const groups=new Map<string,{notes:Note[];slots:number[]}>();
 sorted.forEach((note,slot)=>{
  const key=JSON.stringify([note.folderId??"all",Boolean(note.pinned)]);
  const group=groups.get(key)??{notes:[],slots:[]};
  group.notes.push(note);group.slots.push(slot);
  groups.set(key,group);
 });
 let moved=0;
 const ranks=new Map<string,number>();
 for(const {notes:group,slots} of groups.values()){
  if(direction==="up"){
   for(let i=1;i<group.length;i++){
    if(ids.has(group[i].id)&&!ids.has(group[i-1].id)){
     [group[i-1],group[i]]=[group[i],group[i-1]];
     moved++;
    }
   }
  }else{
   for(let i=group.length-2;i>=0;i--){
    if(ids.has(group[i].id)&&!ids.has(group[i+1].id)){
     [group[i],group[i+1]]=[group[i+1],group[i]];
     moved++;
    }
   }
  }
  group.forEach((note,index)=>ranks.set(note.id,slots[index]));
 }
 if(!moved)return 0;
 const next=state.notes.map(note=>({...note,manualOrder:ranks.get(note.id)}));
 persistManualOrder(next);
 commit({notes:next,sort:"manual",hydrated:true,status:"ready",error:null});
 return moved;
}

/** Move a multi-selection to the start or end of its OWN folder and pin
 * group. One write, no modifications to note content or attachment references.
 * This also works when the user was previously sorting by date or alphabet. */
export function moveSelectedNotesToEdge(noteIds:readonly string[],edge:"top"|"bottom"):number{
 ensureReadyForMutation();
 if(edge!=="top"&&edge!=="bottom")return 0;
 if(!validReorderSelection(state.notes,noteIds))return 0;
 const ids=new Set(noteIds);
 const sorted=sortNotes(state.notes,state.sort);
 const groups=new Map<string,{notes:Note[];slots:number[]}>();
 sorted.forEach((note,slot)=>{
  const key=JSON.stringify([note.folderId??"all",Boolean(note.pinned)]);
  const group=groups.get(key)??{notes:[],slots:[]};
  group.notes.push(note);group.slots.push(slot);
  groups.set(key,group);
 });
 const ranks=new Map<string,number>();
 let changed=0;
 for(const {notes:group,slots} of groups.values()){
  const selected=group.filter(note=>ids.has(note.id));
  const rest=group.filter(note=>!ids.has(note.id));
  const ordered=edge==="top"?[...selected,...rest]:[...rest,...selected];
  for(let i=0;i<ordered.length;i++)if(ordered[i]!==group[i])changed++;
  ordered.forEach((note,index)=>ranks.set(note.id,slots[index]));
 }
 if(!changed)return 0;
 const next=state.notes.map(note=>({...note,manualOrder:ranks.get(note.id)}));
 persistManualOrder(next);
 commit({notes:next,sort:"manual",hydrated:true,status:"ready",error:null});
 return changed;
}

/**
 * Explicit conflict recovery when another tab or restore changed the database.
 * Keep the external version unchanged and save the current unsaved editor draft
 * under a new identity. Never silently replace/merge a remote note.
 *
 * Called only on the user's "Save separate copy" action, not on a failed Save.
 * The fresh read is validated before a single durable write is attempted.
 */
export function saveDraftAfterExternalChange(originalId:string,draft:Partial<Note>):Note{
 if(!isBrowserStorageAvailable())throw Error("Local notes storage is unavailable");
 if(!originalId||typeof draft.body!=="string"||draft.kind==="pdf")
  throw Error("Невозможно восстановить черновик");
 const fresh=readDatabaseFromStorage();
 const original=fresh.notes.find(n=>n.id===originalId);
 const now=Date.now();
 const saved:Note={
  id:createId(),
  title:(draft.title||original?.title||"Заметка")+" — отдельная копия",
  body:draft.body,
  createdAt:now,updatedAt:now,
  kind:"note",
  folderId:draft.folderId??original?.folderId??"all",
  pinned:false,
  // Partial recovery drafts usually contain only title/body. Preserve
  // reminder and color unless explicitly changed or cleared in the draft.
  reminderAt:validReminderTime("reminderAt" in draft?draft.reminderAt:original?.reminderAt),
  reminderRepeat:validReminderRepeat("reminderRepeat" in draft?draft.reminderRepeat:original?.reminderRepeat),
  cardColor:"cardColor" in draft?draft.cardColor:original?.cardColor,
  // Recover partial paper settings without losing untouched background, ruler or font.
  // This matches the merge semantics already used by updateNote.
  style:draft.style?{...original?.style,...draft.style}:original?.style,
 };
 while(fresh.notes.some(n=>n.id===saved.id))saved.id=createId();
 const next=[saved,...fresh.notes];
 persistNotes(next);
 commit({...fresh,notes:next,hydrated:true,status:"ready",error:null});
 return saved;
}

export function getNote(id: string): Note | undefined {
  ensureReadyForMutation();
  return state.notes.find((note) => note.id === id);
}

export function createNote(partial?: Partial<Note>): Note {
  ensureReadyForMutation();
  const now = Date.now();
  const note: Note = {
    id: partial?.id ?? createId(),
    title: partial?.title ?? "Новая заметка",
    body: partial?.body ?? "",
    createdAt: partial?.createdAt ?? now,
    updatedAt: partial?.updatedAt ?? now,
    pinned: partial?.pinned ?? false,
    reminderAt: validReminderTime(partial?.reminderAt),
    reminderRepeat: validReminderRepeat(partial?.reminderRepeat),
    folderId: partial?.folderId ?? "all",
    cardColor: partial?.cardColor,
    manualOrder: partial?.manualOrder,
    originId: partial?.originId,
    kind: partial?.kind ?? "note",
    pdf: partial?.pdf,
    // Only brand-new text notes inherit yellow paper. Imported/older saved
    // notes are normalized without this default and keep their own backgrounds.
    style: partial?.style ?? (partial?.kind === "pdf" ? undefined : {
      background: NEW_NOTE_YELLOW, color: NEW_NOTE_INK,
    }),

  };
  if(state.notes.some(existing=>existing.id===note.id)){
    throw new Error("Duplicate note ID: existing saved note will not be replaced.");
  }
  const nextNotes = [note, ...state.notes];
  persistNotes(nextNotes);
  commit({ notes: nextNotes, hydrated: true, status: "ready", error: null });
  return note;
}

/** Atomically persist several independent copies. No partial note list can
 * escape if IDs collide or localStorage refuses the write. */
export function createNotesBatch(incoming:readonly Note[]):Note[]{
 ensureReadyForMutation();
 if(!incoming.length||incoming.length>20)throw Error("Можно создать не более 20 копий за одно действие");
 const known=new Set(state.notes.map(item=>item.id));
 for(const note of incoming){
  if(!note||typeof note.id!=="string"||! /^[A-Za-z0-9_-]{1,128}$/.test(note.id)||
      typeof note.title!=="string"||typeof note.body!=="string"||known.has(note.id))
   throw Error("Недопустимая копия или повторяющийся ID заметки");
  known.add(note.id);
 }
 const copies=incoming.map(note=>({...note}));
 const next=[...copies,...state.notes];
 persistNotes(next);
 commit({notes:next,hydrated:true,status:"ready",error:null});
 return copies;
}

/**
 * Builds the next default note title: "New note", "New note 2", "New note 3"…
 * Missing numbers are reused, so deleting "New note 3" frees that slot again.
 * Manually renamed notes simply don't participate in the sequence.
 */
export function nextDefaultNoteTitle(base: string): string {
  ensureReadyForMutation();
  const baseName = base.trim() || "New note";
  const escaped = baseName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`^${escaped}(?:\\s+(\\d+))?$`, "i");

  const used = new Set<number>();
  for (const note of state.notes) {
    const match = pattern.exec(note.title.trim());
    if (!match) continue;
    const num = match[1] ? Number.parseInt(match[1], 10) : 1;
    if (Number.isFinite(num) && num >= 1) used.add(num);
  }

  let next = 1;
  while (used.has(next)) next += 1;
  return next === 1 ? baseName : `${baseName} ${next}`;
}

/** Fields whose change means the note content was actually modified. */
const CONTENT_FIELDS = ["title", "body", "pdf", "style", "reminderAt", "reminderRepeat"] as const;

function touchesContent(note: Note, patch: Partial<Note>): boolean {
  return CONTENT_FIELDS.some((field) => {
    if (!(field in patch)) return false;
    const next = patch[field];
    // Clearing a saved reminder is a real edit, not a no-op.
    if (field === "reminderAt" || field === "reminderRepeat") return next !== note[field];
    if (next === undefined) return false;
    if (field === "style" || field === "pdf") {
      return JSON.stringify({ ...(note[field] as object), ...(next as object) }) !== JSON.stringify(note[field] ?? {});
    }
    return next !== note[field];
  });
}

/**
 * Reclaim binary files only after the new note body has been durably stored.
 * A second live-reference check protects files still shared by copied notes.
 * Cleanup failures are logged, never converted into false "Save failed" UI.
 */
async function reclaimDetachedAttachments(previousBody:string):Promise<void>{
  if(!previousBody)return;
  try{
    const [{audioIdsInHtml,deleteAudioFile},{imageIdsInHtml,deleteImageFile}]=await Promise.all([
      import("./audio-files"),import("./image-files"),
    ]);
    const usedAudio=new Set(state.notes.flatMap(note=>audioIdsInHtml(note.body)));
    const usedImages=new Set(state.notes.flatMap(note=>imageIdsInHtml(note.body)));
    const staleAudio=[...new Set(audioIdsInHtml(previousBody))].filter(id=>!usedAudio.has(id));
    const staleImages=[...new Set(imageIdsInHtml(previousBody))].filter(id=>!usedImages.has(id));
    // Another tab or restore may have changed stored note references.
    // Prefer an orphan to permanently deleting a still-referenced blob.
    if(!isBrowserStorageAvailable()||
       window.localStorage.getItem(NOTES_KEY)!==lastStoredNotesRaw)return;
    // Recheck once against the latest state; it may have changed while
    // IndexedDB was opening (e.g. a copied note restored a reference).
    const latestAudio=new Set(state.notes.flatMap(note=>audioIdsInHtml(note.body)));
    const latestImages=new Set(state.notes.flatMap(note=>imageIdsInHtml(note.body)));
    const results=await Promise.allSettled([
      ...staleAudio.filter(id=>!latestAudio.has(id)).map(id=>deleteAudioFile(id)),
      ...staleImages.filter(id=>!latestImages.has(id)).map(id=>deleteImageFile(id)),
    ]);
    for(const result of results)if(result.status==="rejected")
      console.error("Unable to reclaim unused note attachment",result.reason);
  }catch(error){console.error("Unused attachment cleanup failed",error);}
}

export function updateNote(id: string, patch: Partial<Note>) {
  ensureReadyForMutation();
  const oldBody=state.notes.find(note=>note.id===id)?.body;
  let changed = false;
  const nextNotes = state.notes.map((note) => {
    if (note.id !== id) return note;
    changed = true;
    // The modification timestamp only moves when real content changed.
    const contentChanged = touchesContent(note, patch);
    const candidate:Note={
      ...note,
      ...patch,
      id: note.id,
      createdAt: note.createdAt,
      style: patch.style ? { ...note.style, ...patch.style } : note.style,
      updatedAt: contentChanged ? Math.max(Date.now(),note.updatedAt+1) : note.updatedAt,
    };
    // Saving an unchanged editor draft must not rewrite storage, trigger a
    // backup, or falsely move the note's modification timestamp.
    if(!contentChanged && JSON.stringify(candidate)===JSON.stringify(note))return note;
    return candidate;
  });

  if (!changed) return;
  if(nextNotes.every((note,index)=>note===state.notes[index]))return;
  persistNotes(nextNotes);
  commit({ notes: nextNotes, hydrated: true, status: "ready", error: null });
  if(typeof patch.body==="string"&&oldBody!==undefined&&patch.body!==oldBody){
    void reclaimDetachedAttachments(oldBody);
  }
}

/** Resolve draft placement against the note actually stored now. Keeping
 * an unchanged folder/star in an editor must not undo a later card action.
 * Explicit divergent folder choices or changed content need user review. */
export function resolveEditorPlacement(
 initial:Pick<Note,"id"|"updatedAt"|"folderId"|"pinned">,
 live:Note|undefined,
 draft:{folderId:string;pinned:boolean}
):{folderId:string;pinned:boolean}{
 if(!live||live.id!==initial.id||live.kind==="pdf")
  throw Error("Исходная заметка удалена или заменена. Сохраните черновик отдельной копией.");
 if(live.updatedAt!==initial.updatedAt)
  throw Error("Содержимое заметки изменилось. Сохраните черновик отдельной копией.");
 const originalFolder=initial.folderId??"all",currentFolder=live.folderId??"all";
 if(draft.folderId!==originalFolder&&currentFolder!==originalFolder&&draft.folderId!==currentFolder)
  throw Error("Папка заметки уже изменена. Сохраните черновик отдельной копией.");
 return {
  folderId:draft.folderId===originalFolder?currentFolder:draft.folderId,
  pinned:draft.pinned===Boolean(initial.pinned)?Boolean(live.pinned):draft.pinned
 };
}

/** Rename only the title and refuse stale or deleted targets. Undo/Redo
 * uses the same guard and the normal versioned, durable note update. */
export function renameNoteIfTitle(id:string,expected:string,title:string):boolean{
 ensureReadyForMutation();
 const note=state.notes.find(item=>item.id===id);
 if(!note||note.title!==expected)throw Error("Название заметки уже изменено или заметка удалена");
 if(typeof title!=="string"||!title.trim())throw Error("Введите название заметки");
 if(title===expected)return false;
 updateNote(id,{title});
 return true;
}

/**
 * Commit a returned editable .wnote and a safety copy together, or not at all.
 * The earlier multi-write path could leave a backup without a replacement.
 */
export function acceptReturnedNote(originalId:string,receivedId:string,mode:"replace"|"combine",expectedUpdatedAt:number,expectedReceivedUpdatedAt?:number):Note{
  ensureReadyForMutation();
  if(originalId===receivedId||!(mode==="replace"||mode==="combine"))throw Error("Неверный выбор версий");
  const original=state.notes.find(note=>note.id===originalId);
  const received=state.notes.find(note=>note.id===receivedId);
  if(!original||!received||original.kind==="pdf"||received.kind==="pdf")
    throw Error("Для объединения нужны две текстовые заметки");
  const lineage=original.originId??original.id;
  if(received.originId!==lineage&&received.originId!==original.id)
    throw Error("Полученная версия не принадлежит исходной заметке");
  if(original.updatedAt!==expectedUpdatedAt)
    throw Error("Исходная заметка изменилась. Проверьте версии заново");
  if(expectedReceivedUpdatedAt!==undefined&&received.updatedAt!==expectedReceivedUpdatedAt)
    throw Error("Полученная заметка изменилась. Проверьте версии заново");
  const now=Date.now();
  let backupId=createId();
  while(state.notes.some(note=>note.id===backupId))backupId=createId();
  const backup:Note={...original,...replacementBackup(original,backupId),id:backupId,
    createdAt:now,updatedAt:now};
  const changed:Note={...original,updatedAt:Math.max(now,original.updatedAt+1),
    ...(mode==="replace"
      ? {title:received.title.replace(/ — получено$/,""),body:received.body,style:received.style}
      : {body:combineReturnedBodies(original,received)})};
  // Original identity and local reminder preferences remain unchanged.
  // The backup still references the old attachments, so do not delete them.
  const next=[backup,...state.notes.map(note=>note.id===originalId?changed:note)];
  persistNotes(next);
  commit({notes:next,hydrated:true,status:"ready",error:null});
  return backup;
}

/** Reschedule every overdue reminder in the active folder atomically.
 * No other note content or attachment is touched. A failed localStorage write
 * leaves the entire original group intact. */
/** Complete a reminder; recurring dates advance to the next future local
 * appointment. Single reminder dates are cleared. */
export function completeNoteReminder(id:string,now=Date.now()):boolean{
 ensureReadyForMutation();
 const note=state.notes.find(n=>n.id===id);
 if(!note||!Number.isFinite(now)||note.reminderAt===undefined||note.reminderAt>now)return false;
 const nextAt=note.reminderRepeat?nextRecurringReminder(note.reminderAt,note.reminderRepeat,now):undefined;
 const next=state.notes.map(n=>n.id===id?{...n,reminderAt:nextAt,updatedAt:Math.max(now,n.updatedAt+1)}:n);
 persistNotes(next);
 commit({notes:next,hydrated:true,status:"ready",error:null});
 return true;
}

/** Complete due reminders in the selected folder in ONE durable transaction.
 * A recurring reminder advances to its next local calendar occurrence.
 * No other note bodies or attachments are touched on success or failure. */
function reminderInFolderScope(note:Note,folderScope:string|readonly string[]):boolean{
 if(folderScope==="all")return true;
 const folderId=note.folderId??"all";
 return typeof folderScope==="string"?folderId===folderScope:folderScope.includes(folderId);
}
export function completeOverdueReminders(folderId:string|readonly string[],now=Date.now()):number{
 ensureReadyForMutation();
 if(!Number.isFinite(now))return 0;
 let changed=0;
 const next=state.notes.map(note=>{
  if(!reminderInFolderScope(note,folderId)||
    note.reminderAt===undefined||note.reminderAt>now)return note;
  const nextAt=note.reminderRepeat?nextRecurringReminder(note.reminderAt,note.reminderRepeat,now):undefined;
  changed++;
  return {...note,reminderAt:nextAt,updatedAt:Math.max(now,note.updatedAt+1)};
 });
 if(!changed)return 0;
 persistNotes(next);
 commit({notes:next,hydrated:true,status:"ready",error:null});
 return changed;
}

export function snoozeOverdueReminders(folderId:string|readonly string[],newTime:number,now=Date.now()):number{
 ensureReadyForMutation();
 const reminder=validReminderTime(newTime);
 if(reminder===undefined||!Number.isFinite(now)||reminder<=now)return 0;
 let changed=0;
 const next=state.notes.map(note=>{
  if(!reminderInFolderScope(note,folderId)||
     note.reminderAt===undefined||note.reminderAt>now)return note;
  changed++;
  return {...note,reminderAt:reminder,updatedAt:Math.max(now,note.updatedAt+1)};
 });
 if(!changed)return 0;
 persistNotes(next);
 commit({notes:next,hydrated:true,status:"ready",error:null});
 return changed;
}

/** A reminder history entry stores only its schedule, not private note content.
 * Compare both time and recurrence, since a subsequent edit can change either. */
export type ReminderSchedule={at:number|undefined;repeat:ReminderRepeat|undefined};
export type ReminderScheduleChange={id:string;before:ReminderSchedule;after:ReminderSchedule};
const reminderSchedule=(note:Note):ReminderSchedule=>({at:note.reminderAt,repeat:note.reminderRepeat});
const sameReminder=(a:ReminderSchedule,b:ReminderSchedule)=>a.at===b.at&&a.repeat===b.repeat;
export function reminderScheduleChanges(before:readonly Note[],after:readonly Note[]):ReminderScheduleChange[]{
 const previous=new Map(before.map(note=>[note.id,reminderSchedule(note)]));
 return after.flatMap(note=>{
  const old=previous.get(note.id),next=reminderSchedule(note);
  return old&&!sameReminder(old,next)?[{id:note.id,before:old,after:next}]:[];
 });
}
export function reverseReminderScheduleChanges(entries:readonly ReminderScheduleChange[]):ReminderScheduleChange[]{
 return entries.map(({id,before,after})=>({id,before:after,after:before}));
}
/** Restore the whole batch or nothing. Never restore old titles, body,
 * folder, timestamps or attachments. Android scheduling observes the commit. */
export function undoReminderScheduleChanges(entries:readonly ReminderScheduleChange[]):number{
 ensureReadyForMutation();
 if(!entries.length)return 0;
 const valid=(v:ReminderSchedule)=>(v.at===undefined||validReminderTime(v.at)===v.at)&&
  (v.repeat===undefined||validReminderRepeat(v.repeat)===v.repeat);
 const changes=new Map<string,ReminderScheduleChange>();
 for(const entry of entries){
  if(changes.has(entry.id)||!valid(entry.before)||!valid(entry.after)||sameReminder(entry.before,entry.after))
   throw Error("Недопустимая история напоминаний");
  changes.set(entry.id,entry);
 }
 let matched=0;
 const now=Date.now();
 const next=state.notes.map(note=>{
  const entry=changes.get(note.id);
  if(!entry)return note;
  if(!sameReminder(reminderSchedule(note),entry.after))throw Error("Напоминание уже изменено. Отмена не выполнена.");
  matched++;
  return {...note,reminderAt:entry.before.at,reminderRepeat:entry.before.repeat,
   updatedAt:Math.max(now,note.updatedAt+1)};
 });
 if(matched!==changes.size)throw Error("Заметка удалена. Отмена не выполнена.");
 persistNotes(next);
 commit({notes:next,hydrated:true,status:"ready",error:null});
 return matched;
}
/** Apply a bulk reminder action to precisely the schedules visible when
 * the user selected them. Reuse the existing atomic history transaction,
 * including conflict and missing-ID checks. Never restore note content. */
export function changeReminderBatchIfCurrent(
 expected:readonly {id:string;schedule:ReminderSchedule}[],nextAt:number|undefined
):number{
 ensureReadyForMutation();
 if(nextAt!==undefined&&validReminderTime(nextAt)!==nextAt)throw Error("Недопустимая дата напоминания");
 const current=new Map(state.notes.map(note=>[note.id,note]));
 const ids=new Set<string>();
 const entries:ReminderScheduleChange[]=[];
 for(const {id,schedule} of expected){
  const live=current.get(id);
  if(ids.has(id)||!live||!sameReminder(reminderSchedule(live),schedule))
   throw Error("Напоминания уже изменились. Выберите заметки заново.");
  ids.add(id);
  if(schedule.at===undefined||schedule.at===nextAt)continue;
  entries.push({id,before:schedule,after:{at:nextAt,repeat:schedule.repeat}});
 }
 return undoReminderScheduleChanges(reverseReminderScheduleChanges(entries));
}

/** Complete only selected due reminders. Future reminders remain unchanged;
 * recurring ones advance from their own original local appointment. */
export function completeSelectedRemindersIfCurrent(
 expected:readonly {id:string;schedule:ReminderSchedule}[],now=Date.now()
):number{
 ensureReadyForMutation();
 if(!Number.isFinite(now))return 0;
 const current=new Map(state.notes.map(note=>[note.id,note]));
 const ids=new Set<string>(),entries:ReminderScheduleChange[]=[];
 for(const {id,schedule} of expected){
  const live=current.get(id);
  if(ids.has(id)||!live||!sameReminder(reminderSchedule(live),schedule))
   throw Error("Напоминания уже изменились. Выберите заметки заново.");
  ids.add(id);
  if(schedule.at===undefined||validReminderTime(schedule.at)!==schedule.at||schedule.at>now)continue;
  const at=schedule.repeat?nextRecurringReminder(schedule.at,schedule.repeat,now):undefined;
  entries.push({id,before:schedule,after:{at,repeat:schedule.repeat}});
 }
 return undoReminderScheduleChanges(reverseReminderScheduleChanges(entries));
}

/** Change recurrence without altering dates, content or reminders that
 * have no active date. Reject stale selections before any durable write. */
export function changeSelectedReminderRepeatIfCurrent(
 expected:readonly {id:string;schedule:ReminderSchedule}[],repeat:ReminderRepeat|undefined
):number{
 ensureReadyForMutation();
 if(repeat!==undefined&&validReminderRepeat(repeat)!==repeat)throw Error("Недопустимый повтор напоминания");
 const current=new Map(state.notes.map(note=>[note.id,note]));
 const ids=new Set<string>(),entries:ReminderScheduleChange[]=[];
 for(const {id,schedule} of expected){
  const live=current.get(id);
  if(ids.has(id)||!live||!sameReminder(reminderSchedule(live),schedule))
   throw Error("Напоминания уже изменились. Выберите заметки заново.");
  ids.add(id);
  if(schedule.at===undefined||validReminderTime(schedule.at)!==schedule.at||schedule.repeat===repeat)continue;
  entries.push({id,before:schedule,after:{at:schedule.at,repeat}});
 }
 return undoReminderScheduleChanges(reverseReminderScheduleChanges(entries));
}

/** Schedule selected notes in one transaction, including notes that had no
 * reminder. The dialog explicitly chooses the date and repetition; every
 * captured schedule must still match before any write. */
export function setSelectedReminderScheduleIfCurrent(
 expected:readonly {id:string;schedule:ReminderSchedule}[],next:ReminderSchedule,now=Date.now()
):number{
 ensureReadyForMutation();
 if(next.at===undefined||validReminderTime(next.at)!==next.at||!Number.isFinite(now)||next.at<=now)
  throw Error("Укажите будущую дату и время напоминания");
 if(next.repeat!==undefined&&validReminderRepeat(next.repeat)!==next.repeat)
  throw Error("Недопустимый повтор напоминания");
 const current=new Map(state.notes.map(note=>[note.id,note]));
 const ids=new Set<string>(),entries:ReminderScheduleChange[]=[];
 for(const {id,schedule} of expected){
  const live=current.get(id);
  if(ids.has(id)||!live||!sameReminder(reminderSchedule(live),schedule))
   throw Error("Напоминания уже изменились. Выберите заметки заново.");
  ids.add(id);
  if(!sameReminder(schedule,next))entries.push({id,before:schedule,after:{...next}});
 }
 return undoReminderScheduleChanges(reverseReminderScheduleChanges(entries));
}

/** Explicit actions from a reminder card must not overwrite a newer schedule. */
export function changeReminderIfCurrent(id:string,expected:ReminderSchedule,nextAt:number|undefined):boolean{
 ensureReadyForMutation();
 const note=state.notes.find(n=>n.id===id);
 if(!note||!sameReminder(reminderSchedule(note),expected))throw Error("Напоминание уже изменено. Обновите список.");
 if(nextAt!==undefined&&validReminderTime(nextAt)!==nextAt)throw Error("Недопустимая дата напоминания");
 if(note.reminderAt===nextAt)return false;
 updateNote(id,{reminderAt:nextAt});
 return true;
}

/** Never perform only the surviving part of a requested card batch. */
function requireLiveCardIds(noteIds:readonly string[]):Set<string>{
 const ids=new Set(noteIds);
 if(ids.size&&state.notes.filter(note=>ids.has(note.id)).length!==ids.size)
  throw Error("Выбранная заметка удалена. Выберите заметки заново.");
 return ids;
}

/** Pin or unpin the current selection in a single durable write. The
 * note text, original timestamps and all binary attachments remain intact. */
export function setSelectedNotesPinned(noteIds:readonly string[],pinned:boolean):number{
 ensureReadyForMutation();
 const ids=requireLiveCardIds(noteIds);
 if(!ids.size)return 0;
 let changed=0;
 const next=state.notes.map(note=>{
  if(!ids.has(note.id)||Boolean(note.pinned)===pinned)return note;
  changed++;
  return {...note,pinned};
 });
 if(!changed)return 0;
 persistNotes(next);
 commit({notes:next,hydrated:true,status:"ready",error:null});
 return changed;
}

export function togglePin(id: string) {
  ensureReadyForMutation();
  let changed = false;
  const nextNotes = state.notes.map((note) => {
    if (note.id !== id) return note;
    changed = true;
    return { ...note, pinned: !note.pinned };
  });

  if (!changed) return;
  persistNotes(nextNotes);
  commit({ notes: nextNotes, hydrated: true, status: "ready", error: null });
}

export function deleteNote(id: string) {
  ensureReadyForMutation();
  const target = state.notes.find((note) => note.id === id);
  const nextNotes = state.notes.filter((note) => note.id !== id);
  if (nextNotes.length === state.notes.length) return;
  persistNotes(nextNotes);
  commit({ notes: nextNotes, hydrated: true, status: "ready", error: null });
  notePageMemory.forget([id]);
  // Binary cleanup never affects still-referenced files in another note.
  if (target?.kind === "pdf") {
    void import("./pdf-files").then(module=>module.deletePdfFile(id))
      .catch(error=>console.error("Unable to remove PDF",error));
  }
  if(target?.body)void reclaimDetachedAttachments(target.body);
}


/** Delete a selected group in ONE durable storage write. Binary attachments
 * are reclaimed only after the new note list is safely persisted. */
export function deleteSelectedNotes(noteIds:readonly string[]):number{
 ensureReadyForMutation();
 const ids=new Set(noteIds);
 if(!ids.size)return 0;
 const removed=state.notes.filter(note=>ids.has(note.id));
 if(!removed.length)return 0;
 const next=state.notes.filter(note=>!ids.has(note.id));
 persistNotes(next);
 commit({notes:next,hydrated:true,status:"ready",error:null});
 notePageMemory.forget(removed.map(note=>note.id));
 for(const note of removed){
  if(note.kind==="pdf"){
   void import("./pdf-files").then(module=>module.deletePdfFile(note.id))
    .catch(error=>console.error("Unable to remove PDF",error));
  }
  if(note.body)void reclaimDetachedAttachments(note.body);
 }
 return removed.length;
}

/** Single durable write for a multi-selection. If storage rejects the
 * change, none of the selected notes is modified in memory or on screen. */
export function moveSelectedNotesToFolder(noteIds:readonly string[],destinationId:string):number {
 ensureReadyForMutation();
 if(!destinationId||destinationId.length>128||!folderExists(destinationId))return 0;
 const ids=requireLiveCardIds(noteIds);
 if(!ids.size)return 0;
 let changed=0;
 const next=state.notes.map(note=>{
  if(!ids.has(note.id)||(note.folderId??"all")===destinationId)return note;
  changed++;
  return {...note,folderId:destinationId};
 });
 if(!changed)return 0;
 persistNotes(next);
 commit({notes:next,hydrated:true,status:"ready",error:null});
 return changed;
}
/** Persist card colours for the entire selection atomically. The inner paper,
 * timestamps and binary attachments are never modified. */
export function setSelectedNotesCardColor(noteIds:readonly string[],color:string|undefined):number {
 ensureReadyForMutation();
 if(color!==undefined&&!/^#[0-9a-f]{6}$/i.test(color))return 0;
 const ids=requireLiveCardIds(noteIds);
 if(!ids.size)return 0;
 let changed=0;
 const next=state.notes.map(note=>{
  if(!ids.has(note.id)||note.cardColor===color)return note;
  changed++;
  return {...note,cardColor:color};
 });
 if(!changed)return 0;
 persistNotes(next);
 commit({notes:next,hydrated:true,status:"ready",error:null});
 return changed;
}

/** A reversible card action contains only the changed field, not an old
 * full note snapshot. Undo must preserve subsequent text and attachments. */
export type NoteCardField="pinned"|"cardColor"|"folderId";
type CardValue=string|boolean|undefined;
export type NoteCardChange={id:string;before:CardValue;after:CardValue};
export function noteCardFieldValue(note:Note,field:NoteCardField):CardValue{
 if(field==="pinned")return Boolean(note.pinned);
 if(field==="folderId")return note.folderId??"all";
 return note.cardColor;
}
export function noteCardUndoEntries(notes:readonly Note[],field:NoteCardField,after:CardValue):NoteCardChange[]{
 return notes.flatMap(note=>{
  const before=noteCardFieldValue(note,field);
  return before===after?[]:[{id:note.id,before,after}];
 });
}
/** Verify the exact selection from a dialog before performing a batch.
 * Changes to the body, title or other unrelated fields are allowed. */
export function assertNoteCardSelection(field:NoteCardField,expected:readonly {id:string;value:CardValue}[]):void{
 ensureReadyForMutation();
 const current=new Map(state.notes.map(note=>[note.id,note]));
 if(!expected.length||new Set(expected.map(entry=>entry.id)).size!==expected.length||
    expected.some(entry=>{const note=current.get(entry.id);return !note||noteCardFieldValue(note,field)!==entry.value;}))
  throw Error("Выбранные заметки уже изменились. Выберите их заново.");
}
/** Reverse a completed card action for Redo, retaining individual values. */
export function reverseNoteCardChanges(entries:readonly NoteCardChange[]):NoteCardChange[]{
 return entries.map(({id,before,after})=>({id,before:after,after:before}));
}
/** All-or-nothing Undo for one previously committed card operation.
 * Reject stale/deleted notes or folders, never restore their full contents. */
export function undoNoteCardChanges(field:NoteCardField,entries:readonly NoteCardChange[]):number{
 ensureReadyForMutation();
 if(!["pinned","cardColor","folderId"].includes(field)||!entries.length)return 0;
 const valid=(value:CardValue)=>field==="pinned"?typeof value==="boolean":
  field==="folderId"?typeof value==="string"&&value.length<=128&&folderExists(value):
  value===undefined||typeof value==="string"&&/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value);
 const changes=new Map<string,NoteCardChange>();
 for(const entry of entries){
  if(changes.has(entry.id)||entry.before===entry.after||!valid(entry.before)||!valid(entry.after))
   throw Error("Отмена недоступна: папка или параметры изменились");
  changes.set(entry.id,entry);
 }
 let matched=0;
 const next=state.notes.map(note=>{
  const entry=changes.get(note.id);
  if(!entry)return note;
  if(noteCardFieldValue(note,field)!==entry.after)throw Error("Заметка уже изменена. Отмена не выполнена.");
  matched++;
  if(field==="pinned")return {...note,pinned:entry.before as boolean};
  if(field==="folderId")return {...note,folderId:entry.before as string};
  return {...note,cardColor:entry.before as string|undefined};
 });
 if(matched!==changes.size)throw Error("Заметка удалена. Отмена не выполнена.");
 persistNotes(next);
 commit({notes:next,hydrated:true,status:"ready",error:null});
 return matched;
}

/** Move the notes out of a folder BEFORE its tab is removed. */
export function moveNotesToFolder(sourceId: string, destinationId = "all") {
  ensureReadyForMutation();
  if (sourceId === destinationId || !folderExists(destinationId)) return;
  const nextNotes = state.notes.map((note) =>
    note.folderId === sourceId ? { ...note, folderId: destinationId } : note,
  );
  if (nextNotes.every((note, index) => note === state.notes[index])) return;
  persistNotes(nextNotes);
  commit({ notes: nextNotes, hydrated: true, status: "ready", error: null });
}

export async function clearAll(): Promise<void> {
  ensureReadyForMutation();
  const before = state.notes;
  const pdfIds = before.filter((note) => note.kind === "pdf").map((note) => note.id);
  const [{ deletePdfFile }, { audioIdsInHtml, deleteAudioFile }, { imageIdsInHtml,deleteImageFile }] = await Promise.all([
    import("./pdf-files"), import("./audio-files"), import("./image-files"),
  ]);
  // A save/import may complete while loading the binary stores. Do not
  // delete a newer list using an older snapshot of attachment identities.
  ensureReadyForMutation();
  if(state.notes!==before)throw Error("Заметки изменились. Подтвердите очистку заново.");
  // Save the empty list before removing binary attachments: failed writes leave
  // existing notes and their files intact. Await cleanup before reporting success.
  persistNotes([]);
  commit({ notes: [], hydrated: true, status: "ready", error: null });
  notePageMemory.forget();
  const audioIds = [...new Set(before.flatMap((note) => audioIdsInHtml(note.body)))];
  const imageIds = [...new Set(before.flatMap(note=>imageIdsInHtml(note.body)))];
  const results = await Promise.allSettled([
    ...pdfIds.map((id) => deletePdfFile(id)),
    ...audioIds.map((id) => deleteAudioFile(id)),
    ...imageIds.map(id=>deleteImageFile(id)),
  ]);
  const failed = results.filter((result) => result.status === "rejected");
  if (failed.length > 0) {
    console.error("Some local attachments could not be deleted", failed);
    throw new Error("Заметки удалены, но некоторые вложения удалить не удалось. Очистите данные приложения в настройках Android, чтобы удалить оставшиеся файлы.");
  }
}

export function exportNotes(): string {
  ensureReadyForMutation();
  return JSON.stringify(
    {
      version: 1,
      exportedAt: Date.now(),
      notes: state.notes,
    },
    null,
    2,
  );
}

/** Non-destructive restore: existing notes always win on ID collisions. */
export function importBackupNotes(imported: Note[]): number {
  ensureReadyForMutation();
  if (!Array.isArray(imported) || imported.length > 10000) throw new Error("Invalid notes archive");
  const ids = new Set(state.notes.map((note) => note.id));
  const additions: Note[] = [];
  for (const item of imported) {
    if (!isRecord(item) || typeof item.id !== "string" ||
        !/^[\w-]{1,128}$/.test(item.id) ||
        typeof item.body !== "string" || typeof item.title !== "string") {
      throw new Error("Corrupted note in backup");
    }
    const normalized = normalizeNote(item);
    if (!normalized) throw new Error("Corrupted note in backup");
    if (!ids.has(normalized.id)) {
      additions.push(normalized);
      ids.add(normalized.id);
    }
  }
  if (!additions.length) return 0;
  const next = [...additions, ...state.notes];
  persistNotes(next);
  commit({ notes: next, hydrated: true, status: "ready", error: null });
  return additions.length;
}

/** Read-only snapshot for Android alarm reconstruction after launch. */
export function getAllSavedNotes():readonly Note[]{return state.hydrated&&state.status==="ready"?state.notes:[];}
