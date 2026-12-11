import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownAZ,
  X,
  CalendarClock,
  ChevronDown,
  CalendarPlus,
  FolderPlus,
  LayoutGrid,
  List,
  MoreVertical,
  FileType2,
  Pencil,
  Copy,
  Palette,
  FolderInput,
  Share2,
  Download,
  MoreHorizontal,
  FileInput,
  Plus,
  ListChecks,
  Search,
  PanelLeft,
  Table2,
  Trash2,
} from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { useLongPress } from "@/hooks/use-long-press";
import { BottomNav } from "@/components/BottomNav";
import { NoteCard } from "@/components/NoteCard";
import { NativeAdCard } from "@/components/NativeAdCard";
import { setNativeAdDialogBlocked } from "@/lib/native-ad-ui";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {Sheet,SheetContent,SheetHeader,SheetTitle} from "@/components/ui/sheet";
import {noteCountsByFolder} from "@/lib/folder-tree-counts";
import {folderNavigationRows,folderDisplayPath,folderNavigationQuery,parentFolderMoves,expandFolderBranch,revealFolderPath,collapseFolderBranch,readDrawerCollapsed,saveDrawerCollapsed,drawerFolderFocusTarget,drawerFolderHorizontalAction,folderParentPickerRows,drawerFolderBreadcrumbs} from "@/lib/folder-navigation";
import {folderPageForResize,folderPageForNote,selectFolderPage,invertFolderPageSelection,folderSelectionSummary,retainFolderResultSelection,selectedFolderPages,paginateFolderNotes,readFolderNotePageSize,saveFolderNotePageSize,readRememberedFolderPage,rememberFolderPage,forgetFolderPage,clampRememberedFolderPage,FOLDER_NOTE_PAGE_SIZES,folderPageKeyboardTarget,exactFolderPageNumber,selectedFolderReorderAnchor,folderPageShortcuts,type FolderNotePageSize} from "@/lib/folder-note-pages";
import {normalizedCardColor,commonCardColor} from "@/lib/note-appearance";
import {noteCardColors} from "@/lib/note-caret-color";
import {
  addFolder,
  deleteFolder,
  isSystemFolder,
  renameFolder,
  setActiveFolder,
  useActiveFolder,
  useFolders,
  folderExists,
  type Folder,
  descendantFolderIds,
  folderParent,
  folderAncestors,
} from "@/lib/folders-store";
import {
  createNote,
  createNotesBatch,
  getNote,
  moveNotesToFolder,
  moveSelectedNotesToFolder,
  setSelectedNotesCardColor,
  deleteNote,
  deleteSelectedNotes,
  updateNote,
  renameNoteIfTitle,
  snoozeOverdueReminders,
  completeNoteReminder,
  acceptReturnedNote,
  completeOverdueReminders,
  getAllSavedNotes,
  sortNotes,
  reminderScheduleChanges,
  reverseReminderScheduleChanges,
  undoReminderScheduleChanges,
  changeReminderIfCurrent,
  changeReminderBatchIfCurrent,
  completeSelectedRemindersIfCurrent,
  changeSelectedReminderRepeatIfCurrent,
  setSelectedReminderScheduleIfCurrent,
  type ReminderSchedule,
  setSelectedNotesPinned,
  noteCardUndoEntries,
  noteCardFieldValue,
  assertNoteCardSelection,
  undoNoteCardChanges,
  reverseNoteCardChanges,
  captureNoteOrder,
  restoreNoteOrder,
  noteOrderNeighborIndex,
  type NoteOrderSnapshot,
  type NoteCardChange,
  type NoteCardField,
  setSortIfCurrent,
  setView,
  useHydrated,
  useNotes,
  useNotesDatabaseError,
  useNotesDatabaseStatus,
  useSort,
  useView,
  moveNoteBefore,
  moveSelectedNotesToEdge,
  moveSelectedNotesByOne,
  moveSelectedNotesToPosition,
  type Note,
  type SortMode,
  type ViewMode,
} from "@/lib/notes-store";
import { useT } from "@/lib/i18n";
import { pickPdfFile, savePdfFile } from "@/lib/pdf-files";
import { toast } from "sonner";
import {inspectWaveFile,receiveWaveNote,shareWaveNote,shareWaveNotes,inspectWaveNotesBundle,receiveWaveNotesBundle,filterWaveBundleEntries,waveBundleSelectionSummary,invertWaveBundleSelection,stageWaveAttachment,type WaveBundleFilter,type WaveBundleEntry} from "@/lib/note-transfer";
import {rewriteNoteAttachmentIds} from "@/lib/note-attachment-refs";
import {copyPdfMetadata,copyTitleWithSuffix,noteCopySourceMatches,independentCopyFields,validNoteCopyBatch,reserveNoteCopyTitle,noteCopySelectionMatches,NoteCopyOperation} from "@/lib/note-copy";
import {NoteListHistory,noteHistoryShortcut,validateReorderCards,selectedReorderGroup,type NoteListAction} from "@/lib/note-list-history";
import {findReturnedOriginal,returnedNoteComparison,returnedNoteCandidates,returnedLocalPreview,returnedMetadataDifferences,returnedVisibleDifference,returnedTailDifference} from "@/lib/wave-note-conflicts";
import {noteMatchesSearch,parseNoteQuery,type NoteSearchFilter} from "@/lib/note-search";
import {shareNoteExport,shareNoteExportBundle,type NoteExportFormat} from "@/lib/note-export";
import {snoozeReminderTime,reminderLabel,parseReminderInput,toReminderInput,type ReminderSnooze,type ReminderRepeat} from "@/lib/note-reminders";
import {reminderHomePreview} from "@/lib/reminder-dashboard";
import {reminderScheduleSummary,requestNativeReminderPermission} from "@/lib/native-reminders";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Wave Notes — Notes and PDFs" },
      { name: "description", content: "Organize notes and PDFs in Wave Notes, your offline notebook." },
      { property: "og:title", content: "Wave Notes — Notes and PDFs" },
      { property: "og:description", content: "Organize notes and PDFs in Wave Notes, your offline notebook." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

type FolderDialogState = {
  mode: "add" | "rename";
  id?: string;
  value: string;
  parentId?: string;
} | null;

function Index() {
  const notes = useNotes();
  const hydrated = useHydrated();
  const status = useNotesDatabaseStatus();
  const databaseError = useNotesDatabaseError();
  const view = useView();
  const sort = useSort();
  const folders = useFolders();
  const activeFolder = useActiveFolder();
  const navigate = useNavigate();
  const t = useT();

  const [menuOpen, setMenuOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [renameValue, setRenameValue] = useState<string | null>(null);
  const renameTarget=useRef<{id:string;title:string}|null>(null);
  const listHistory=useRef(new NoteListHistory()).current;
  const [,setHistoryVersion]=useState(0);
  const [blockedHistory,setBlockedHistory]=useState<{redo:boolean;revision:number}|null>(null);
  useEffect(()=>()=>listHistory.clear(),[listHistory]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [colorDialog,setColorDialog]=useState(false);
  const [positionTarget,setPositionTarget]=useState<{ids:string[];group:string[];max:number;folder:string;sort:SortMode;groupFolder:string;pinned:boolean}|null>(null);
  const [positionDraft,setPositionDraft]=useState("");
  const [customCardColor,setCustomCardColor]=useState("#FDE68A");
  const colorTarget=useRef<{id:string;value:string|boolean|undefined}[]>([]);
  const [moveDialog,setMoveDialog]=useState(false);
  const [reminderTarget,setReminderTarget]=useState<{id:string;schedule:ReminderSchedule}[]|null>(null);
  const [reminderDate,setReminderDate]=useState("");
  const [reminderRepeat,setReminderRepeat]=useState<ReminderRepeat|undefined>(undefined);
  const [copyTarget,setCopyTarget]=useState<Note[]|null>(null);
  const [copySearch,setCopySearch]=useState("");
  const [copyCount,setCopyCount]=useState<1|2|3>(1);
  const [moveSearch,setMoveSearch]=useState("");
  const moveTarget=useRef<{id:string;value:string}[]>([]);
  const [drawerQuery,setDrawerQuery]=useState("");
  const [drawerCollapsed,setDrawerCollapsed]=useState<Set<string>>(readDrawerCollapsed);
  useEffect(()=>{saveDrawerCollapsed(drawerCollapsed);},[drawerCollapsed]);
  const [exportDialog,setExportDialog]=useState(false);
  const [searchOpen,setSearchOpen]=useState(false);
  const [searchTerm,setSearchTerm]=useState("");
  const [searchAllFolders,setSearchAllFolders]=useState(false);
  const [searchFilter,setSearchFilter]=useState<NoteSearchFilter>("all");
  // Folder pages only affect the visible slice. All selected notes, search
  // results and saved media remain untouched when browsing pages.
  const [folderPageSize,setFolderPageSize]=useState<FolderNotePageSize>(readFolderNotePageSize);
  const [folderPage,setFolderPage]=useState(()=>readRememberedFolderPage(activeFolder,sort,readFolderNotePageSize()));
  const notesViewportRef=useRef<HTMLElement|null>(null);
  // A successful single-card reorder may cross a folder-page boundary.
  // Resolve its destination only after the store publishes the new order.
  const movedCardPageRef=useRef<{id:string;folder:string}|null>(null);
  // Returning from the editor and switching folders restores only the page
  // number, never a stale slice or saved note data.
  const pageScopeRef=useRef({activeFolder,sort,searchOpen});
  useEffect(()=>{
    const old=pageScopeRef.current;
    pageScopeRef.current={activeFolder,sort,searchOpen};
    // Resizing a page is handled by the anchor-preserving size control.
    // Only a different browsing/search scope should reset its position.
    if(old.activeFolder===activeFolder&&old.sort===sort&&old.searchOpen===searchOpen)return;
    setFolderPage(searchOpen?1:readRememberedFolderPage(activeFolder,sort,folderPageSize));
  },[activeFolder,sort,folderPageSize,searchOpen]);
  useEffect(()=>{if(searchOpen)setFolderPage(1);},[searchTerm,searchFilter,searchAllFolders,searchOpen]);
  // Refresh due-state while the list stays open; no polling or network traffic.
  const [reminderMinute,setReminderMinute]=useState(()=>Math.floor(Date.now()/60000));
  useEffect(()=>{
    const timer=window.setInterval(()=>{
      const minute=Math.floor(Date.now()/60000);
      setReminderMinute(last=>last===minute?last:minute);
    },30000);
    return ()=>window.clearInterval(timer);
  },[]);
  const [copyBusy,setCopyBusy]=useState(false);
  const copyLock=useRef(false);
  const copyOperation=useRef<NoteCopyOperation|null>(null);
  const [copyProgress,setCopyProgress]=useState({done:0,total:0,cancelling:false});
  const [transferBusy,setTransferBusy]=useState(false);
  const shareOperation=useRef<NoteCopyOperation|null>(null);
  const [shareProgress,setShareProgress]=useState<{done:number;total:number;handoff:boolean;cancelling:boolean}|null>(null);
  const transferLock=useRef(false);
  const previewOperation=useRef<NoteCopyOperation|null>(null);
  const [previewProgress,setPreviewProgress]=useState<{done:number;total:number;cancelling:boolean}|null>(null);
  const importOperation=useRef<NoteCopyOperation|null>(null);
  const [importProgress,setImportProgress]=useState<{done:number;total:number;cancelling:boolean}|null>(null);
  const beginImport=(total:number)=>{
    const operation=new NoteCopyOperation();
    importOperation.current=operation;
    setImportProgress({done:0,total,cancelling:false});
    return {operation,control:{
      checkpoint:()=>operation.checkpoint(),
      onProgress:(done:number,total:number)=>setImportProgress(previous=>previous?{...previous,done,total}:previous)
    }};
  };
  const endImport=()=>{importOperation.current=null;setImportProgress(null);};
  const cancelImport=()=>{
    if(importOperation.current?.cancel())setImportProgress(previous=>previous?{...previous,cancelling:true}:previous);
  };
  const [receiveFolder,setReceiveFolder]=useState("all");
  const [bundleSelection,setBundleSelection]=useState<Set<number>>(new Set());
  const [bundleQuery,setBundleQuery]=useState("");
  const [bundleFilter,setBundleFilter]=useState<WaveBundleFilter>("all");
  const [returnTarget,setReturnTarget]=useState("");
  const [incomingWave,setIncomingWave]=useState<{file:File;title:string;originId:string;kind:"note"|"pdf";preview:string;comparisonText:string;comparisonTail:string;comparisonFullText?:string;visibleLength:number;audioCount:number;imageCount:number;modifiedAt:number|null;paperStyle?:Note["style"]}|null>(null);
  const [incomingBundle,setIncomingBundle]=useState<{file:File;titles:string[];originIds:string[];entries:WaveBundleEntry[]}|null>(null);
  const [folderDialog, setFolderDialog] = useState<FolderDialogState>(null);
  const [folderParentSearch,setFolderParentSearch]=useState("");
  const [drawerOpen,setDrawerOpen]=useState(false);
  const drawerFolderButtons=useRef(new Map<string,HTMLButtonElement>());
  const scrollDrawerToActive=useRef(false);
  const revealDrawerActive=()=>{
    scrollDrawerToActive.current=true;
    setDrawerCollapsed(current=>revealFolderPath(folders,current,activeFolder));
  };
  useEffect(()=>{
    if(drawerOpen)scrollDrawerToActive.current=true;
  },[drawerOpen,activeFolder]);
  // Reopen the active folder's parent chain when the drawer is opened. The
  // user's other collapse choices are retained for a compact navigator.
  useEffect(()=>{
    if(!drawerOpen)return;
    const ancestorIds=new Set(folderAncestors(folders,activeFolder).slice(0,-1).map(f=>f.id));
    if(!ancestorIds.size)return;
    setDrawerCollapsed(current=>{
      if(![...ancestorIds].some(id=>current.has(id)))return current;
      const next=new Set(current);
      for(const id of ancestorIds)next.delete(id);
      return next;
    });
  },[drawerOpen,activeFolder,folders]);
  // The menu floats above the list without moving folders or ads.
  // Google renders native ads above WebView; temporarily hide that overlay
  // while the popup is open so the popup remains readable and clickable.
  useEffect(() => {
    setNativeAdDialogBlocked(drawerOpen || menuOpen || renameValue !== null || confirmDelete || Boolean(folderDialog) || exportDialog || Boolean(incomingWave) || Boolean(incomingBundle) || colorDialog || Boolean(positionTarget) || moveDialog || Boolean(reminderTarget) || Boolean(copyTarget) || copyBusy || Boolean(previewProgress));
    return () => setNativeAdDialogBlocked(false);
  }, [drawerOpen,menuOpen, renameValue, confirmDelete, folderDialog, exportDialog, incomingWave, incomingBundle, colorDialog, positionTarget, moveDialog, reminderTarget, copyTarget, copyBusy, previewProgress]);

  // Selection is scoped to the folder being viewed and to notes that still exist.
  useEffect(() => setSelected(new Set()), [activeFolder]);
  useEffect(() => {
    setSelected((cur) => {
      const ids = new Set(notes.map((n) => n.id));
      const next = new Set([...cur].filter((id) => ids.has(id)));
      return next.size === cur.size ? cur : next;
    });
  }, [notes]);

  const toggleSelected = (id: string) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const openNote = (note: Note) =>
    note.kind === "pdf"
      ? navigate({ to: "/pdf/$id", params: { id: note.id } })
      : navigate({ to: "/editor/$id", params: { id: note.id }, search: { folder: undefined } });

  const selectedNotes = notes.filter((n) => selected.has(n.id));
  // Retain only small field snapshots for Undo, never a previous note body.
  const refreshHistory=()=>{setBlockedHistory(null);setHistoryVersion(v=>v+1);};
  const showHistoryToast=(message:string,redo=false)=>{
    const revision=listHistory.revision;
    toast.success(message,{action:{label:redo?"Повторить":"Отменить",onClick:()=>{
      runListHistory(redo,revision);
    }}});
  };
  const runListHistory=(redo:boolean,expectedRevision?:number)=>{
    if(copyLock.current||transferLock.current||status!=="ready")return;
    const revision=listHistory.revision;
    try{
      if(!listHistory.step(redo,expectedRevision))return;
      refreshHistory();
      showHistoryToast(redo?"Изменение повторено":"Изменение отменено",!redo);
    }catch(error){
      setBlockedHistory({redo,revision});
      toast.error(error instanceof Error?error.message:"Не удалось изменить заметки");
    }
  };
  // Hardware keyboard shortcuts are scoped to the list, not to text fields
  // or open dialogs. Use a fresh handler each render, with cleanup.
  useEffect(()=>{
    const onKeyDown=(event:KeyboardEvent)=>{
      if(status!=="ready"||copyLock.current||transferLock.current||drawerOpen||menuOpen||renameValue!==null||
         confirmDelete||folderDialog||exportDialog||incomingWave||incomingBundle||colorDialog||positionTarget||moveDialog||reminderTarget||copyTarget)return;
      const target=event.target;
      if(target instanceof Element&&target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="dialog"],[role="menu"],[role="textbox"]'))return;
      const command=noteHistoryShortcut(event);
      if(!command||(command==="redo"?!listHistory.redoLabel:!listHistory.undoLabel))return;
      event.preventDefault();
      runListHistory(command==="redo");
    };
    window.addEventListener("keydown",onKeyDown);
    return ()=>window.removeEventListener("keydown",onKeyDown);
  });
  const recordListAction=(action:NoteListAction,message:string)=>{
    listHistory.record(action);refreshHistory();showHistoryToast(message);
  };
  const showCardHistory=(message:string,field:NoteCardField,entries:NoteCardChange[])=>{
    if(!entries.length)return;
    recordListAction({label:field==="pinned"?"Закрепление":field==="folderId"?"Перемещение в папку":"Цвет карточек",
      undo:()=>undoNoteCardChanges(field,entries),
      redo:()=>undoNoteCardChanges(field,reverseNoteCardChanges(entries))},message);
  };
  const applySelectedCardColor=(color:string)=>{
    if(copyBusy||transferBusy||!selectedNotes.length)return;
    try{
      if(color){
        const normalized=normalizedCardColor(color);
        if(!normalized)throw Error("Введите цвет в формате #RGB или #RRGGBB");
        color=normalized;
      }
      const expected=colorTarget.current;
      if(expected.length!==selectedNotes.length||expected.some(entry=>!selected.has(entry.id)))
        throw Error("Выбор заметок изменился. Откройте выбор цвета заново.");
      assertNoteCardSelection("cardColor",expected);
      const count=cardWithHistory("cardColor",color||undefined,()=>setSelectedNotesCardColor(selectedNotes.map(note=>note.id),color||undefined),"Цвет изменён: ");
      if(count){colorTarget.current=[];setSelected(new Set());setColorDialog(false);}
      else toast("Этот цвет уже выбран");
    }catch(error){toast.error(error instanceof Error?error.message:"Не удалось изменить цвет");}
  };
  const cardWithHistory=(field:NoteCardField,value:string|boolean|undefined,change:()=>number,message:string)=>{
    if(copyLock.current||transferLock.current||status!=="ready")return 0;
    // Use the actual pre-write record, not a potentially stale render.
    const before=getAllSavedNotes().filter(note=>selected.has(note.id));
    if(before.length!==selected.size)throw Error("Выбранная заметка удалена. Выберите заметки заново.");
    const entries=noteCardUndoEntries(before,field,value);
    const count=change();
    if(count){
      const actual=new Map(getAllSavedNotes().map(note=>[note.id,note]));
      showCardHistory(message+count,field,entries.filter(entry=>{
        const note=actual.get(entry.id);
        return !!note&&noteCardFieldValue(note,field)===entry.after;
      }));
    }
    return count;
  };
  const pinCardWithHistory=(note:Note)=>{
    if(copyLock.current||transferLock.current||status!=="ready"||selected.size)return;
    try{
      const expected=Boolean(note.pinned);
      assertNoteCardSelection("pinned",[{id:note.id,value:expected}]);
      const entries=noteCardUndoEntries([note],"pinned",!expected);
      if(setSelectedNotesPinned([note.id],!expected))
        showCardHistory(expected?"Заметка откреплена":"Заметка закреплена","pinned",entries);
    }catch(error){toast.error(error instanceof Error?error.message:"Не удалось изменить закрепление");}
  };
  const changeSortWithHistory=(next:SortMode)=>{
    if(copyLock.current||transferLock.current||status!=="ready")return;
    try{
      if(setSortIfCurrent(sort,next))recordListAction({label:"Сортировка",
        undo:()=>setSortIfCurrent(next,sort),redo:()=>setSortIfCurrent(sort,next)},"Сортировка изменена");
    }catch(error){toast.error(error instanceof Error?error.message:"Не удалось изменить сортировку");}
  };
  const showOrderHistory=(message:string,expected:NoteOrderSnapshot,target:NoteOrderSnapshot)=>{
    recordListAction({label:"Порядок заметок",undo:()=>restoreNoteOrder(expected,target),
      redo:()=>restoreNoteOrder(target,expected)},message);
  };
  const reorderWithHistory=(change:()=>boolean|number,message:string,ids:readonly string[]=[...selected])=>{
    if(copyLock.current||transferLock.current||status!=="ready")return false;
    const before=captureNoteOrder();
    if(before.sort!==sort)throw Error("Сортировка изменилась. Повторите перемещение.");
    const live=sortNotes([...getAllSavedNotes()],before.sort);
    if(!validateReorderCards(ids,notes,live))
      throw Error("Порядок выбранных заметок изменился. Повторите перемещение.");
    const count=change();
    if(count)showOrderHistory(message,captureNoteOrder(),before);
    return count;
  };
  const reorderSelectedWithHistory=(change:()=>boolean|number,message:string)=>{
    const anchor=searchOpen?null:selectedFolderReorderAnchor(pagedNotes.items,selected);
    if(anchor)movedCardPageRef.current={id:anchor,folder:activeFolder};
    try{
      const changed=reorderWithHistory(change,message);
      if(!changed&&anchor)movedCardPageRef.current=null;
      return changed;
    }catch(error){if(anchor)movedCardPageRef.current=null;throw error;}
  };
  const positionGroup=useMemo(()=>selectedReorderGroup(notes,[...selected]),[notes,selected]);
  const cardColorState=commonCardColor(selectedNotes);
  const parentMoves=parentFolderMoves(folders,selectedNotes);
  const pinnedSelectedCount=selectedNotes.filter(note=>note.pinned).length;
  const moveSelectionUp=()=>{
    if(copyLock.current||transferLock.current||status!=="ready"||!parentMoves?.length)return;
    try{
      if(selectedNotes.length!==selected.size)throw Error("Выбор заметок изменился");
      assertNoteCardSelection("folderId",selectedNotes.map(note=>({id:note.id,value:note.folderId??"all"})));
      // The existing atomic field transaction validates every source and
      // destination before committing; reversing entries applies the move.
      const count=undoNoteCardChanges("folderId",reverseNoteCardChanges(parentMoves));
      if(count){
        showCardHistory("Перенесено на уровень выше: "+count,"folderId",parentMoves);
        setSelected(new Set());
      }
    }catch(error){toast.error(error instanceof Error?error.message:"Не удалось перенести заметки");}
  };
  const duplicateSelectedNote = async (count:1|2|3=1,destination?:string) => {
    if(copyLock.current||transferLock.current||!selectedNotes.length||status!=="ready")return;
    if(selectedNotes.length!==selected.size){toast.error("Выбранная заметка удалена. Выберите заметки заново.");return;}
    if(!validNoteCopyBatch(selectedNotes.length,count)){toast.error("За один раз можно создать до 20 копий; несколько копий одной заметки доступны при одиночном выборе");return;}
    if(destination!==undefined&&!folderExists(destination)){toast.error("Папка больше не существует. Выберите другую.");return;}
    const operation=new NoteCopyOperation();copyOperation.current=operation;
    copyLock.current=true;setCopyBusy(true);
    setCopyProgress({done:0,total:selectedNotes.length*count,cancelling:false});
    const addedAudioIds:string[]=[],addedImageIds:string[]=[],addedPdfIds:string[]=[];
    try{
      const [audio,image,pdf]=await Promise.all([
        import("@/lib/audio-files"),import("@/lib/image-files"),import("@/lib/pdf-files")
      ]);
      const copies:Note[]=[];
      for(const original of selectedNotes){
       for(let copyIndex=0;copyIndex<count;copyIndex++){
        operation.checkpoint();
        const audioMap=new Map<string,string>(),imageMap=new Map<string,string>();
        for(const id of audio.audioIdsInHtml(original.body)){
          operation.checkpoint();
          const file=await audio.loadAudioFile(id);
          operation.checkpoint();
          if(!file)throw Error("Не удалось прочитать исходную аудиозапись");
          const fresh=crypto.randomUUID();
          // Roll back only files successfully created by this copy operation.
          await stageWaveAttachment(addedAudioIds,fresh,()=>audio.saveNewAudioFile(fresh,file));
          audioMap.set(id,fresh);
        }
        for(const id of image.imageIdsInHtml(original.body)){
          operation.checkpoint();
          const file=await image.loadImageFile(id);
          operation.checkpoint();
          if(!file)throw Error("Не удалось прочитать исходную фотографию");
          const fresh=crypto.randomUUID();
          await stageWaveAttachment(addedImageIds,fresh,()=>image.saveNewImageFile(fresh,file));
          imageMap.set(id,fresh);
        }
        const copyId=crypto.randomUUID();
        if(original.kind==="pdf"){
          operation.checkpoint();
          const bytes=await pdf.loadPdfFile(original.id);
          operation.checkpoint();
          if(!bytes)throw Error("Исходный PDF не найден");
          await stageWaveAttachment(addedPdfIds,copyId,()=>pdf.saveNewPdfFile(copyId,bytes));
        }
        const title=count===1?copyTitleWithSuffix(original.title," — копия"):
          copyTitleWithSuffix(original.title," — копия "+(copyIndex+1));
        copies.push({...original,id:copyId,title,...(destination!==undefined?{folderId:destination}:{}),
          body:rewriteNoteAttachmentIds(original.body,audioMap,imageMap),
          pdf:copyPdfMetadata(original.pdf),
          ...independentCopyFields(original),createdAt:Date.now(),updatedAt:Date.now()});
        operation.checkpoint();
        setCopyProgress(previous=>({...previous,done:copies.length}));
       }
      }
      // A folder may be deleted or a source edited while media is copied.
      // Never publish a stale snapshot as if it were the selected current note.
      for(const original of selectedNotes){
        const live=getNote(original.id);
        if(!noteCopySourceMatches(original,live)||!folderExists(original.folderId??"all"))
          throw Error("Исходная заметка или папка изменилась. Повторите копирование.");
      }
      if(destination!==undefined&&!folderExists(destination))
        throw Error("Папка для копий была удалена. Повторите копирование.");
      // Resolve copy labels against the live destination folder immediately
      // before publication. Keep long source titles intact.
      const occupied=new Map<string,Set<string>>();
      for(const saved of getAllSavedNotes()){
        const folder=saved.folderId??"all";
        let titles=occupied.get(folder);
        if(!titles){titles=new Set();occupied.set(folder,titles);}
        titles.add(saved.title);
      }
      copies.forEach((copy,index)=>{
        const folder=copy.folderId??"all";
        let titles=occupied.get(folder);
        if(!titles){titles=new Set();occupied.set(folder,titles);}
        copy.title=reserveNoteCopyTitle(selectedNotes[Math.floor(index/count)].title,copy.title,titles);
      });
      operation.publish(()=>createNotesBatch(copies));
      setCopyTarget(null);setCopySearch("");
      setSelected(new Set());
      toast.success(copies.length===1?"Независимая копия создана":"Создано копий: "+copies.length,
        copies.length===1?{action:{label:"Открыть",onClick:()=>{const saved=getNote(copies[0].id);if(saved)openNote(saved);else toast("Копия больше не существует");}}}:undefined);
    }catch(error){
      if(!operation.isPublished){
        // All cleanup is limited to staging. A later UI failure cannot
        // remove media belonging to a successfully published note.
        const [audio,image,pdf]=await Promise.all([
          import("@/lib/audio-files"),import("@/lib/image-files"),import("@/lib/pdf-files")
        ]);
        await Promise.allSettled([
          ...addedAudioIds.map(id=>audio.deleteAudioFile(id)),
          ...addedImageIds.map(id=>image.deleteImageFile(id)),
          ...addedPdfIds.map(id=>pdf.deletePdfFile(id))
        ]);
        if(operation.isCancelled)toast("Копирование отменено. Оригиналы сохранены.");
        else {console.error("Duplicate note failed",error);toast.error(error instanceof Error?error.message:"Не удалось создать копии");}
      }else console.warn("Copies saved; post-save UI failed",error);
    }finally{copyOperation.current=null;copyLock.current=false;setCopyBusy(false);}
  };
  const cancelNoteCopy=()=>{
    if(copyOperation.current?.cancel())setCopyProgress(previous=>({...previous,cancelling:true}));
  };


  // Compute the subtree ONCE per folder switch, not once for each note.
  // This matters for large offline notebooks and older Android phones.
  const scopedFolderIds=useMemo(()=>descendantFolderIds(folders,activeFolder),[folders,activeFolder]);
  const countsByFolder=useMemo(()=>noteCountsByFolder(folders,notes),[folders,notes]);
  const drawerRows=useMemo(()=>folderNavigationRows(folders,drawerCollapsed,drawerQuery),[folders,drawerCollapsed,drawerQuery]);
  const folderDialogParent=folderDialog?.parentId??(folderDialog?.mode==="add"?activeFolder:"all");
  const parentPickerRows=useMemo(()=>folderDialog?folderParentPickerRows(folders,folderDialog.mode==="rename"?folderDialog.id:undefined,folderDialogParent,folderParentSearch):[],[folders,folderDialog?.mode,folderDialog?.id,folderDialogParent,folderParentSearch]);
  const drawerBreadcrumbs=useMemo(()=>drawerFolderBreadcrumbs(folders,activeFolder),[folders,activeFolder]);
  const filteredNotes = useMemo(() => notes.filter((note) => {
    const inScope=searchOpen&&searchAllFolders||activeFolder==="all"||scopedFolderIds.has(note.folderId??"all");
    return inScope && (!searchOpen || noteMatchesSearch(note,searchTerm,searchFilter));
  }),[activeFolder,notes,scopedFolderIds,searchOpen,searchAllFolders,searchTerm,searchFilter,reminderMinute]);

  const pagedNotes=useMemo(()=>paginateFolderNotes(filteredNotes,folderPage,folderPageSize),[filteredNotes,folderPage,folderPageSize]);
  const selectionSummary=useMemo(()=>folderSelectionSummary(selected,filteredNotes,pagedNotes.items),[selected,filteredNotes,pagedNotes.items]);
  const selectedPages=useMemo(()=>selectedFolderPages(selected,filteredNotes,folderPageSize),[selected,filteredNotes,folderPageSize]);
  const earlierSelectedPages=selectedPages.filter(page=>page<pagedNotes.page);
  const previousSelectedPage=earlierSelectedPages[earlierSelectedPages.length-1];
  const nextSelectedPage=selectedPages.find(page=>page>pagedNotes.page);
  const drawerSearching=Boolean(folderNavigationQuery(drawerQuery));
  useEffect(()=>{
    if(!drawerOpen||drawerSearching||!scrollDrawerToActive.current)return;
    const button=drawerFolderButtons.current.get(activeFolder);
    if(!button)return;
    scrollDrawerToActive.current=false;
    button.scrollIntoView({block:"nearest",inline:"nearest"});
  },[drawerOpen,drawerSearching,drawerRows,activeFolder]);
  // When the final page disappears after moving/deleting notes, clamp the
  // actual page state as well as its displayed slice. Do not clamp while
  // the database is loading. A later insert must not revive an old page.
  useEffect(()=>{
    if(status==="ready"){
      setFolderPage(current=>Math.max(1,Math.min(current,pagedNotes.pageCount)));
      if(!searchOpen)clampRememberedFolderPage(activeFolder,sort,folderPageSize,pagedNotes.pageCount);
    }
  },[status,pagedNotes.pageCount,activeFolder,sort,searchOpen,folderPageSize]);
  useEffect(()=>{
    const pending=movedCardPageRef.current;
    if(!pending)return;
    if(searchOpen||pending.folder!==activeFolder||status!=="ready"){
      movedCardPageRef.current=null;return;
    }
    if(sort!=="manual")return;
    movedCardPageRef.current=null;
    const destination=folderPageForNote(filteredNotes,pending.id,folderPageSize);
    if(destination===null)return;
    setFolderPage(destination);
    rememberFolderPage(activeFolder,sort,folderPageSize,destination);
    if(destination!==pagedNotes.page)notesViewportRef.current?.scrollTo({top:0,behavior:"auto"});
  },[filteredNotes,sort,activeFolder,searchOpen,status,folderPageSize,pagedNotes.page]);
  const changeFolderPage=(next:number)=>{
    const page=Number.isSafeInteger(next)?Math.max(1,Math.min(next,pagedNotes.pageCount)):pagedNotes.page;
    setFolderPage(page);
    if(!searchOpen)rememberFolderPage(activeFolder,sort,folderPageSize,page);
    notesViewportRef.current?.scrollTo({top:0,behavior:"auto"});
  };
  const changeFolderPageSize=(value:FolderNotePageSize)=>{
    const size=saveFolderNotePageSize(value);
    const page=folderPageForResize(pagedNotes.items,filteredNotes,pagedNotes.from,size);
    setFolderPageSize(size);
    setFolderPage(page);
    if(!searchOpen)rememberFolderPage(activeFolder,sort,size,page);
    notesViewportRef.current?.scrollTo({top:0,behavior:"auto"});
  };

  const reminderPreview=useMemo(()=>
    reminderHomePreview(notes,activeFolder==="all"?"all":scopedFolderIds,reminderMinute*60000),
    [notes,scopedFolderIds,activeFolder,reminderMinute]);
  const dueNotes=reminderPreview.overdue;
  const upcomingNotes=reminderPreview.upcoming;
  const reminderWithHistory=(change:()=>boolean|number,message:string)=>{
    if(copyLock.current||transferLock.current||status!=="ready")return undefined;
    try{
      const before=getAllSavedNotes();
      const count=change();
      if(!count)return count;
      const entries=reminderScheduleChanges(before,getAllSavedNotes());
      if(entries.length)recordListAction({label:"Напоминания",undo:()=>undoReminderScheduleChanges(entries),
        redo:()=>undoReminderScheduleChanges(reverseReminderScheduleChanges(entries))},
        message+(typeof count==="number"?": "+count:""));
      return count;
    }catch(error){toast.error(error instanceof Error?error.message:"Не удалось изменить напоминание");return undefined;}
  };
  const changeDueReminder=(id:string,operation:ReminderSnooze|"clear")=>{
    const note=[...dueNotes,...upcomingNotes].find(item=>item.id===id);
    if(!note)return;
    reminderWithHistory(()=>changeReminderIfCurrent(id,{at:note.reminderAt,repeat:note.reminderRepeat},
      operation==="clear"?undefined:snoozeReminderTime(operation)),
      operation==="clear"?"Напоминание снято":"Напоминание перенесено");
  };
  const selectedReminderCount=selectedNotes.filter(note=>note.reminderAt!==undefined).length;
  const selectedDueCount=selectedNotes.filter(note=>note.reminderAt!==undefined&&note.reminderAt<=reminderMinute*60000).length;
  const changeSelectedReminders=(operation:"hour"|"tomorrow"|"week"|"complete"|"clear")=>{
    if(selectedNotes.length!==selected.size){toast.error("Выбранная заметка удалена. Выберите заметки заново.");return;}
    const expected=selectedNotes.map(note=>({
      id:note.id,schedule:{at:note.reminderAt,repeat:note.reminderRepeat}
    }));
    if(operation==="complete"){
      reminderWithHistory(()=>completeSelectedRemindersIfCurrent(expected),"Выполнено напоминаний");
      return;
    }
    reminderWithHistory(()=>changeReminderBatchIfCurrent(expected,
      operation==="clear"?undefined:snoozeReminderTime(operation)),
      operation==="clear"?"Снято напоминаний":"Перенесено напоминаний");
  };
  const changeSelectedReminderRepeat=(repeat:ReminderRepeat|undefined)=>{
    if(selectedNotes.length!==selected.size){toast.error("Выбранная заметка удалена. Выберите заметки заново.");return;}
    reminderWithHistory(()=>changeSelectedReminderRepeatIfCurrent(selectedNotes.map(note=>({
      id:note.id,schedule:{at:note.reminderAt,repeat:note.reminderRepeat}
    })),repeat),"Изменён повтор напоминаний");
  };
  const openReminderDialog=()=>{
    if(!selectedNotes.length||selectedNotes.length!==selected.size||copyLock.current||transferLock.current)return;
    const first=selectedNotes[0];
    const at=first.reminderAt!==undefined&&first.reminderAt>Date.now()?first.reminderAt:snoozeReminderTime("hour");
    setReminderDate(toReminderInput(at));
    setReminderRepeat(selectedNotes.length===1?first.reminderRepeat:undefined);
    setReminderTarget(selectedNotes.map(note=>({id:note.id,schedule:{at:note.reminderAt,repeat:note.reminderRepeat}})));
  };
  const saveSelectedReminderDialog=()=>{
    if(!reminderTarget||copyLock.current||transferLock.current)return;
    if(reminderTarget.length!==selected.size||reminderTarget.some(entry=>!selected.has(entry.id))){
      toast.error("Выбор заметок изменился. Откройте напоминания заново.");return;
    }
    const at=parseReminderInput(reminderDate);
    if(at===undefined||at<=Date.now()){toast.error("Укажите будущую дату и время напоминания");return;}
    const count=reminderWithHistory(()=>setSelectedReminderScheduleIfCurrent(reminderTarget,{at,repeat:reminderRepeat}),"Назначено напоминаний");
    if(count===undefined)return;
    setReminderTarget(null);
    if(count)void requestNativeReminderPermission().then(granted=>{
      if(!granted)toast("Напоминания сохранены. Разрешите уведомления в настройках Android.");
    });
  };
  const nativeReminderSummary=useMemo(()=>reminderScheduleSummary(notes,reminderMinute*60000),[notes,reminderMinute]);
  const finishDueReminder=(note:Note)=>{
    reminderWithHistory(()=>{
      const live=getNote(note.id);
      if(!live||live.reminderAt!==note.reminderAt||live.reminderRepeat!==note.reminderRepeat)
        throw Error("Напоминание уже изменено. Обновите список.");
      return completeNoteReminder(note.id);
    },note.reminderRepeat?"Следующее напоминание запланировано":"Напоминание выполнено");
  };

  // Opens an in-memory draft: nothing is stored until the checkmark is tapped.
  const createNoteInCurrentFolder = () => {
    navigate({
      to: "/editor/$id",
      params: { id: "new" },
      search: { folder: activeFolder === "all" ? "all" : activeFolder },
    });
  };

  const createChecklistInCurrentFolder=()=>{
    navigate({to:"/editor/$id",params:{id:"new"},search:{folder:activeFolder==="all"?"all":activeFolder,template:"checklist"}});
  };
  
  const importWave=()=>{
    if(transferLock.current||copyLock.current)return;
    const picker=document.createElement("input");picker.type="file";
    picker.accept=".wnote,.zip,application/octet-stream,application/zip";picker.style.display="none";
    picker.addEventListener("change",()=>{
      const file=picker.files?.[0];picker.remove();
      if(!file||transferLock.current||copyLock.current)return;
      transferLock.current=true;setTransferBusy(true);
      setReceiveFolder(activeFolder);setReturnTarget("");setBundleQuery("");setBundleFilter("all");
      const operation=new NoteCopyOperation();
      previewOperation.current=operation;
      setPreviewProgress({done:0,total:0,cancelling:false});
      const control={
        checkpoint:()=>operation.checkpoint(),
        onProgress:(done:number,total:number)=>setPreviewProgress(previous=>previous?{...previous,done,total}:previous)
      };
      void (async()=>{
        try{
          if(file.name.toLowerCase().endsWith(".zip")){
            const info=await inspectWaveNotesBundle(file,control);
            operation.checkpoint();
            setIncomingWave(null);setBundleSelection(new Set(info.entries.map((_,i)=>i)));
            setIncomingBundle({file,titles:info.titles,originIds:info.originIds,entries:info.entries});
          }else{
            const info=await inspectWaveFile(file,control);
            operation.checkpoint();
            setIncomingBundle(null);
            setIncomingWave({file,title:info.title,originId:info.originId,kind:info.kind,preview:info.preview,comparisonText:info.comparisonText,comparisonTail:info.comparisonTail,comparisonFullText:info.comparisonFullText,visibleLength:info.visibleLength,audioCount:info.audioCount,imageCount:info.imageCount,modifiedAt:info.modifiedAt,paperStyle:info.paperStyle});
          }
        }catch(error){
          if(operation.isCancelled)toast("Проверка файла отменена. Заметки не изменены.");
          else toast.error(error instanceof Error?error.message:"Файл Wave Notes повреждён");
        }finally{
          previewOperation.current=null;setPreviewProgress(null);
          transferLock.current=false;setTransferBusy(false);
        }
      })();
    });
    document.body.appendChild(picker);picker.click();
  };
  const doImportBundle=async()=>{
    if(!incomingBundle||transferLock.current||copyLock.current||!bundleSelection.size)return;
    transferLock.current=true;setTransferBusy(true);
    const {operation,control}=beginImport(bundleSelection.size);
    try{
      if(!folderExists(receiveFolder))throw Error("Папка больше не существует. Выберите другую.");
      const imported=await receiveWaveNotesBundle(incomingBundle.file,receiveFolder,[...bundleSelection],()=>{
        if(!folderExists(receiveFolder))throw Error("Папка была удалена. Выберите другую.");
      },control);
      setIncomingBundle(null);
      toast.success("Получено заметок: "+imported.length);
    }catch(error){if(operation.isCancelled)toast("Импорт отменён. Сохранённые заметки не изменены.");else toast.error(error instanceof Error?error.message:"Не удалось получить архив заметок");}
    finally{endImport();transferLock.current=false;setTransferBusy(false);}
  };
  const visibleBundleRows=useMemo(()=>filterWaveBundleEntries(incomingBundle?.entries??[],notes,bundleQuery,bundleFilter),[incomingBundle,notes,bundleQuery,bundleFilter]);
  const visibleBundleSelected=visibleBundleRows.filter(row=>bundleSelection.has(row.index)).length;
  const bundleSummary=useMemo(()=>waveBundleSelectionSummary(incomingBundle?.entries??[],bundleSelection),[incomingBundle,bundleSelection]);
  const returnCandidates=incomingWave?returnedNoteCandidates(notes,incomingWave.originId,incomingWave.kind):[];
  const returnedOriginal=returnTarget?returnCandidates.find(note=>note.id===returnTarget):incomingWave?findReturnedOriginal(notes,incomingWave.originId,incomingWave.kind):undefined;
  const visibleDifference=returnedOriginal&&incomingWave&&incomingWave.kind==="note"?returnedVisibleDifference(returnedOriginal,incomingWave):null;
  const tailDifference=returnedOriginal&&incomingWave&&incomingWave.kind==="note"?returnedTailDifference(returnedOriginal,incomingWave):null;
  const doImportWave=async(mode:"copy"|"replace"|"combine"="copy")=>{
    if(!incomingWave||transferLock.current||copyLock.current)return;
    const original=returnedOriginal;
    if(mode!=="copy"&&(!original||original.kind==="pdf"||incomingWave.kind==="pdf")){
      toast.error("Для PDF или без исходной заметки можно сохранить отдельную копию");return;
    }
    transferLock.current=true;setTransferBusy(true);
    const {operation,control}=beginImport(1);
    let copySaved=false;
    try{
      // Import to a fresh ID first. Original remains intact if attachment
      // extraction, storage or archive validation fails.
      if(!folderExists(receiveFolder))throw Error("Папка больше не существует. Выберите другую.");
      const incoming=await receiveWaveNote(incomingWave.file,receiveFolder,()=>{
        if(!folderExists(receiveFolder))throw Error("Папка была удалена. Выберите другую.");
      },control);
      copySaved=true;
      if(mode==="copy"){
        toast.success("Заметка получена как отдельная копия");
      }else if(original){
        // The original and imported copy can change during asynchronous
        // attachment staging. Keep the received copy, but never resolve an
        // unreviewed record even if its content timestamp did not change.
        if(!noteCopySourceMatches(original,getNote(original.id))||
           !noteCopySourceMatches(incoming,getNote(incoming.id)))
          throw Error("Одна из версий изменилась. Проверьте версии заново.");
        acceptReturnedNote(original.id,incoming.id,mode,original.updatedAt,incoming.updatedAt);
        toast.success(mode==="replace"
          ?"Исходная версия сохранена отдельной копией"
          :"Обе версии объединены, предыдущая версия сохранена");
      }
      setIncomingWave(null);
    }catch(error){
      if(copySaved){setIncomingWave(null);toast.error("Полученная копия сохранена. Замена исходной версии не выполнена. "+(error instanceof Error?error.message:""));}
      else if(operation.isCancelled)toast("Импорт отменён. Сохранённые заметки не изменены.");
      else toast.error(error instanceof Error?error.message:"Не удалось получить заметку");
    }
    finally{endImport();transferLock.current=false;setTransferBusy(false);}
  };
  const doExportSelected=async(format:NoteExportFormat)=>{
    if(transferLock.current||copyLock.current||!selectedNotes.length||selectedNotes.length>10||selectedNotes.some(note=>note.kind==="pdf"))return;
    if(selectedNotes.length!==selected.size){toast.error("Выбор заметок изменился");return;}
    transferLock.current=true;setTransferBusy(true);
    const operation=new NoteCopyOperation(),sources=[...selectedNotes];
    shareOperation.current=operation;
    setShareProgress({done:0,total:sources.length,handoff:false,cancelling:false});
    const control={
      checkpoint:()=>operation.checkpoint(),
      onProgress:(done:number,total:number)=>setShareProgress(current=>current?{...current,done,total}:current),
      onHandoff:()=>{operation.publish(()=>{});setShareProgress(current=>current?{...current,handoff:true}:current);}
    };
    try{
      if(sources.length===1)await shareNoteExport(sources[0],format,control);
      else await shareNoteExportBundle(sources,format,control);
      setExportDialog(false);
      toast.success(sources.length===1?"Файл подготовлен для экспорта":"Архив подготовлен: "+sources.length+" заметок");
    }catch(error){
      if(operation.isCancelled)toast("Экспорт отменён. Исходные заметки сохранены.");
      else toast.error(error instanceof Error?error.message:"Ошибка экспорта");
    }finally{shareOperation.current=null;setShareProgress(null);transferLock.current=false;setTransferBusy(false);}
  };
  const doShareSelected=async()=>{
    if(!selectedNotes.length||transferLock.current||copyLock.current)return;
    if(selectedNotes.length>10){toast.error("Для передачи выберите не более 10 заметок");return;}
    transferLock.current=true;setTransferBusy(true);
    const operation=new NoteCopyOperation();
    shareOperation.current=operation;
    const sources=[...selectedNotes];
    setShareProgress({done:0,total:sources.length,handoff:false,cancelling:false});
    const control={
      checkpoint:()=>operation.checkpoint(),
      onProgress:(done:number,total:number)=>setShareProgress(current=>current?{...current,done,total}:current),
      onHandoff:()=>{operation.publish(()=>{});setShareProgress(current=>current?{...current,handoff:true}:current);}
    };
    try{
      if(sources.length===1)await shareWaveNote(sources[0],control);
      else await shareWaveNotes(sources,control);
      setSelected(current=>{const next=new Set(current);for(const note of sources)next.delete(note.id);return next;});
    }
    catch(error){if(operation.isCancelled)toast("Передача отменена. Исходные заметки сохранены.");else toast.error(error instanceof Error?error.message:"Ошибка передачи файла");}
    finally{shareOperation.current=null;setShareProgress(null);transferLock.current=false;setTransferBusy(false);}
  };
  
  const importPdf = async () => {
    const file = await pickPdfFile();
    if (!file) return;

    let importedPdfId: string | null = null;
    try {
      const buffer = await file.arrayBuffer();
      const { PDFDocument } = await import("pdf-lib");
      const document = await PDFDocument.load(buffer, { ignoreEncryption: true });

      const pdfId = crypto.randomUUID();
      await savePdfFile(pdfId, buffer);
      importedPdfId = pdfId;
      const note = createNote({
        id: pdfId,
        kind: "pdf",
        title: file.name.replace(/\.pdf$/i, "") || "PDF",
        folderId: activeFolder === "all" ? "all" : activeFolder,
        pdf: {
          fileName: file.name,
          size: file.size,
          pageCount: document.getPageCount(),
          author: document.getAuthor() || undefined,
          producer: document.getProducer() || undefined,
          createdAt: document.getCreationDate()?.getTime() ?? file.lastModified,
          favorite: false,
          overlays: [],
        },
      });

      importedPdfId = null;
      navigate({ to: "/pdf/$id", params: { id: note.id } });
    } catch (error) {
      if (importedPdfId) {
        const { deletePdfFile } = await import("@/lib/pdf-files");
        await deletePdfFile(importedPdfId).catch(console.error);
      }
      console.error(error);
      toast.error("Не удалось открыть PDF-файл");
    }
  };

  const localizedFolderName = (folder: Folder) => {
    if (folder.id === "all") return t("folder_all");
    if (folder.id === "work") return t("folder_work");
    if (folder.id === "home") return t("folder_home");
    return folder.name;
  };

  const saveFolderDialog = () => {
    if (!folderDialog) return;
    const value = folderDialog.value.trim();
    if (!value) return;

    try {
      if (folderDialog.mode === "add") {
        addFolder(value,true,folderDialog.parentId??activeFolder);
      } else if (folderDialog.id) {
        renameFolder(folderDialog.id, value,folderDialog.parentId);
      }
      setFolderDialog(null);setFolderParentSearch("");
    } catch(error) {
      // Don't close the rename/create dialog if Android storage is full.
      toast.error(error instanceof Error ? error.message : "Не удалось сохранить папку");
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <div className="shrink-0">
        <AppHeader
          eyebrow={t("all_notes")}
          title={t("general")}
          right={
            <>
              <button type="button" aria-label="Открыть папки" aria-expanded={drawerOpen}
                onClick={()=>setDrawerOpen(true)} className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-border bg-secondary">
                <PanelLeft className="h-4 w-4"/>
              </button>
              <button type="button" aria-label="Поиск по заметкам" aria-expanded={searchOpen}
                onClick={()=>setSearchOpen(value=>!value)}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-border bg-secondary text-foreground hover:bg-secondary/70">
                <Search className="h-4 w-4"/>
              </button>
              {selected.size > 0 && (
                <div className="flex items-center gap-1.5 animate-in fade-in duration-150">
                  {selected.size === 1 && (
                    <button
                      type="button"
                      aria-label={t("rename")}
                      onClick={() => {const target=selectedNotes[0];if(target){renameTarget.current={id:target.id,title:target.title};setRenameValue(target.title);}}}
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-border bg-secondary text-foreground transition-colors hover:bg-secondary/70"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  )}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button type="button" aria-label="Дополнительные действия с заметкой"
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-border bg-secondary hover:bg-secondary/70">
                        <MoreHorizontal className="h-4 w-4"/>
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" sideOffset={6} className="w-56 rounded-xl">
                      {selected.size>0 && <DropdownMenuItem disabled={copyBusy||transferBusy} onClick={()=>void duplicateSelectedNote()} className="min-h-10 gap-2">
                        <Copy className="h-4 w-4"/>{selected.size===1?"Создать копию":"Создать копии выбранных"}
                      </DropdownMenuItem>}
                      {selected.size===1&&<>
                        <DropdownMenuItem disabled={copyBusy||transferBusy} onClick={()=>void duplicateSelectedNote(2)} className="min-h-10 gap-2">
                          <Copy className="h-4 w-4"/>Создать 2 копии
                        </DropdownMenuItem>
                        <DropdownMenuItem disabled={copyBusy||transferBusy} onClick={()=>void duplicateSelectedNote(3)} className="min-h-10 gap-2">
                          <Copy className="h-4 w-4"/>Создать 3 копии
                        </DropdownMenuItem>
                      </>}
                      {selected.size>0&&<DropdownMenuItem disabled={copyBusy||transferBusy||status!=="ready"}
                        onClick={openReminderDialog} className="min-h-10 gap-2">Назначить дату напоминания</DropdownMenuItem>}
                      {selectedReminderCount>0&&<>
                        <DropdownMenuItem disabled={copyBusy||transferBusy} onClick={()=>changeSelectedReminders("hour")} className="min-h-10 gap-2">
                          Отложить напоминания на час <span className="ml-auto text-xs text-muted-foreground">{selectedReminderCount}</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem disabled={copyBusy||transferBusy} onClick={()=>changeSelectedReminders("tomorrow")} className="min-h-10 gap-2">
                          Перенести на завтра 09:00
                        </DropdownMenuItem>
                        <DropdownMenuItem disabled={copyBusy||transferBusy} onClick={()=>changeSelectedReminders("week")} className="min-h-10 gap-2">
                          Перенести на следующую неделю
                        </DropdownMenuItem>
                        {selectedDueCount>0&&<DropdownMenuItem disabled={copyBusy||transferBusy} onClick={()=>changeSelectedReminders("complete")} className="min-h-10 gap-2">
                          Выполнить просроченные <span className="ml-auto text-xs text-muted-foreground">{selectedDueCount}</span>
                        </DropdownMenuItem>}
                        <DropdownMenuItem disabled={copyBusy||transferBusy||!selectedNotes.some(n=>n.reminderAt!==undefined&&n.reminderRepeat!=="daily")}
                          onClick={()=>changeSelectedReminderRepeat("daily")} className="min-h-10 gap-2">Повторять ежедневно</DropdownMenuItem>
                        <DropdownMenuItem disabled={copyBusy||transferBusy||!selectedNotes.some(n=>n.reminderAt!==undefined&&n.reminderRepeat!=="weekly")}
                          onClick={()=>changeSelectedReminderRepeat("weekly")} className="min-h-10 gap-2">Повторять еженедельно</DropdownMenuItem>
                        <DropdownMenuItem disabled={copyBusy||transferBusy||!selectedNotes.some(n=>n.reminderAt!==undefined&&n.reminderRepeat!==undefined)}
                          onClick={()=>changeSelectedReminderRepeat(undefined)} className="min-h-10 gap-2">Без повтора</DropdownMenuItem>
                        <DropdownMenuItem disabled={copyBusy||transferBusy} onClick={()=>changeSelectedReminders("clear")} className="min-h-10 gap-2">
                          Снять напоминания <span className="ml-auto text-xs text-muted-foreground">{selectedReminderCount}</span>
                        </DropdownMenuItem>
                      </>}
                      {selected.size>0&&<DropdownMenuItem disabled={copyBusy||transferBusy||selectedNotes.length>20}
                        onClick={()=>{if(selectedNotes.length!==selected.size){toast.error("Выбор изменился");return;}setCopyCount(1);setCopyTarget([...selectedNotes]);setCopySearch("");}}
                        className="min-h-10 gap-2"><Copy className="h-4 w-4"/>Создать копии в папке…</DropdownMenuItem>}
                      {selected.size>0 && <DropdownMenuItem aria-label="Поделиться редактируемой заметкой" disabled={transferBusy||copyBusy||selectedNotes.length>10}
                        onClick={()=>void doShareSelected()} className="min-h-10 gap-2">
                        <Share2 className="h-4 w-4"/>{selected.size===1?"Поделиться заметкой":"Поделиться выбранными (.zip)"}
                      </DropdownMenuItem>}
                      {selectedNotes.length>0&&selectedNotes.every(note=>note.kind!=="pdf")&&
                      <DropdownMenuItem disabled={transferBusy||selectedNotes.length>10} onClick={()=>setExportDialog(true)} className="min-h-10 gap-2">
                        <Download className="h-4 w-4"/>{selectedNotes.length===1?"Экспорт в файл":selectedNotes.length>10?"Экспорт (до 10 заметок)":"Экспорт выбранных в ZIP"}
                      </DropdownMenuItem>}
                      <DropdownMenuItem disabled={copyBusy||transferBusy||selectedNotes.every(note=>note.pinned)} onClick={()=>{try{const count=cardWithHistory("pinned",true,()=>setSelectedNotesPinned([...selected],true),"Закреплено заметок: ");if(count)setSelected(new Set());}catch(error){toast.error(error instanceof Error?error.message:"Не удалось закрепить заметки");}}} className="min-h-10 gap-2">
                        Закрепить выбранные <span className="ml-auto text-xs text-muted-foreground">{selectedNotes.length-pinnedSelectedCount}</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled={copyBusy||transferBusy||selectedNotes.every(note=>!note.pinned)} onClick={()=>{try{const count=cardWithHistory("pinned",false,()=>setSelectedNotesPinned([...selected],false),"Откреплено заметок: ");if(count)setSelected(new Set());}catch(error){toast.error(error instanceof Error?error.message:"Не удалось открепить заметки");}}} className="min-h-10 gap-2">
                        Открепить выбранные <span className="ml-auto text-xs text-muted-foreground">{pinnedSelectedCount}</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={()=>{try{const count=reorderSelectedWithHistory(()=>moveSelectedNotesToEdge([...selected],"top"),"Заметки перемещены вверх");if(count)setSelected(new Set());}catch(error){toast.error(error instanceof Error?error.message:"Не удалось изменить порядок");}}} className="min-h-10 gap-2">
                        Выбранные в начало
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={()=>{try{const count=reorderSelectedWithHistory(()=>moveSelectedNotesToEdge([...selected],"bottom"),"Заметки перемещены вниз");if(count)setSelected(new Set());}catch(error){toast.error(error instanceof Error?error.message:"Не удалось изменить порядок");}}} className="min-h-10 gap-2">
                        Выбранные в конец
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={()=>{try{const count=reorderSelectedWithHistory(()=>moveSelectedNotesByOne([...selected],"up"),"Заметки подняты");if(!count)toast("Выбранные заметки уже наверху");}catch(error){toast.error(error instanceof Error?error.message:"Не удалось поднять заметки");}}} className="min-h-10 gap-2">
                        Выбранные на одну выше
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={()=>{try{const count=reorderSelectedWithHistory(()=>moveSelectedNotesByOne([...selected],"down"),"Заметки опущены");if(!count)toast("Выбранные заметки уже внизу");}catch(error){toast.error(error instanceof Error?error.message:"Не удалось опустить заметки");}}} className="min-h-10 gap-2">
                        Выбранные на одну ниже
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled={copyBusy||transferBusy||searchOpen||!positionGroup||positionGroup.max<2} onClick={()=>{
                        if(!positionGroup)return;
                        setPositionDraft(String(Math.min(positionGroup.position,positionGroup.max)));
                        setPositionTarget({ids:[...selected],group:positionGroup.group.map(note=>note.id),max:positionGroup.max,folder:activeFolder,sort,groupFolder:positionGroup.group[0].folderId??"all",pinned:Boolean(positionGroup.group[0].pinned)});
                      }} className="min-h-10 gap-2">Переместить на позицию…</DropdownMenuItem>
                      <DropdownMenuItem disabled={copyBusy||transferBusy} onClick={()=>{colorTarget.current=selectedNotes.map(note=>({id:note.id,value:note.cardColor}));setCustomCardColor(cardColorState||"#FDE68A");setColorDialog(true);}} className="min-h-10 gap-2">
                        <Palette className="h-4 w-4"/>Цвет карточки
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled={!parentMoves?.length||copyBusy||transferBusy} onClick={moveSelectionUp}
                        className="min-h-10 gap-2">
                        <FolderInput className="h-4 w-4"/>Переместить на уровень выше
                        <span className="ml-auto text-xs text-muted-foreground">{parentMoves?.length??0}</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled={copyBusy||transferBusy} onClick={()=>{moveTarget.current=selectedNotes.map(note=>({id:note.id,value:note.folderId??"all"}));setMoveDialog(true);}} className="min-h-10 gap-2">
                        <FolderInput className="h-4 w-4"/>Переместить в папку
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <button
                    type="button"
                    aria-label={t("delete")}
                    onClick={() => setConfirmDelete(true)}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-destructive/40 bg-destructive/15 text-destructive transition-colors hover:bg-destructive/25"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
              <TopContextMenu
                open={menuOpen}
                onOpenChange={setMenuOpen}
                view={view}
                sort={sort}
                onSort={changeSortWithHistory}
                onCreateNote={createNoteInCurrentFolder}
                onCreateChecklist={createChecklistInCurrentFolder}
                onCreateFolder={() => {setFolderParentSearch("");setFolderDialog({ mode: "add", value: "",parentId:activeFolder });}}
                onImportPdf={() => void importPdf()}
                onImportWave={importWave}
              />
            </>
          }
        />

        {(listHistory.undoLabel||listHistory.redoLabel)&&<div className="mx-3 my-1 flex flex-wrap items-center gap-1 text-xs" aria-label="История действий с заметками">
          <button type="button" disabled={!listHistory.undoLabel||copyBusy||transferBusy||status!=="ready"}
            title={listHistory.undoLabel?"Отменить: "+listHistory.undoLabel:"Нет действий для отмены"}
            className="rounded-md border border-border px-2 py-1.5 disabled:opacity-40" onClick={()=>runListHistory(false)}>↶ Отменить ({listHistory.undoCount})</button>
          <button type="button" disabled={!listHistory.redoLabel||copyBusy||transferBusy||status!=="ready"}
            title={listHistory.redoLabel?"Повторить: "+listHistory.redoLabel:"Нет действий для повтора"}
            className="rounded-md border border-border px-2 py-1.5 disabled:opacity-40" onClick={()=>runListHistory(true)}>↷ Повторить ({listHistory.redoCount})</button>
          <span className="min-w-0 flex-1 text-muted-foreground" aria-live="polite">{listHistory.undoLabel??listHistory.redoLabel}</span>
          {blockedHistory&&blockedHistory.revision===listHistory.revision&&status==="ready"&&
            <button type="button" disabled={copyBusy||transferBusy}
              title="Убрать недоступное действие из истории, не изменяя заметки. Повторы будут сброшены."
              className="rounded-md border border-border px-2 py-1.5 text-xs"
              onClick={()=>{if(listHistory.discardBlocked(blockedHistory.redo,blockedHistory.revision)){refreshHistory();toast("Действие убрано только из истории");}}}>
              {blockedHistory.redo?"Сбросить повторы":"Пропустить отмену"}</button>}
          <button type="button" title="Очистить только историю отмены, не заметки" aria-label="Очистить историю действий с заметками"
            className="rounded-md border border-border px-2 py-1.5" onClick={()=>{listHistory.clear();refreshHistory();}}>×</button>
        </div>}
        <TopFolderTabs
          folders={folders}
          activeFolder={activeFolder}
          getLabel={localizedFolderName}
          onSelect={setActiveFolder}
          onRename={(folder) => {setFolderParentSearch("");setFolderDialog({ mode: "rename", id: folder.id, value: folder.name, parentId:folderParent(folder) });}}
          onDelete={(folder) => {
            try {
              moveNotesToFolder(folder.id);
              deleteFolder(folder.id);
              forgetFolderPage(folder.id);
              setDrawerCollapsed(current=>{const next=new Set(current);next.delete(folder.id);return next;});
              toast.success("Заметки перемещены в общую папку");
            } catch (error) {
              toast.error(error instanceof Error ? error.message : "Не удалось удалить папку");
            }
          }}
        />
        {activeFolder!=="all"&&folderAncestors(folders,activeFolder).length>1&&
          <nav aria-label="Путь к папке" className="mx-3 mt-2 flex gap-1 overflow-x-auto text-xs">
            <button type="button" className="shrink-0 rounded border border-border px-2 py-1"
              onClick={()=>setActiveFolder("all")}>Все</button>
            {folderAncestors(folders,activeFolder).map((folder,index,array)=>
              <button key={folder.id} type="button" aria-current={index===array.length-1?"page":undefined}
                className="shrink-0 rounded border border-border px-2 py-1"
                onClick={()=>setActiveFolder(folder.id)}>{localizedFolderName(folder)}</button>)}
          </nav>}
        {searchOpen && <div className="mx-3 mt-2 rounded-xl border border-border bg-secondary/40 p-2" role="search">
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground"/>
            <Input aria-label="Поиск по названию и содержимому" autoComplete="off" value={searchTerm}
              onChange={event=>setSearchTerm(event.target.value)} placeholder="Найти заметку или @todo..." className="h-10 min-w-0 flex-1"/>
            <button type="button" aria-label="Очистить поиск" className="h-10 shrink-0 px-2 text-xs text-muted-foreground"
              onClick={()=>{setSearchTerm("");setSearchFilter("all")}}>Сброс</button>
          </div>
          <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto pb-1">
            {([["all","Все"],["todo","Задачи"],["images","Фото"],["reminders","Напоминания"],["overdue","Просрочены"],["upcoming","Ближайшие 7 дней"],["pending","Незавершённые"],["audio","Аудио"],["drawings","Рисунки"],["pages","Страницы"],["pinned","Закреплённые"],["locked","Защищённые"]] as const).map(([value,label])=>
              <button key={value} type="button" aria-pressed={parseNoteQuery(searchTerm,searchFilter).filter===value}
                onClick={()=>{const parsed=parseNoteQuery(searchTerm,searchFilter);setSearchTerm(parsed.query);setSearchFilter(value);}}
                className={`min-h-9 shrink-0 rounded-full border px-3 text-xs ${parseNoteQuery(searchTerm,searchFilter).filter===value?"border-primary bg-primary text-primary-foreground":"border-border bg-background"}`}>{label}</button>
            )}
            {activeFolder!=="all"&&<button type="button" aria-pressed={searchAllFolders}
              onClick={()=>setSearchAllFolders(value=>!value)}
              className={`min-h-9 shrink-0 rounded-full border px-3 text-xs ${searchAllFolders?"border-primary bg-primary text-primary-foreground":"border-border bg-background"}`}>
              {searchAllFolders?"По всем папкам":"Только эта папка"}
            </button>}
          </div>
          {parseNoteQuery(searchTerm,searchFilter).filter==="locked"&&<p className="px-1 text-xs text-muted-foreground">Защита отдельных заметок пока не добавлена.</p>}
        </div>}

      </div>

      {hydrated && status !== "error" && filteredNotes.length === 0 ? (
        <main
          className="mx-auto w-full min-h-0 max-w-xl flex-1 overflow-y-auto overscroll-contain px-4 pb-5 pt-4 [-webkit-overflow-scrolling:touch]"
          style={{ marginBottom: "var(--wave-bottom-nav-occlusion, 104px)" }}
        >
          {searchOpen ? <p className="py-8 text-center text-sm text-muted-foreground">Совпадений не найдено</p> : <NativeAdCard slotKey="home-first" />}
          {searchOpen&&selected.size>0&&<div className="flex flex-wrap items-center justify-center gap-2 text-xs">
            <span aria-live="polite">Вне результатов выбрано: {selected.size}</span>
            <button type="button" className="rounded-md border border-border px-3 py-2"
              onClick={()=>setSelected(new Set())}>Снять всё ({selected.size})</button>
          </div>}
        </main>
      ) : (
        <main ref={notesViewportRef} className="mx-auto w-full min-h-0 max-w-xl flex-1 overflow-y-auto overscroll-contain px-4 pb-5 pt-4 [-webkit-overflow-scrolling:touch]" style={{ marginBottom: "var(--wave-bottom-nav-occlusion, 104px)" }}>
          {!hydrated ? (
            <LoadingState />
          ) : status === "error" ? (
            <DatabaseErrorState message={databaseError} />
          ) : (
            <>
              {!searchOpen&&nativeReminderSummary.total>nativeReminderSummary.activeCount&&<p role="status" className="mb-2 rounded-lg border border-border p-2 text-xs text-muted-foreground">
                В очереди {nativeReminderSummary.total} напоминаний. Android активирует ближайшие {nativeReminderSummary.activeCount}, следующие подключаются автоматически.
              </p>}
              {!searchOpen&&dueNotes.length>0&&<section aria-label="Просроченные напоминания"
                className="mb-3 rounded-xl border border-amber-400/30 bg-secondary/50 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold">Напоминания к выполнению ({reminderPreview.overdueTotal})</h2>
                  <button type="button" className="rounded-lg px-2 py-1 text-xs text-primary"
                    onClick={()=>{setSearchAllFolders(false);setSearchOpen(true);setSearchFilter("overdue");setSearchTerm("");}}>
                    Показать все
                  </button>
                </div>
                <button type="button" className="mb-2 mr-2 rounded-lg border border-border px-3 py-2 text-xs"
                  disabled={copyBusy||transferBusy} onClick={()=>reminderWithHistory(()=>completeOverdueReminders(activeFolder==="all"?"all":[...scopedFolderIds]),"Завершено напоминаний")}>
                  Выполнить все просроченные
                </button>
                <button type="button" className="mb-2 rounded-lg border border-border px-3 py-2 text-xs"
                  disabled={copyBusy||transferBusy} onClick={()=>reminderWithHistory(()=>snoozeOverdueReminders(activeFolder==="all"?"all":[...scopedFolderIds],snoozeReminderTime("hour")),"Напоминания перенесены на 1 час")}>
                  Отложить все просроченные на 1 час
                </button>
                <div className="space-y-2">
                  {dueNotes.map(note=><div key={note.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-background/70 p-2">
                    <button type="button" onClick={()=>openNote(note)}
                      className="min-w-0 flex-1 text-left text-xs">
                      <span className="block truncate font-semibold">{note.title}</span>
                      <span className="text-muted-foreground">{reminderLabel(note.reminderAt)}</span>
                    </button>
                    <select disabled={copyBusy||transferBusy} aria-label={"Отложить напоминание: "+note.title}
                      className="max-w-32 rounded-md border border-border bg-background px-1 py-2 text-xs"
                      defaultValue="" onChange={event=>{
                        const value=event.target.value as ReminderSnooze;
                        if(value)changeDueReminder(note.id,value);
                        event.target.value="";
                      }}>
                      <option value="" disabled>Отложить</option>
                      <option value="quarter">15 минут</option>
                      <option value="hour">1 час</option>
                      <option value="threeHours">3 часа</option>
                      <option value="tomorrow">Завтра 09:00</option>
                      <option value="threeDays">Через 3 дня</option>
                      <option value="week">Через неделю</option>
                    </select>
                    <button type="button" disabled={copyBusy||transferBusy} onClick={()=>finishDueReminder(note)}
                      className="rounded-md border border-border px-2 py-2 text-xs">Готово</button>
                    <button type="button" disabled={copyBusy||transferBusy} onClick={()=>changeDueReminder(note.id,"clear")}
                      className="rounded-md border border-border px-2 py-2 text-xs">Снять</button>
                  </div>)}
                </div>
                <p className="mt-2 text-[11px] text-muted-foreground">Android-уведомления доступны после разрешения в системе. Энергосбережение телефона может немного задерживать их.</p>
              </section>}
              {filteredNotes.length>12&&<FolderPageControls page={pagedNotes.page} pageCount={pagedNotes.pageCount}
                from={pagedNotes.from} to={pagedNotes.to} total={pagedNotes.total} size={folderPageSize}
                onPageChange={changeFolderPage} onSizeChange={changeFolderPageSize}/>}
              {!searchOpen&&upcomingNotes.length>0&&<section aria-label="Ближайшие напоминания"
                className="mb-3 rounded-xl border border-border bg-secondary/40 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold">Скоро напомнить ({reminderPreview.upcomingTotal})</h2>
                  <button type="button" className="rounded-lg px-2 py-1 text-xs text-primary"
                    onClick={()=>{setSearchAllFolders(false);setSearchOpen(true);setSearchFilter("upcoming");setSearchTerm("");}}>
                    Показать все
                  </button>
                </div>
                <div className="space-y-1">
                  {upcomingNotes.map(note=><div key={note.id}
                    className="flex min-h-11 flex-wrap items-center gap-2 rounded-lg bg-background/70 px-3 py-2 text-xs">
                    <button type="button" onClick={()=>openNote(note)} className="min-w-0 flex-1 text-left">
                      <span className="block truncate font-medium">{note.title}</span>
                      <span className="text-muted-foreground">{reminderLabel(note.reminderAt)}</span>
                    </button>
                    <select aria-label={"Перенести ближайшее напоминание: "+note.title}
                      disabled={copyBusy||transferBusy}
                      className="max-w-32 rounded-md border border-border bg-background px-1 py-2 text-xs"
                      defaultValue="" onChange={event=>{
                        const value=event.target.value as ReminderSnooze;
                        if(value)changeDueReminder(note.id,value);
                        event.target.value="";
                      }}>
                      <option value="" disabled>Перенести</option>
                      <option value="hour">Через 1 час</option>
                      <option value="tomorrow">Завтра 09:00</option>
                      <option value="week">Через неделю</option>
                    </select>
                    <button type="button" disabled={copyBusy||transferBusy} onClick={()=>changeDueReminder(note.id,"clear")}
                      aria-label={"Снять ближайшее напоминание: "+note.title}
                      className="rounded-md border border-border px-2 py-2">Снять</button>
                  </div>)}
                </div>
              </section>}
              {!exportDialog&&shareProgress&&<section role="status" aria-label="Подготовка передачи заметок" className="mb-2 grid gap-2 rounded-lg border p-2 text-xs">
                <span>{shareProgress.handoff?"Файл передан системному меню":shareProgress.cancelling?"Отмена подготовки…":"Подготовлено: "+shareProgress.done+" из "+shareProgress.total}</span>
                <progress className="w-full" max={shareProgress.total} value={shareProgress.done}/>
                <button type="button" disabled={shareProgress.handoff||shareProgress.cancelling} className="rounded-md border p-2"
                  onClick={()=>{if(shareOperation.current?.cancel())setShareProgress(current=>current?{...current,cancelling:true}:current);}}>Отменить передачу</button>
              </section>}
              {pagedNotes.items.length>0&&<div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                <button type="button" className="rounded-md border border-border px-2 py-1.5"
                  onClick={()=>setSelected(current=>selectFolderPage(current,pagedNotes.items,true))}
                  disabled={pagedNotes.items.every(note=>selected.has(note.id))}>Выбрать страницу</button>
                {selectionSummary.onPage>0&&selectionSummary.onPage<pagedNotes.items.length&&<button type="button" className="rounded-md border border-border px-2 py-1.5"
                  onClick={()=>setSelected(current=>invertFolderPageSelection(current,pagedNotes.items))}>Инвертировать выбор страницы</button>}
                {pagedNotes.pageCount>1&&<button type="button" className="rounded-md border border-border px-2 py-1.5"
                  disabled={selectionSummary.onPage+selectionSummary.otherPages===filteredNotes.length}
                  onClick={()=>setSelected(current=>selectFolderPage(current,filteredNotes,true))}>Выбрать все результаты ({filteredNotes.length})</button>}
                {pagedNotes.pageCount>1&&selectionSummary.onPage+selectionSummary.otherPages>0&&<button type="button" className="rounded-md border border-border px-2 py-1.5"
                  onClick={()=>setSelected(current=>selectFolderPage(current,filteredNotes,false))}>Снять выбор результатов</button>}
                {pagedNotes.items.some(note=>selected.has(note.id))&&<button type="button"
                  className="rounded-md border border-border px-2 py-1.5"
                  onClick={()=>setSelected(current=>selectFolderPage(current,pagedNotes.items,false))}>Снять выбор страницы</button>}
                {selected.size>0&&<button type="button" className="rounded-md border border-border px-2 py-1.5"
                  onClick={()=>setSelected(new Set())}>Снять всё ({selected.size})</button>}
                {selected.size>0&&<span aria-live="polite" className="text-muted-foreground">Всего выбрано: {selected.size} · на странице: {selectionSummary.onPage}{selectionSummary.otherPages>0?" · на других страницах: "+selectionSummary.otherPages:""}{selectionSummary.outsideResults>0?" · вне результатов: "+selectionSummary.outsideResults:""}</span>}
                {previousSelectedPage!==undefined&&<button type="button" aria-label="Предыдущая страница с выбранными заметками"
                  className="rounded-md border border-border px-2 py-1.5"
                  onClick={()=>changeFolderPage(previousSelectedPage)}>← Выбранные: {previousSelectedPage}</button>}
                {nextSelectedPage!==undefined&&<button type="button" aria-label="Следующая страница с выбранными заметками"
                  className="rounded-md border border-border px-2 py-1.5"
                  onClick={()=>changeFolderPage(nextSelectedPage)}>Выбранные: {nextSelectedPage} →</button>}
                {selectionSummary.outsideResults>0&&<button type="button" className="rounded-md border border-border px-2 py-1.5"
                  onClick={()=>setSelected(current=>retainFolderResultSelection(current,filteredNotes))}>Снять выбор вне результатов</button>}
              </div>}
              <NotesGrid view={view} notes={pagedNotes.items} orderNotes={searchOpen?pagedNotes.items:filteredNotes} selected={selected} searchQuery={searchOpen?searchTerm:""} onToggle={toggleSelected} onOpen={openNote}
              onPin={pinCardWithHistory} pinDisabled={copyBusy||transferBusy||status!=="ready"}
              onMove={(id,target,followId)=>{
                try{
                  if(!searchOpen)movedCardPageRef.current={id:followId,folder:activeFolder};
                  const changed=reorderWithHistory(()=>moveNoteBefore(id,target),"Порядок заметок сохранён",[id,target]);
                  if(!changed)movedCardPageRef.current=null;
                }catch(error){movedCardPageRef.current=null;toast.error(error instanceof Error?error.message:"Не удалось переместить");}
              }} />
              {pagedNotes.pageCount>1&&<FolderPageControls page={pagedNotes.page} pageCount={pagedNotes.pageCount}
                from={pagedNotes.from} to={pagedNotes.to} total={pagedNotes.total} size={folderPageSize}
                onPageChange={changeFolderPage} onSizeChange={changeFolderPageSize}/>}

            </>
          )}
        </main>
      )}

      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent side="left" aria-describedby={undefined}
          className="flex max-w-[min(22rem,90vw)] flex-col overflow-hidden pt-[max(3rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <SheetHeader><SheetTitle>Папки Wave Notes</SheetTitle></SheetHeader>
          <div className="mt-3 shrink-0 space-y-2">
            <div className="flex items-center gap-2">
              <Input aria-label="Поиск папки" placeholder="Найти папку…" value={drawerQuery}
                maxLength={80} onChange={event=>setDrawerQuery(event.target.value)}/>
              {drawerQuery&&<button type="button" aria-label="Очистить поиск папки" className="shrink-0 rounded-lg border px-3 py-2 text-xs" onClick={()=>setDrawerQuery("")}>×</button>}
            </div>
            {activeFolder!=="all"&&<nav aria-label="Путь текущей папки" className="flex flex-wrap items-center gap-1 break-words text-xs text-muted-foreground">
              {drawerBreadcrumbs.map((folder,index)=><Fragment key={folder.id}>
                {index>0&&<span aria-hidden="true">/</span>}
                <button type="button" aria-current={folder.id===activeFolder?"page":undefined} disabled={folder.id===activeFolder}
                  className="min-w-0 break-words rounded-md px-1 py-1 text-left underline disabled:no-underline disabled:font-semibold"
                  onClick={()=>{setActiveFolder(folder.id);setDrawerOpen(false);setDrawerQuery("");}}>{localizedFolderName(folder)}</button>
              </Fragment>)}
            </nav>}
            <button type="button" aria-label="Создать папку в текущем разделе" className="w-full rounded-lg border px-3 py-2 text-left text-xs"
              onClick={()=>{setDrawerOpen(false);setDrawerQuery("");setFolderParentSearch("");setFolderDialog({mode:"add",value:"",parentId:activeFolder});}}>{activeFolder==="all"?"+ Новая папка":"+ Новая подпапка"}</button>
            {activeFolder!=="all"&&<button type="button" aria-label="Перейти в родительскую папку"
              className="w-full rounded-lg border px-3 py-2 text-left text-xs"
              onClick={()=>{const current=folders.find(folder=>folder.id===activeFolder);
                const parent=current?folderParent(current):"all";
                setActiveFolder(folders.some(folder=>folder.id===parent)?parent:"all");
                setDrawerOpen(false);setDrawerQuery("");
              }}>↑ Родительская папка</button>}
            <div className="flex flex-wrap gap-2 text-xs">
              <button type="button" className="rounded-lg border px-3 py-2 disabled:opacity-40" disabled={drawerSearching} onClick={()=>setDrawerCollapsed(new Set(folders.filter(f=>f.id!=="all").map(f=>f.id)))}>Свернуть все</button>
              <button type="button" className="rounded-lg border px-3 py-2 disabled:opacity-40" disabled={drawerSearching} onClick={()=>setDrawerCollapsed(new Set())}>Развернуть все</button>
              {activeFolder!=="all"&&<>
                <button type="button" className="rounded-lg border px-3 py-2 disabled:opacity-40" disabled={drawerSearching}
                  onClick={revealDrawerActive}>Показать текущую</button>
                <button type="button" className="rounded-lg border px-3 py-2 disabled:opacity-40" disabled={drawerSearching}
                  onClick={()=>setDrawerCollapsed(current=>expandFolderBranch(folders,current,activeFolder))}>Развернуть ветку</button>
                <button type="button" className="rounded-lg border px-3 py-2 disabled:opacity-40" disabled={drawerSearching}
                  onClick={()=>setDrawerCollapsed(current=>collapseFolderBranch(folders,revealFolderPath(folders,current,activeFolder),activeFolder))}>Свернуть ветку</button>
              </>}
            </div>
          </div>
          <nav aria-label="Дерево папок" className="mt-3 min-h-0 flex-1 space-y-1 overflow-y-auto">
            {drawerRows.map(({folder,depth,hasChildren,path})=>{
              const count=countsByFolder.get(folder.id)??0;
              const expanded=drawerSearching||!drawerCollapsed.has(folder.id);
              return <div key={folder.id} className="flex min-h-11 w-full items-center gap-1 rounded-xl"
                style={{paddingLeft:(depth*14)+"px"}}>
                {hasChildren&&folder.id!=="all"
                  ? <button type="button" aria-label={(expanded?"Свернуть":"Развернуть")+" подпапки: "+localizedFolderName(folder)}
                      aria-expanded={expanded} disabled={drawerSearching}
                      onClick={()=>setDrawerCollapsed(current=>{const next=new Set(current);if(next.has(folder.id))next.delete(folder.id);else next.add(folder.id);return next;})}
                      className="grid h-10 w-8 shrink-0 place-items-center rounded-lg border border-border disabled:opacity-40">{expanded?"▾":"▸"}</button>
                  : <span className="w-8 shrink-0" aria-hidden="true"/>}
                <button type="button" aria-current={activeFolder===folder.id?"page":undefined}
                  ref={element=>{if(element)drawerFolderButtons.current.set(folder.id,element);else drawerFolderButtons.current.delete(folder.id);}}
                  onKeyDown={event=>{
                    if(event.ctrlKey||event.altKey||event.metaKey||event.shiftKey)return;
                    const key=event.key;
                    if(event.nativeEvent.isComposing)return;
                    if(key==="ArrowLeft"||key==="ArrowRight"){
                      const action=drawerFolderHorizontalAction(drawerRows,drawerCollapsed,folder.id,key,drawerSearching);
                      if(!action)return;
                      event.preventDefault();event.stopPropagation();
                      if(action.kind==="focus"){
                        const button=drawerFolderButtons.current.get(action.id);
                        if(button){button.focus();button.scrollIntoView({block:"nearest",inline:"nearest"});}
                      }else setDrawerCollapsed(current=>{const next=new Set(current);if(action.kind==="expand")next.delete(action.id);else next.add(action.id);return next;});
                      return;
                    }
                    if(key!=="ArrowUp"&&key!=="ArrowDown"&&key!=="Home"&&key!=="End")return;
                    const target=drawerFolderFocusTarget(drawerRows,folder.id,key);
                    const button=target?drawerFolderButtons.current.get(target):undefined;
                    if(button){event.preventDefault();event.stopPropagation();button.focus();button.scrollIntoView({block:"nearest",inline:"nearest"});}
                  }}
                  title={path}
                  onClick={()=>{setActiveFolder(folder.id);setDrawerOpen(false);setDrawerQuery("");}}
                  className={"flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 rounded-xl px-2 py-2 text-left text-sm "+
                    (activeFolder===folder.id?"bg-primary text-primary-foreground":"hover:bg-secondary")}>
                  <span className="min-w-0 break-words">{localizedFolderName(folder)}{drawerSearching&&folder.id!=="all"&&<span className="block text-[10px] opacity-75">{path}</span>}</span>
                  <span className="shrink-0 rounded-md border border-current/20 px-1.5 text-xs">{count}</span>
                </button>
              </div>;
            })}
            {!drawerRows.some(row=>row.folder.id!=="all")&&drawerSearching&&<p className="p-3 text-xs text-muted-foreground">Папки не найдены</p>}
          </nav>
        </SheetContent>
      </Sheet>
      <Dialog open={Boolean(previewProgress)} onOpenChange={open=>{if(!open&&previewOperation.current?.cancel())setPreviewProgress(previous=>previous?{...previous,cancelling:true}:previous);}}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader><DialogTitle>Проверка файла Wave Notes</DialogTitle></DialogHeader>
          <div role="status" className="grid gap-2 text-sm">
            <span>{previewProgress?.cancelling?"Отмена проверки…":previewProgress?.total?"Проверено: "+previewProgress.done+" из "+previewProgress.total:"Чтение архива…"}</span>
            {previewProgress?.total?<progress className="w-full" max={previewProgress.total} value={previewProgress.done}/>:<progress className="w-full"/>}
          </div>
          <p className="text-xs text-muted-foreground">До подтверждения импорта заметки и вложения не записываются.</p>
          <DialogFooter><Button variant="outline" disabled={previewProgress?.cancelling} onClick={()=>{if(previewOperation.current?.cancel())setPreviewProgress(previous=>previous?{...previous,cancelling:true}:previous);}}>Отменить проверку</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(incomingBundle)} onOpenChange={open=>{if(!open&&!transferBusy)setIncomingBundle(null)}}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader><DialogTitle>Получить несколько заметок Wave Notes</DialogTitle></DialogHeader>
          <p className="text-xs text-muted-foreground">Архив проверен. Выбранные заметки будут сохранены отдельными копиями за одно действие. Исходные версии не заменяются.</p>
          <label className="grid gap-1 text-xs">Папка для полученных копий
            <select aria-label="Папка для полученных копий" disabled={transferBusy} value={receiveFolder} onChange={event=>setReceiveFolder(event.target.value)} className="w-full rounded-lg border border-border bg-background px-2 py-2 text-sm">
              {!folders.some(item=>item.id===receiveFolder)&&<option value={receiveFolder} disabled>Папка недоступна</option>}
              {folderNavigationRows(folders).map(({folder,path})=><option key={folder.id} value={folder.id}>{folder.id==="all"?localizedFolderName(folder):path}</option>)}
            </select>
          </label>
          <Input aria-label="Поиск заметок в полученном архиве" placeholder="Название заметки…" maxLength={100}
            value={bundleQuery} disabled={transferBusy} onChange={event=>setBundleQuery(event.target.value)}/>
          <select aria-label="Фильтр полученного архива" value={bundleFilter} disabled={transferBusy}
            className="w-full rounded-lg border border-border bg-background px-2 py-2 text-xs"
            onChange={event=>{const value=event.target.value;setBundleFilter(value==="new"||value==="existing"||value==="note"||value==="pdf"||value==="media"||value==="plain"||value==="photos"||value==="audio"||value==="multiple"?value:"all");}}>
            <option value="all">Все заметки</option><option value="new">Только новые</option>
            <option value="existing">Есть сохранённая версия</option><option value="note">Текстовые заметки</option><option value="pdf">PDF</option>
            <option value="media">С фото или аудио</option><option value="photos">С фотографиями</option><option value="audio">С аудиозаписями</option><option value="plain">Текстовые без фото и аудио</option>
            <option value="multiple">Несколько версий одной заметки</option>
          </select>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span aria-live="polite">Выбрано: {bundleSelection.size} из {incomingBundle?.entries.length??0}</span>
            <button type="button" disabled={transferBusy} onClick={()=>setBundleSelection(new Set(incomingBundle?.entries.map((_,i)=>i)??[]))}>Выбрать все</button>
            <button type="button" disabled={transferBusy} onClick={()=>setBundleSelection(new Set())}>Снять выбор</button>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span aria-live="polite">В фильтре: {visibleBundleSelected} из {visibleBundleRows.length}; вне фильтра: {bundleSelection.size-visibleBundleSelected}</span>
            <button type="button" disabled={transferBusy||!visibleBundleRows.length}
              onClick={()=>setBundleSelection(current=>new Set([...current,...visibleBundleRows.map(row=>row.index)]))}>Выбрать показанные</button>
            <button type="button" disabled={transferBusy||!visibleBundleSelected}
              onClick={()=>setBundleSelection(current=>{const next=new Set(current);visibleBundleRows.forEach(row=>next.delete(row.index));return next;})}>Снять показанные</button>
            {visibleBundleSelected>0&&visibleBundleSelected<visibleBundleRows.length&&<button type="button" disabled={transferBusy}
              onClick={()=>setBundleSelection(current=>invertWaveBundleSelection(incomingBundle?.entries.length??0,current,visibleBundleRows.map(row=>row.index)))}>Инвертировать показанные</button>}
            {bundleSelection.size>visibleBundleSelected&&<button type="button" disabled={transferBusy}
              onClick={()=>setBundleSelection(current=>new Set(visibleBundleRows.filter(row=>current.has(row.index)).map(row=>row.index)))}>Снять выбор вне фильтра</button>}
          </div>
          <p className="text-xs text-muted-foreground" aria-live="polite">В выбранных: заметки {bundleSummary.notes}, PDF {bundleSummary.pdf}, фото {bundleSummary.photos}, аудио {bundleSummary.audio}</p>
          <div className="max-h-48 overflow-y-auto rounded-xl border border-border p-3 text-sm">
            {!visibleBundleRows.length&&<p className="text-xs text-muted-foreground">Нет заметок по этому фильтру</p>}
            {visibleBundleRows.map(({entry,index,existing,localVersions,archiveVersions})=>
              <label key={index} className="flex items-start gap-2 break-words py-2">
                <input type="checkbox" disabled={transferBusy} checked={bundleSelection.has(index)}
                  onChange={event=>{const checked=event.target.checked;setBundleSelection(current=>{const next=new Set(current);if(checked)next.add(index);else next.delete(index);return next;});}}/>
                <span className="min-w-0">{index+1}. {entry.title}
                  <span className="block text-xs text-muted-foreground">{entry.kind==="pdf"?"PDF":"Заметка"} · фото {entry.imageCount} · аудио {entry.audioCount}</span>
                  {entry.modifiedAt!=null&&<span className="block text-xs text-muted-foreground">Изменено: {new Date(entry.modifiedAt).toLocaleString()}</span>}
                  {existing&&<span className="block text-xs text-muted-foreground">Версий на устройстве: {localVersions}; оригиналы сохранятся</span>}
                  {archiveVersions>1&&<span className="block text-xs text-muted-foreground">Версий этой заметки в архиве: {archiveVersions}</span>}
                </span>
              </label>)}
          </div>
          <p className="text-xs text-muted-foreground">Скрытые ответы Tape не выводятся в просмотре. При ошибке импорта ни одна новая заметка не будет записана.</p>
          {importProgress&&<div role="status" className="grid gap-2 text-xs">
            <span>{importProgress.cancelling?"Отмена и очистка временных вложений…":"Подготовлено заметок: "+importProgress.done+" из "+importProgress.total}</span>
            <progress className="w-full" max={Math.max(1,importProgress.total)} value={importProgress.done}/>
            <Button variant="outline" disabled={importProgress.cancelling} onClick={cancelImport}>Отменить импорт</Button>
          </div>}
          <DialogFooter>
            <Button variant="outline" disabled={transferBusy} onClick={()=>setIncomingBundle(null)}>Отмена</Button>
            <Button disabled={transferBusy||!bundleSelection.size} onClick={()=>void doImportBundle()}>{bundleSelection.size===incomingBundle?.entries.length?"Получить все заметки":"Получить выбранные"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(incomingWave)} onOpenChange={open=>{if(!open&&!transferBusy)setIncomingWave(null)}}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader><DialogTitle>Получить заметку Wave Notes</DialogTitle></DialogHeader>
          <p className="text-sm">{incomingWave?.title}</p>
          <label className="grid gap-1 text-xs">Папка для полученных копий
            <select aria-label="Папка для полученных копий" disabled={transferBusy} value={receiveFolder} onChange={event=>setReceiveFolder(event.target.value)} className="w-full rounded-lg border border-border bg-background px-2 py-2 text-sm">
              {!folders.some(item=>item.id===receiveFolder)&&<option value={receiveFolder} disabled>Папка недоступна</option>}
              {folderNavigationRows(folders).map(({folder,path})=><option key={folder.id} value={folder.id}>{folder.id==="all"?localizedFolderName(folder):path}</option>)}
            </select>
          </label>
          {returnCandidates.length>1&&incomingWave?.kind!=="pdf"&&<label className="grid gap-1 text-xs">С какой сохранённой версией сравнить
            <select aria-label="Выбрать исходную версию" disabled={transferBusy} value={returnedOriginal?.id??""} onChange={event=>setReturnTarget(event.target.value)} className="w-full rounded-lg border border-border bg-background px-2 py-2 text-sm">
              <option value="" disabled>Выберите версию</option>
              {returnCandidates.map(note=><option key={note.id} value={note.id}>{note.title} · {folderDisplayPath(folders,note.folderId??"all")} · {new Date(note.updatedAt).toLocaleString()}</option>)}
            </select>
          </label>}
          {incomingWave&&<div className="rounded-xl border border-border bg-secondary/40 p-3 text-xs">
            <p className="font-medium">Предварительный просмотр файла</p>
            {incomingWave.preview&&<p className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">{incomingWave.preview}</p>}
            <p className="mt-1 text-muted-foreground">Вложения: фото {incomingWave.imageCount}, аудио {incomingWave.audioCount}</p>
            {incomingWave.modifiedAt&&<p className="mt-1 text-muted-foreground">В файле изменено: {new Date(incomingWave.modifiedAt).toLocaleString()}</p>}
            {returnedOriginal&&incomingWave&&incomingWave.kind==="note"&&<>
              <p className="mt-1 font-medium">{returnedNoteComparison(returnedOriginal,incomingWave)}</p>
              {returnedMetadataDifferences(returnedOriginal,incomingWave).map(change=><p key={change} className="mt-1 text-muted-foreground">{change}</p>)}
              <div className="mt-2 rounded-lg border border-border p-2">
                <p className="font-medium">Моя сохранённая версия</p>
                <p className="break-words">{returnedOriginal.title}</p>
                <p className="mt-1 whitespace-pre-wrap break-words text-muted-foreground">{returnedLocalPreview(returnedOriginal)||"Нет видимого текста"}</p>
              </div>
              {visibleDifference&&<details className="mt-2 rounded-lg border border-border p-2">
                <summary className="cursor-pointer font-medium">Первое различие видимого текста</summary>
                <p className="mt-1 break-words">Моя версия: {visibleDifference.local||"Конец текста"}</p>
                <p className="mt-1 break-words">Из файла: {visibleDifference.received||"Конец текста"}</p>
              </details>}
              {tailDifference&&!visibleDifference&&<details className="mt-2 rounded-lg border border-border p-2">
                <summary className="cursor-pointer font-medium">Различие в конце длинного текста</summary>
                <p className="mt-1 break-words">Моя версия: {tailDifference.local}</p>
                <p className="mt-1 break-words">Из файла: {tailDifference.received}</p>
              </details>}
              <p className="mt-1 text-muted-foreground">Показаны только фрагменты видимого текста. При объединении или замене сохраняется резервная версия.</p>
            </>}
            {returnedOriginal&&<p className="mt-1 text-muted-foreground">На устройстве изменено: {new Date(returnedOriginal.updatedAt).toLocaleString()}</p>}
            <p className="mt-1 text-muted-foreground">Скрытые Tape-ответы не показываются в предварительном просмотре.</p>
          </div>}
          <p className="text-xs text-muted-foreground">
            {returnedOriginal ? "Найдена исходная заметка. Можно сохранить копию, объединить обе версии или заменить исходную с созданием резервной копии." : returnCandidates.length>1?"Найдено несколько версий. Выберите нужную для сравнения или сохраните отдельную копию.":"Исходная заметка не найдена. Полученный файл будет сохранён отдельно; другие заметки не изменятся."}
          </p>
          {importProgress&&<div role="status" className="grid gap-2 text-xs">
            <span>{importProgress.cancelling?"Отмена и очистка временных вложений…":"Подготовлено заметок: "+importProgress.done+" из "+importProgress.total}</span>
            <progress className="w-full" max={Math.max(1,importProgress.total)} value={importProgress.done}/>
            <Button variant="outline" disabled={importProgress.cancelling} onClick={cancelImport}>Отменить импорт</Button>
          </div>}
          <DialogFooter>
            <Button variant="outline" disabled={transferBusy} onClick={()=>setIncomingWave(null)}>Отмена</Button>
            <Button disabled={transferBusy} onClick={()=>void doImportWave("copy")}>Сохранить копию</Button>
            {returnedOriginal?.kind!=="pdf"&&returnedOriginal&&<>
              <Button variant="outline" disabled={transferBusy} onClick={()=>void doImportWave("combine")}>Объединить</Button>
              <Button variant="destructive" disabled={transferBusy} onClick={()=>void doImportWave("replace")}>Заменить с резервной копией</Button>
            </>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={exportDialog} onOpenChange={open=>{if(!transferBusy)setExportDialog(open)}}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader><DialogTitle>{selectedNotes.length===1?"Экспорт заметки":"Экспорт заметок в ZIP"}</DialogTitle></DialogHeader>
          {selectedNotes.length>1&&<p className="text-xs text-muted-foreground">Выбрано {selectedNotes.length}. Каждый файл будет в выбранном формате, общий предел архива 80 МБ.</p>}
          <p className="text-sm text-muted-foreground">Выберите формат копии. Галочка в редакторе по-прежнему сохраняет заметку только внутри Wave Notes.</p>
          <div className="grid gap-2">
            <Button disabled={transferBusy} variant="outline" onClick={()=>void doExportSelected("txt")}>TXT — простой текст</Button>
            <Button disabled={transferBusy} variant="outline" onClick={()=>void doExportSelected("html")}>HTML — текст с оформлением</Button>
            <Button disabled={transferBusy} variant="outline" onClick={()=>void doExportSelected("docx")}>Word (.docx) — редактируемый документ</Button>
            <Button disabled={transferBusy} variant="outline" onClick={()=>void doExportSelected("png")}>PNG — изображение заметки</Button>
            <Button disabled={transferBusy} variant="outline" onClick={()=>void doExportSelected("pdf")}>PDF — многостраничный документ</Button>
          </div>
          {shareProgress&&<section role="status" aria-label="Подготовка экспорта" className="grid gap-2 rounded-lg border p-2 text-xs">
            <span>{shareProgress.handoff?"Файл передан системному меню":shareProgress.cancelling?"Отмена подготовки…":"Подготовлено: "+shareProgress.done+" из "+shareProgress.total}</span>
            <progress className="w-full" max={shareProgress.total} value={shareProgress.done}/>
            <Button type="button" variant="outline" disabled={shareProgress.handoff||shareProgress.cancelling}
              onClick={()=>{if(shareOperation.current?.cancel())setShareProgress(current=>current?{...current,cancelling:true}:current);}}>Отменить экспорт</Button>
          </section>}
          <p className="text-xs text-muted-foreground">PNG сохраняет читаемый текст, но не интерактивные элементы. Для полного оформления и вложений используйте .wnote.</p>
        </DialogContent>
      </Dialog>
      <Dialog open={positionTarget!==null} onOpenChange={open=>{if(!open)setPositionTarget(null);}}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader><DialogTitle>Переместить заметки на позицию</DialogTitle></DialogHeader>
          <p className="text-xs text-muted-foreground">Внутри одной папки и группы закрепления. Выбранные заметки останутся в прежнем относительном порядке.</p>
          <label className="grid gap-1 text-sm">Начальная позиция группы (1–{positionTarget?.max??1})
            <Input aria-label="Позиция выбранных заметок" inputMode="numeric" value={positionDraft} onChange={event=>setPositionDraft(event.target.value)} maxLength={String(positionTarget?.max??1).length}/>
          </label>
          <Button disabled={!positionTarget||exactFolderPageNumber(positionDraft,positionTarget.max)===null||copyBusy||transferBusy} onClick={()=>{
            if(!positionTarget)return;
            const target=positionTarget,position=exactFolderPageNumber(positionDraft,target.max);
            if(position===null)return;
            try{
              if(searchOpen||target.folder!==activeFolder||target.sort!==sort||selected.size!==target.ids.length||target.ids.some(id=>!selected.has(id)))throw Error("Выбор или сортировка изменились. Откройте окно заново.");
              const liveGroup=selectedReorderGroup(notes,target.ids);
              if(!liveGroup||liveGroup.group.length!==target.group.length||liveGroup.group.some((note,i)=>note.id!==target.group[i]))throw Error("Порядок изменился. Откройте окно заново.");
              const changed=reorderSelectedWithHistory(()=>moveSelectedNotesToPosition(target.ids,position,target.group,target.groupFolder,target.pinned),"Порядок заметок сохранён");
              if(changed){setPositionTarget(null);setSelected(new Set());}
              else toast("Порядок не изменился. Проверьте позицию и выбор.");
            }catch(error){toast.error(error instanceof Error?error.message:"Не удалось изменить порядок");}
          }}>Переместить</Button>
        </DialogContent>
      </Dialog>
      <Dialog open={colorDialog} onOpenChange={open=>{setColorDialog(open);if(!open)colorTarget.current=[];}}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader><DialogTitle>Цвет карточки</DialogTitle></DialogHeader>
          <p className="text-xs text-muted-foreground">Изменяется только карточка снаружи, цвет листа внутри заметки остаётся прежним.</p>
          <p className="text-xs text-muted-foreground">{cardColorState===null?"Выбраны карточки разных цветов":cardColorState?"Текущий цвет: "+cardColorState:"Стандартный цвет карточки"} · {selectedNotes.length} шт.</p>
          <div className="grid grid-cols-5 gap-3">
            {["", "#FDE68A", "#DCE8E1", "#DCE6F3", "#FFE1D7", "#EDE0F7", "#303947", "#293D33", "#3A3046", "#EFE8DF"].map(color=>
              <button type="button" key={color} aria-label={color?"Выбрать цвет "+color:"Вернуть стандартный цвет"}
                aria-pressed={selectedNotes.length>0&&cardColorState===color}
                disabled={!selectedNotes.length||copyBusy||transferBusy||cardColorState===color}
                onClick={()=>applySelectedCardColor(color)}
                className="h-11 rounded-xl border border-border shadow-sm"
                style={{backgroundColor:color||"#1D222B"}}>{!color&&<span className="text-xs text-white">Сброс</span>}</button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <input type="color" aria-label="Свой цвет карточки" value={normalizedCardColor(customCardColor)??"#FDE68A"} onChange={event=>setCustomCardColor(event.target.value)} className="h-10 w-12 shrink-0"/>
            <input aria-label="Код цвета карточки" title="HEX: #RGB или #RRGGBB" value={customCardColor} maxLength={7} onChange={event=>setCustomCardColor(event.target.value)}
              onKeyDown={event=>{
                if(event.key!=="Enter"||event.nativeEvent.isComposing||event.keyCode===229)return;
                event.preventDefault();
                const next=normalizedCardColor(customCardColor);
                if(next&&next!==cardColorState&&!copyBusy&&!transferBusy&&selectedNotes.length)applySelectedCardColor(next);
              }} className="min-w-0 flex-1 rounded-md border border-border bg-background px-2 py-2 text-xs"/>
            <Button disabled={copyBusy||transferBusy||!selectedNotes.length||!normalizedCardColor(customCardColor)||normalizedCardColor(customCardColor)===cardColorState} onClick={()=>applySelectedCardColor(customCardColor.toUpperCase())}>Применить</Button>
          </div>
          {normalizedCardColor(customCardColor)&&<div aria-label="Предпросмотр цвета карточки" className="rounded-xl border p-3 text-sm" style={{backgroundColor:normalizedCardColor(customCardColor)!,color:noteCardColors(normalizedCardColor(customCardColor)!).ink}}>
            <span className="font-medium">Заголовок заметки</span>
            <span className="block text-xs" style={{color:noteCardColors(normalizedCardColor(customCardColor)!).muted}}>Текст заметки</span>
          </div>}
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(reminderTarget)} onOpenChange={open=>{if(!open)setReminderTarget(null);}}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader><DialogTitle>Напоминания: {reminderTarget?.length??0} заметок</DialogTitle></DialogHeader>
          <p className="text-xs text-muted-foreground">Назначить одну дату и повтор для всех выбранных заметок, включая заметки без напоминаний. Старые расписания можно восстановить отменой.</p>
          <label className="grid gap-1 text-xs">Дата и время
            <input type="datetime-local" aria-label="Дата выбранных напоминаний" value={reminderDate}
              onChange={event=>setReminderDate(event.target.value)} className="min-w-0 rounded-lg border border-border bg-background p-2 text-sm"/>
          </label>
          <label className="grid gap-1 text-xs">Повтор
            <select aria-label="Повтор выбранных напоминаний" value={reminderRepeat??""}
              onChange={event=>setReminderRepeat(event.target.value==="daily"?"daily":event.target.value==="weekly"?"weekly":undefined)}
              className="rounded-lg border border-border bg-background p-2 text-sm">
              <option value="">Без повтора</option><option value="daily">Ежедневно</option><option value="weekly">Еженедельно</option>
            </select>
          </label>
          <p className="text-xs text-muted-foreground">Android использует очередь напоминаний: ближайшие 64 активны одновременно, остальные подключаются автоматически. Системные ограничения могут задерживать уведомления.</p>
          <DialogFooter>
            <button type="button" className="rounded-lg border px-3 py-2 text-sm" onClick={()=>setReminderTarget(null)}>Отмена</button>
            <button type="button" disabled={copyBusy||transferBusy||status!=="ready"}
              className="rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground disabled:opacity-40"
              onClick={saveSelectedReminderDialog}>Сохранить</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={copyBusy&&!copyTarget} onOpenChange={()=>{}}>
        <DialogContent className="max-w-sm rounded-2xl" onEscapeKeyDown={event=>event.preventDefault()} onInteractOutside={event=>event.preventDefault()}>
          <DialogHeader><DialogTitle>Создание независимых копий</DialogTitle></DialogHeader>
          <p className="text-xs text-muted-foreground">Оригиналы останутся без изменений. Копии сохраняются вместе после подготовки всех вложений.</p>
          <div className="grid gap-2 text-xs" role="status">
            <span>{copyProgress.cancelling?"Отмена и очистка временных файлов…":"Подготовлено копий: "+copyProgress.done+" из "+copyProgress.total}</span>
            <progress className="w-full" max={Math.max(1,copyProgress.total)} value={copyProgress.done}/>
            <button type="button" disabled={copyProgress.cancelling}
              className="rounded-lg border border-border px-3 py-2 disabled:opacity-40"
              onClick={cancelNoteCopy}>Отменить копирование</button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(copyTarget)} onOpenChange={open=>{if(!open&&!copyBusy){setCopyTarget(null);setCopySearch("");}}}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader><DialogTitle>Создать копии в папке ({copyTarget?.length??0})</DialogTitle></DialogHeader>
          <p className="text-xs text-muted-foreground">Оригиналы и их папки останутся без изменений. Копии получат независимые вложения.</p>
          {copyTarget?.length===1&&<label className="grid gap-1 text-xs">Количество независимых копий
            <select aria-label="Количество копий в папке" value={copyCount} disabled={copyBusy}
              className="rounded-lg border border-border bg-background p-2 text-sm"
              onChange={event=>setCopyCount(event.target.value==="3"?3:event.target.value==="2"?2:1)}>
              <option value={1}>1 копия</option><option value={2}>2 копии</option><option value={3}>3 копии</option>
            </select>
          </label>}
          <Input aria-label="Найти папку для копий" placeholder="Поиск папки…" maxLength={80}
            value={copySearch} disabled={copyBusy} onChange={event=>setCopySearch(event.target.value)}/>
          <div className="max-h-64 space-y-1 overflow-y-auto">
            {folderNavigationRows(folders,new Set(),copySearch).map(({folder,path})=><button key={folder.id} type="button"
              disabled={copyBusy||transferBusy||status!=="ready"}
              className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm hover:bg-secondary disabled:opacity-40"
              onClick={()=>{
                if(!copyTarget||selectedNotes.length!==selected.size||!noteCopySelectionMatches(copyTarget,selectedNotes)){
                  toast.error("Выбранные заметки изменились. Откройте копирование заново.");return;
                }
                void duplicateSelectedNote(copyCount,folder.id);
              }}>{folder.id==="all"?localizedFolderName(folder):path}</button>)}
          </div>
          {copyBusy&&<div className="grid gap-2 text-xs" role="status">
            <span>{copyProgress.cancelling?"Отмена и очистка временных файлов…":"Подготовлено копий: "+copyProgress.done+" из "+copyProgress.total}</span>
            <progress className="w-full" max={Math.max(1,copyProgress.total)} value={copyProgress.done}/>
            <button type="button" disabled={copyProgress.cancelling}
              className="rounded-lg border border-border px-3 py-2 disabled:opacity-40"
              onClick={cancelNoteCopy}>Отменить копирование</button>
          </div>}
        </DialogContent>
      </Dialog>
      <Dialog open={moveDialog} onOpenChange={open=>{setMoveDialog(open);if(!open){setMoveSearch("");moveTarget.current=[];}}}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader><DialogTitle>{selectedNotes.length>1?"Переместить заметки ("+selectedNotes.length+")":"Переместить заметку"}</DialogTitle></DialogHeader>
          {selectedNotes.length>1&&<p className="text-xs text-muted-foreground">Все выбранные заметки, включая другие страницы, будут перемещены в одну папку. Действие можно отменить.</p>}
          <Input aria-label="Найти папку для переноса" placeholder="Поиск папки…" maxLength={80}
            value={moveSearch} onChange={event=>setMoveSearch(event.target.value)}/>
          <div className="max-h-64 space-y-1 overflow-y-auto">
            {folderNavigationRows(folders,new Set(),moveSearch).map(({folder,path})=><button type="button" key={folder.id}
              disabled={!selectedNotes.length||copyBusy||transferBusy||selectedNotes.every(note=>(note.folderId??"all")===folder.id)}
              onClick={()=>{
              try{
                if(!folderExists(folder.id))throw Error("Папка больше не существует. Выберите другую.");
                const expected=moveTarget.current;
                if(expected.length!==selectedNotes.length||expected.some(entry=>!selected.has(entry.id)))
                  throw Error("Выбор заметок изменился. Откройте перенос заново.");
                assertNoteCardSelection("folderId",expected);
                const count=cardWithHistory("folderId",folder.id,()=>moveSelectedNotesToFolder(selectedNotes.map(note=>note.id),folder.id),"Перемещено заметок: ");
                if(count){moveTarget.current=[];setSelected(new Set());setMoveDialog(false);setMoveSearch("");}
                else toast("Заметки уже в этой папке");
              }
              catch(error){toast.error(error instanceof Error?error.message:"Не удалось переместить");}
            }} className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm hover:bg-secondary"
              title={folderDisplayPath(folders,folder.id)}><span className="min-w-0 flex-1 break-words">{path==="ALL"?localizedFolderName(folder):path}</span>
              <span className="ml-auto shrink-0 pl-2 text-xs text-muted-foreground">{selectedNotes.every(note=>(note.folderId??"all")===folder.id)?"Текущая":selectedNotes.filter(note=>(note.folderId??"all")!==folder.id).length+" к переносу"}</span></button>)}
            {!folderNavigationRows(folders,new Set(),moveSearch).some(r=>r.folder.id!=="all")&&moveSearch.trim()&&
              <p className="px-3 py-2 text-xs text-muted-foreground">Папки не найдены</p>}
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={!!folderDialog} onOpenChange={open=>{if(!open){setFolderDialog(null);setFolderParentSearch("");}}}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle>{folderDialog?.mode === "rename" ? t("rename") : t("new_folder")}</DialogTitle>
          </DialogHeader>
          <Input
            autoFocus
            placeholder={t("folder_name")}
            value={folderDialog?.value ?? ""}
            onChange={(event) => setFolderDialog((current) => (current ? { ...current, value: event.target.value } : current))}
            onKeyDown={(event) => {
              if (event.key === "Enter"&&!event.nativeEvent.isComposing) {event.preventDefault();saveFolderDialog();}
            }}
          />
          <div className="space-y-2">
            <Input aria-label="Найти родительскую папку" placeholder="Поиск родительской папки…"
              value={folderParentSearch} maxLength={80}
              onChange={event=>setFolderParentSearch(event.target.value)}/>
            <label className="block text-xs">Родительская папка
              <select aria-label="Родительская папка"
                value={folderDialogParent}
                onChange={event=>setFolderDialog(current=>current?{...current,parentId:event.target.value}:current)}
                className="mt-1 w-full rounded-lg border border-border bg-background p-2 text-sm">
                {parentPickerRows.map(({folder,path})=>
                    <option key={folder.id} value={folder.id}>{folder.id==="all"?localizedFolderName(folder):path}</option>)}
              </select>
            </label>
            <p className="break-words text-xs text-muted-foreground" aria-label="Будущий путь папки">{folderDialogParent==="all"?"":folderDisplayPath(folders,folderDialogParent)+" / "}{folderDialog?.value.trim()||"Новая папка"}</p>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => {setFolderDialog(null);setFolderParentSearch("");}}>
              {t("cancel")}
            </Button>
            <Button onClick={saveFolderDialog} disabled={!folderDialog?.value.trim()}>
              {t("save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={renameValue !== null} onOpenChange={(open) => !open && setRenameValue(null)}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle>{t("rename")}</DialogTitle>
          </DialogHeader>
          <Input
            autoFocus
            value={renameValue ?? ""}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => {if(e.key==="Enter"&&!e.nativeEvent.isComposing&&e.keyCode!==229&&renameValue?.trim()){e.preventDefault();document.getElementById("rename-save")?.click();}}}
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRenameValue(null)}>{t("cancel")}</Button>
            <Button
              id="rename-save"
              disabled={!renameValue?.trim()}
              onClick={() => {
                const target=renameTarget.current,title=renameValue?.trim();
                if(!target||!title||copyLock.current||transferLock.current)return;
                try{
                  if(renameNoteIfTitle(target.id,target.title,title)){
                    const {id,title:before}=target;
                    recordListAction({label:"Название заметки",undo:()=>renameNoteIfTitle(id,title,before),
                      redo:()=>renameNoteIfTitle(id,before,title)},"Название сохранено");
                  }
                  renameTarget.current=null;setRenameValue(null);setSelected(new Set());
                }catch(error){toast.error(error instanceof Error?error.message:"Не удалось переименовать заметку");}
              }}
            >
              {t("save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent className="max-w-xs rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-center">{t("delete")} ({selected.size})?</DialogTitle>
          </DialogHeader>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Button variant="secondary" className="rounded-full" onClick={() => setConfirmDelete(false)}>
              {t("cancel")}
            </Button>
            <Button
              variant="destructive"
              className="rounded-full"
              onClick={() => {
                try {
                  deleteSelectedNotes([...selected]);
                  setSelected(new Set());
                  setConfirmDelete(false);
                } catch (error) {
                  toast.error(error instanceof Error ? error.message : "Ошибка удаления");
                }
              }}
            >
              {t("delete")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <BottomNav />
    </div>
  );
}

function TopContextMenu({
  open,
  onOpenChange,
  view,
  sort,
  onSort,
  onCreateNote,
  onCreateChecklist,
  onCreateFolder,
  onImportPdf,
  onImportWave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  view: ViewMode;
  sort: SortMode;
  onSort: (value:SortMode) => void;
  onCreateNote: () => void;
  onCreateChecklist: () => void;
  onCreateFolder: () => void;
  onImportPdf: () => void;
  onImportWave: () => void;
}) {
  const t = useT();
  const [expanded, setExpanded] = useState<"view" | "sort" | null>(null);
  useEffect(() => { if (!open) setExpanded(null); }, [open]);
  
  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={t("menu")}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-secondary/60 text-foreground transition-colors hover:bg-secondary active:scale-95"
        >
          <MoreVertical className="h-5 w-5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} collisionPadding={12} className="w-56 origin-top-right rounded-2xl">
        <DropdownMenuItem onClick={onCreateNote} className="gap-2 py-2.5">
          <Plus className="h-4 w-4 text-primary" />
          {t("add_note")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onCreateChecklist} className="gap-2 py-2.5">
          <ListChecks className="h-4 w-4 text-primary"/>
          Создать список дел
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onCreateFolder} className="gap-2 py-2.5">
          <FolderPlus className="h-4 w-4 text-primary" />
          {t("add_folder")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onImportPdf} className="gap-2 py-2.5">
          <FileType2 className="h-4 w-4 text-destructive" />
          {t("add_pdf")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onImportWave} className="gap-2 py-2.5">
          <FileInput className="h-4 w-4 text-primary"/>
          Получить заметку Wave Notes
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <button type="button" aria-expanded={expanded === "view"} aria-controls="wave-view-options"
          onClick={() => setExpanded(v => v === "view" ? null : "view")}
          className="flex w-full items-center justify-between rounded-lg px-2 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground hover:bg-secondary/60">
          {t("view")} <ChevronDown aria-hidden="true" className={`h-4 w-4 transition-transform duration-150 ${expanded === "view" ? "rotate-180" : ""}`}/>
        </button>
        {expanded === "view" && (
          <div id="wave-view-options" className="pl-2">
            <ViewItem current={view} value="list" label={t("list")} icon={<List className="h-4 w-4" />} />
            <ViewItem current={view} value="grid" label={t("grid")} icon={<LayoutGrid className="h-4 w-4" />} />
            <ViewItem current={view} value="table" label={t("table")} icon={<Table2 className="h-4 w-4" />} />
          </div>
        )}
        <button type="button" aria-expanded={expanded === "sort"} aria-controls="wave-sort-options"
          onClick={() => setExpanded(v => v === "sort" ? null : "sort")}
          className="flex w-full items-center justify-between rounded-lg px-2 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground hover:bg-secondary/60">
          {t("sort")} <ChevronDown aria-hidden="true" className={`h-4 w-4 transition-transform duration-150 ${expanded === "sort" ? "rotate-180" : ""}`}/>
        </button>
        {expanded === "sort" && (
          <div id="wave-sort-options" className="pl-2">
            <SortItem current={sort} onChoose={onSort} value="created" label={t("by_created")} icon={<CalendarPlus className="h-4 w-4" />} />
            <SortItem current={sort} onChoose={onSort} value="updated" label={t("by_updated")} icon={<CalendarClock className="h-4 w-4" />} />
            <SortItem current={sort} onChoose={onSort} value="alpha" label={t("alpha")} icon={<ArrowDownAZ className="h-4 w-4" />} />
            <SortItem current={sort} onChoose={onSort} value="manual" label="Мой порядок" icon={<List className="h-4 w-4" />} />
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function folderDepth(folders:readonly Folder[],id:string):number{
 let depth=0,current=id;const seen=new Set<string>();
 while(!seen.has(current)){
  seen.add(current);
  const folder=folders.find(x=>x.id===current);
  const parent=folder?.parentId;
  if(!parent||parent==="all")break;
  depth++;current=parent;
 }
 return depth;
}

function TopFolderTabs({
  folders,
  activeFolder,
  getLabel,
  onSelect,
  onRename,
  onDelete,
}: {
  folders: Folder[];
  activeFolder: string;
  getLabel: (folder: Folder) => string;
  onSelect: (folderId: string) => void;
  onRename: (folder: Folder) => void;
  onDelete: (folder: Folder) => void;
}) {
  const allFolder = folders.find((folder) => folder.id === "all");
  const [collapsed,setCollapsed]=useState<Set<string>>(()=>new Set());
  const treeFolders = folders.filter(folder=>folder.id!=="all"&&
    !folderAncestors(folders,folder.id).slice(0,-1).some(parent=>collapsed.has(parent.id)));
  const hasChildren=(id:string)=>folders.some(folder=>folderParent(folder)===id);
  const toggleCollapsed=(id:string)=>{
    setCollapsed(current=>{const next=new Set(current);if(next.has(id))next.delete(id);else next.add(id);return next;});
    // Keep the currently selected folder accessible if its ancestor closes.
    if(id!==activeFolder&&descendantFolderIds(folders,id).has(activeFolder))onSelect(id);
  };

  return (
    <div className="mt-3 mb-1 flex items-center gap-2 pl-3 pr-0">
      {/* "ALL" is pinned to the left edge; sibling tabs slide underneath it. */}
      {allFolder && (
        <FolderTab
          key={allFolder.id}
          folder={allFolder}
          label={getLabel(allFolder)}
          active={activeFolder === allFolder.id}
          onSelect={() => onSelect(allFolder.id)}
          onRename={() => onRename(allFolder)}
          onDelete={() => onDelete(allFolder)}
          className="sticky left-0 z-10 bg-background"
        />
      )}
      <div
        className="no-scrollbar relative flex min-w-0 flex-1 items-center gap-2 overflow-x-auto overflow-y-hidden overscroll-x-contain pr-3 [touch-action:pan-x]"
        role="tablist"
        aria-label="Notes folders"
      >
        {treeFolders.map((folder) => (
          <div key={folder.id} className="flex shrink-0 items-center gap-0.5">
            {hasChildren(folder.id)&&
              <button type="button" aria-label={(collapsed.has(folder.id)?"Развернуть":"Свернуть")+" подпапки: "+getLabel(folder)}
                aria-expanded={!collapsed.has(folder.id)}
                onClick={()=>toggleCollapsed(folder.id)} className="grid h-9 w-7 shrink-0 place-items-center rounded-md border border-border text-xs">
                {collapsed.has(folder.id)?"▸":"▾"}
              </button>}
            <FolderTab
              folder={folder}
              label={("↳ ".repeat(Math.min(4,folderDepth(folders,folder.id)))+getLabel(folder))}
              active={activeFolder === folder.id}
              onSelect={() => onSelect(folder.id)}
              onRename={() => onRename(folder)}
              onDelete={() => onDelete(folder)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function FolderTab({
  folder,
  label,
  active,
  onSelect,
  onRename,
  onDelete,
  className,
}: {
  folder: Folder;
  label: string;
  active: boolean;
  onSelect: () => void;
  onRename: () => void;
  onDelete: () => void;
  className?: string;
}) {
  const t = useT();
  const [menuOpen, setMenuOpen] = useState(false);

  // The "ALL" tab is immune to long-press / delete actions.
  const canModify = folder.id !== "all";
  const canRename = !isSystemFolder(folder.id);

  const longPress = useLongPress({
    delay: 450,
    onLongPress: () => {
      if (!canModify) return;
      if (navigator.vibrate) navigator.vibrate(15);
      setMenuOpen(true);
    },
    onClick: () => onSelect(),
  });

  return (
    <div className={`relative flex h-9 shrink-0 items-center ${className ?? ""}`}>
      <button
        type="button"
        role="tab"
        aria-selected={active}
        {...longPress}
        onContextMenu={(event) => {
          if (!canModify) return;
          event.preventDefault();
          setMenuOpen(true);
        }}
        className={`box-border m-0 inline-flex h-9 items-center justify-center border-solid leading-none select-none rounded-full border px-4 text-xs font-semibold uppercase tracking-wider transition-colors active:scale-95 ${
          active
            ? "border-primary bg-primary text-primary-foreground"
            : "border-border bg-secondary/40 text-muted-foreground hover:bg-secondary"
        }`}
      >
        {label}
      </button>

      <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
        <DialogContent className="w-[min(19rem,calc(100vw-2.5rem))] max-w-[19rem] rounded-2xl p-5">
          <div className="text-center">
            <div className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-destructive/15">
              <Trash2 className="h-5 w-5 text-destructive" />
            </div>
            <h2 className="mt-3 font-display text-base font-semibold">{t("delete")}?</h2>
            <p className="mt-1 truncate text-xs text-muted-foreground">{label}</p>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              className="h-10 rounded-xl text-sm"
              onClick={() => setMenuOpen(false)}
            >
              {t("cancel")}
            </Button>
            <Button
              variant="destructive"
              className="h-10 rounded-xl text-sm"
              onClick={() => {
                setMenuOpen(false);
                onDelete();
              }}
            >
              {t("delete")}
            </Button>
          </div>

          {canRename && (
            <button
              type="button"
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs text-muted-foreground hover:bg-secondary"
              onClick={() => {
                setMenuOpen(false);
                onRename();
              }}
            >
              <Pencil className="h-3.5 w-3.5 text-primary" />
              {t("rename")}
            </button>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}


function ViewItem({ current, value, label, icon }: { current: ViewMode; value: ViewMode; label: string; icon: React.ReactNode }) {
  const active = current === value;
  return (
    <DropdownMenuItem onClick={() => setView(value)} className={`gap-2 py-2.5 ${active ? "text-primary" : ""}`}>
      {icon}
      {label}
      {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-primary" />}
    </DropdownMenuItem>
  );
}

function SortItem({ current, value, label, icon,onChoose }: { current: SortMode; value: SortMode; label: string; icon: React.ReactNode;onChoose:(value:SortMode)=>void }) {
  const active = current === value;
  return (
    <DropdownMenuItem onClick={() => onChoose(value)} className={`gap-2 py-2.5 ${active ? "text-primary" : ""}`}>
      {icon}
      {label}
      {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-primary" />}
    </DropdownMenuItem>
  );
}

function FolderPageControls({page,pageCount,from,to,total,size,onPageChange,onSizeChange}:{
  page:number;pageCount:number;from:number;to:number;total:number;
  size:FolderNotePageSize;
  onPageChange:(page:number)=>void;onSizeChange:(size:FolderNotePageSize)=>void;
}){
 return <nav aria-label="Страницы раздела" className="my-3 rounded-xl border border-border bg-card/50 p-2"
   onKeyDown={event=>{
     if(event.nativeEvent.isComposing||event.keyCode===229||event.ctrlKey||event.altKey||event.metaKey||event.shiftKey||!(event.target instanceof HTMLButtonElement))return;
     const next=folderPageKeyboardTarget(page,pageCount,event.key);
     if(next!==null){event.preventDefault();event.stopPropagation();if(next!==page)onPageChange(next);}
   }}>
   <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
     <span>Страница {page} из {pageCount} · {from}–{to} из {total}</span>
     <label className="flex shrink-0 items-center gap-1">
       <span className="sr-only">Сколько заметок на странице</span>
       <select aria-label="Сколько заметок на странице" value={size}
         onChange={e=>onSizeChange(Number(e.target.value) as FolderNotePageSize)}
         className="rounded-lg border border-border bg-background px-1 py-2 text-xs">
         {FOLDER_NOTE_PAGE_SIZES.map(s=><option key={s} value={s}>{s} шт.</option>)}
       </select>
     </label>
   </div>
   {pageCount>1&&<div className="mt-2 flex justify-center gap-2">
     <button type="button" className="min-h-10 min-w-10 rounded-lg border px-2 disabled:opacity-30"
       aria-label="Первая страница раздела" disabled={page<=1} onClick={()=>onPageChange(1)}>«</button>
     <button type="button" className="min-h-10 min-w-10 rounded-lg border px-2 disabled:opacity-30"
       aria-label="Предыдущая страница раздела" disabled={page<=1} onClick={()=>onPageChange(page-1)}>‹</button>
     <button type="button" className="min-h-10 min-w-10 rounded-lg border px-2 disabled:opacity-30"
       aria-label="Следующая страница раздела" disabled={page>=pageCount} onClick={()=>onPageChange(page+1)}>›</button>
     <button type="button" className="min-h-10 min-w-10 rounded-lg border px-2 disabled:opacity-30"
       aria-label="Последняя страница раздела" disabled={page>=pageCount} onClick={()=>onPageChange(pageCount)}>»</button>
      <input type="text" inputMode="numeric" maxLength={String(pageCount).length} defaultValue={page} key={page+":"+pageCount}
        aria-label="Перейти на страницу раздела" title="Введите номер страницы и нажмите Enter"
        className="h-10 w-16 rounded-lg border border-border bg-background px-1 text-center text-xs"
        onKeyDown={event=>{
          if(event.nativeEvent.isComposing||event.keyCode===229)return;
          if(event.key==="Escape"){event.preventDefault();event.currentTarget.value=String(page);event.currentTarget.blur();}
          else if(event.key==="Enter"){event.preventDefault();event.currentTarget.blur();}
        }}
        onBlur={event=>{
          const next=exactFolderPageNumber(event.currentTarget.value,pageCount);
          if(next!==null&&Number.isSafeInteger(next)&&next>=1&&next<=pageCount){
            if(next!==page)onPageChange(next);
          }else event.currentTarget.value=String(page);
        }}/>
   </div>}
   {pageCount>1&&<div aria-label="Ближайшие страницы раздела" className="mt-2 flex justify-center gap-1">
     {folderPageShortcuts(page,pageCount).map(number=><button type="button" key={number} aria-label={"Страница раздела "+number} aria-current={number===page?"page":undefined}
       className={`min-h-9 min-w-9 rounded-lg border px-2 text-xs ${number===page?"bg-primary text-primary-foreground":""}`} onClick={()=>{if(number!==page)onPageChange(number);}}>{number}</button>)}
   </div>}
 </nav>;
}

function NotesGrid({
  view,
  notes,
  orderNotes,
  selected,
  searchQuery,
  onToggle,
  onOpen,
  onMove,
  onPin,
  pinDisabled,
}: {
  view: ViewMode;
  notes: Note[];
  orderNotes: readonly Note[];
  selected: Set<string>;
  searchQuery:string;
  onToggle: (id: string) => void;
  onOpen: (note: Note) => void;
  onMove: (sourceId:string,targetId:string,followId:string) => void;
  onPin:(note:Note)=>void;
  pinDisabled:boolean;
}) {
  const neighbourIndex=useMemo(()=>noteOrderNeighborIndex(orderNotes),[orderNotes]);
  return (
    <div className={view === "grid"
      ? "grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4"
      : view === "table"
        ? "flex flex-col gap-2"
        : "flex flex-col gap-3 md:grid md:grid-cols-2 md:gap-4 lg:grid-cols-3"}>
      <div className="col-span-full min-w-0"><NativeAdCard slotKey="home-first" /></div>
      {notes.map((note, index) => {
        // Arrow controls use the entire unfiltered folder view, not just
        // the current page. Search retains the old visible-page boundary.
        const neighbours=neighbourIndex.get(note.id)??{};
        return <Fragment key={note.id}>
          <NoteCard
            searchQuery={searchQuery}
            note={note}
            view={view}
            selected={selected.has(note.id)}
            selectionMode={selected.size > 0}
            onToggle={() => onToggle(note.id)}
            onOpen={() => onOpen(note)}
            onPin={()=>onPin(note)} pinDisabled={pinDisabled}
            onMove={targetId=>onMove(note.id,targetId,note.id)}
            canMoveUp={!!neighbours.previous}
            canMoveDown={!!neighbours.next}
            onMoveUp={()=>{if(neighbours.previous)onMove(note.id,neighbours.previous,note.id);}}
            onMoveDown={()=>{if(neighbours.next)onMove(neighbours.next,note.id,note.id);}}
          />
          {(index + 1) % 5 === 0 && (
            <div className="col-span-full min-w-0">
              <NativeAdCard slotKey={`home-after-${Math.floor((index + 1) / 5) * 5}`} />
            </div>
          )}
        </Fragment>;
      })}
    </div>
  );
}

function LoadingState() {
  return (
    <div className="mx-auto mt-16 flex max-w-sm flex-col items-center text-center">
      <div className="h-10 w-10 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
    </div>
  );
}

function DatabaseErrorState({ message }: { message: string | null }) {
  return (
    <div className="mx-auto mt-16 max-w-sm rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-center">
      <h2 className="font-display text-lg font-semibold text-destructive">Storage error</h2>
      <p className="mt-2 text-sm text-muted-foreground">{message ?? "Local notes storage could not be opened."}</p>
    </div>
  );
}
