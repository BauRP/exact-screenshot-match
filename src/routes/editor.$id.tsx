import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { saveAudioFile, deleteAudioFile, audioIdsInHtml } from "@/lib/audio-files";
import { ColorGrid, PALETTE } from "@/components/ColorGrid";
import {NEW_NOTE_INK,editorBackground,editorInk} from "@/lib/note-appearance";
import { opaquePaperPreview } from "@/lib/note-caret-color";
import {useTheme} from "@/lib/theme";
import {parseReminderInput,toReminderInput,reminderPresetTime,type ReminderRepeat} from "@/lib/note-reminders";
import { nativeAudioAvailable, startNativeAudio, stopNativeAudio, cancelNativeAudio } from "@/lib/native-audio";
import {requestNativeReminderPermission} from "@/lib/native-reminders";
import {
  ArrowLeft,
  LoaderCircle,
  Type,
  Palette,
  CaseUpper,
  Highlighter,
  Star,
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Undo2,
  Redo2,
  Mic,
  Square,
  Search,
  X,
  ChevronUp,
  ChevronDown,
  ListChecks,
  WandSparkles,
  Grid3X3,
  Blocks,
  Quote,
  BookOpen,
  EyeOff,
  CalendarDays,
  ImagePlus,
  Camera,
  PenTool,
  ListTree,
} from "lucide-react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TextStyle } from "@tiptap/extension-text-style";
import { Color, FontSize } from "@tiptap/extension-text-style";
import Underline from "@tiptap/extension-underline";
import Link from "@tiptap/extension-link";
import FontFamily from "@tiptap/extension-font-family";
import {
  createNote,
  getNote,
  nextDefaultNoteTitle,
  updateNote,
  saveDraftAfterExternalChange,
  resolveEditorPlacement,
  type Note,
  useHydrated,
  useNotes,
} from "@/lib/notes-store";
import { Button } from "@/components/ui/button";
import {Dialog,DialogContent,DialogFooter,DialogHeader,DialogTitle} from "@/components/ui/dialog";
import {Input} from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { AutoLinkExtras } from "@/lib/editor-extensions";
import { AudioNote } from "@/components/editor/AudioNode";
import { WaveImage } from "@/components/editor/WaveImage";
import { WaveDrawing } from "@/components/editor/WaveDrawing";
import {WaveBlockDrag} from "@/components/editor/WaveBlockDrag";
import {WavePageBreak} from "@/lib/wave-page-break";
import {WaveTextDirection,setWaveTextDirection} from "@/lib/wave-text-direction";
import {collectNoteOutline,filterNoteOutline,outlineOnPage,currentOutlinePosition,type OutlineFilter,notePagePositions,noteCurrentPage,renameCurrentPage,normalizePageLabel,pageDisplayNames,findNamedPages} from "@/lib/note-outline";
import {moveSelectedWaveBlock,moveWaveBlocksToAdjacentPage,moveWaveBlocksToPage,copyWaveBlocksToPage,moveWaveBlocksToPageEdge,liftSelectedWaveBlocks,wrapSelectedWaveBlocks,nestSelectedWaveBlock,duplicateSelectedWaveBlock,setSelectedCalloutKind,applySelectedCallout,unwrapSelectedCallout,transferWaveBlocksToNewPage,moveContainingWaveSection,duplicateContainingWaveSection,moveWaveBlocksToSectionEdge} from "@/lib/wave-block-motion";
import {navigateWavePage,duplicateCurrentPage,duplicateCurrentPageMultiple,moveCurrentPage,moveCurrentPageToEdge,moveCurrentPageToIndex,insertBlankPageAfter,insertBlankPagesAfter,insertBlankPageBefore,insertBlankPagesBefore,mergeCurrentPageWithPrevious,mergeCurrentPageWithNext,mergeFollowingWavePages,mergePrecedingWavePages,removeAllEmptyPages,removeEmptyCurrentPage,splitPageAtCaret,splitPageBeforeBlock,validWavePageRange,mergeWavePageRange,duplicateWavePageRange,moveWavePageRange,removeEmptyWavePageRange,splitWavePageByBlocks,splitWavePageByMeasuredHeight,splitOversizedWaveParagraph,splitOversizedWaveContainer,isLivePageInput,isLivePageDeletion,mergeFittingAutoPage,rememberNotePage,restoreRememberedNotePage,type WavePageRangeAction} from "@/lib/wave-page-actions";
import {revealOutlinePosition} from "@/lib/wave-outline-navigation";
import { saveImageFile,deleteImageFile,imageIdsInHtml } from "@/lib/image-files";
import {verifiedNoteImage,takeNotePhoto,clipboardImage,droppedImage} from "@/lib/note-image-import";
import {safeBrowserClipboardHtml,structuredPlainClipboardHtml,structuredMarkdownClipboardHtml,literalPlainClipboardHtml} from "@/lib/wave-smart-paste";
import {DOMParser as PMDOMParser,type Node as PMNode} from "@tiptap/pm/model";
import {TextSelection} from "@tiptap/pm/state";
import {captureWaveFormatSelection,resolveWaveFormatSelection,refreshWaveFormatSelection,selectedWaveTextStyle,type WaveFormatSelection} from "@/lib/wave-format-selection";
import { useFolders, folderExists, type Folder } from "@/lib/folders-store";
import {folderNavigationRows} from "@/lib/folder-navigation";
import {matchingSlashCommands,nextSlashIndex,jumpSlashIndex,slashAtSelection,slashBlankPages,slashNestedSection,confirmedSlashDeletion} from "@/lib/wave-slash-commands";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useT } from "@/lib/i18n";
import { APP_FONTS, fontNameFromCss } from "@/lib/app-fonts";
import { InNoteSearch, noteSearchKey, findWords } from "@/lib/in-note-search";
import {replaceOneInNote,replaceAllInNote} from "@/lib/wave-find-replace";
import { readEditorPreferences,saveEditorPreferences,toolbarPreset,toolbarVisibilityPatch,moveToolbarTool,moveToolbarToolToPosition,TOOLBAR_TOOLS,EDITOR_PREFS_CHANGED,SPELLCHECK_LANGUAGES,validSpellcheckLanguage,editorSpellcheckLang,type EditorTool } from "@/lib/editor-preferences";
import { WaveChecklistItem, type CheckShape } from "@/lib/wave-checklist";
import {setAllChecklistItems,checklistCounts} from "@/lib/wave-checklist-batch";
import {setSelectedChecklistShape,setSelectedTasksDone,continueSelectedListItem,insertEmptyListItems,insertUncheckedChecklistBefore,insertUncheckedChecklistAfter,insertUncheckedChecklistRowsAfter,insertUncheckedChecklistRowsBefore,continueSelectedChecklistRows,convertSelectedChecklistBlocks,convertSelectedListItemsToTasks,convertSelectedTasksToList,continueSelectedOrdinaryListRows,selectedSectionTaskCounts,setSelectedSectionTasksDone,currentPageTaskCounts,setCurrentPageTasksDone} from "@/lib/wave-checklist-actions";
import {setAllFoldSections,setFoldSectionsToDepth,setCurrentPageFoldSections,setSelectedFoldSubsections,setSelectedFoldBranch,countFoldSections,canInsertWaveFold} from "@/lib/wave-section-batch";
import {elapsedRecordingSeconds,formatAudioTime} from "@/lib/wave-audio-position";
import { PAPER_MOODS,PAPER_RULES,paperAppearance,paperEditorAppearance,paperCaretColor,paperTextContrast,paperRuleDescription,paperMoodBackground,rememberedSolidPaperColor,solidPaperColorForSave,type PaperMood,type PaperRule } from "@/lib/note-paper";
import { WaveCallout, WaveFold, WaveTape, closeRevealedTape, removeSelectedTape, hideSelectedTape, type CalloutKind } from "@/lib/wave-blocks";
import {openExternalUrl,normalizedSafeNoteLink,captureNoteLinkSelection,editSelectedNoteLink,savedNoteLinkForOpen,type NoteLinkSelection} from "@/lib/external-links";
import {hasMeaningfulNoteContent} from "@/lib/note-content";

export const Route = createFileRoute("/editor/$id")({
  head: () => ({ meta: [
    { title: "Note editor — Wave Notes" },
    { name: "description", content: "Write and format a note in Wave Notes." },
    { property: "og:title", content: "Note editor — Wave Notes" },
    { property: "og:description", content: "Write and format a note in Wave Notes." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  validateSearch: (search: Record<string, unknown>) => ({
    folder: typeof search.folder === "string" ? search.folder : undefined,
    ...(search.template === "checklist" ? {template:"checklist" as const} : {}),
  }),
  component: EditorPage,
});

const FONTS = APP_FONTS.map(font => ({label:font.name,value:font.css}));

const SIZES = [8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 32, 36, 40, 44, 48];


function EditorPage() {
  const { id } = Route.useParams();
  const notes = useNotes(); // subscribe
  const hydrated = useHydrated();
  const navigate = useNavigate();
  const t = useT();
  const folders = useFolders();
  // Recompute when notes list changes (e.g. after title/body edits from elsewhere)
  // "new" is a draft that exists only in memory until the checkmark is tapped.
  const isNew = id === "new";
  const { folder: folderParam, template } = Route.useSearch();
  const appliedTemplate=useRef(false);
  const note = useMemo(
    () => (isNew ? undefined : (notes.find((n) => n.id === id) ?? getNote(id))),
    [id, isNew, hydrated, notes],
  );

  const [title, setTitle] = useState(note?.title ?? "");
  const [pinned, setPinnedLocal] = useState(!!note?.pinned);
  const [reminderAt,setReminderAt]=useState<string>(()=>toReminderInput(note?.reminderAt));
  const [reminderRepeat,setReminderRepeat]=useState<ReminderRepeat|"none">(note?.reminderRepeat??"none");
  const [folderId, setFolderId] = useState<string>(
    note?.folderId ?? folderParam ?? "all",
  );
  const [editorFolderQuery,setEditorFolderQuery]=useState("");
  const [recording, setRecording] = useState(false);
  const [recordingSeconds,setRecordingSeconds]=useState(0);
  const [savingAudio,setSavingAudio]=useState(false);
  const recordingStartedAt=useRef(0);
  useEffect(()=>{
    if(!recording){setRecordingSeconds(0);return;}
    const tick=()=>setRecordingSeconds(elapsedRecordingSeconds(recordingStartedAt.current,performance.now()));
    tick();
    const timer=window.setInterval(tick,250);
    return ()=>window.clearInterval(timer);
  },[recording]);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const nativeRecordingRef = useRef(false);
  const [startingAudio,setStartingAudio]=useState(false);
  const startingAudioRef=useRef(false);
  const discardingRef=useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  // Recording is not committed to the note until the binary is safely stored.
  const recordingWriteRef = useRef<Promise<void> | null>(null);
  const settleRecordingRef = useRef<{ resolve: () => void; reject: (reason?: unknown) => void } | null>(null);
  const createdAudioIdsRef=useRef(new Set<string>());
  const createdImageIdsRef=useRef(new Set<string>());
  const pendingImagesRef=useRef(new Set<Promise<void>>());
  const enqueueImageRef=useRef<((load:()=>Promise<Blob>)=>void)|null>(null);
  const imageSessionRef=useRef(true);
  const committedNoteRef=useRef(false);
  const cleanupNewAudio=async(keep: string[] = [])=>{
    const retained=new Set(keep);
    const removed=[...createdAudioIdsRef.current].filter(id=>!retained.has(id));
    await Promise.allSettled(removed.map(id=>deleteAudioFile(id)));
    createdAudioIdsRef.current=new Set([...createdAudioIdsRef.current].filter(id=>retained.has(id)));
  };
  const savingRef = useRef(false);
  const [saving,setSaving] = useState(false);
  const [externalConflict,setExternalConflict]=useState(false);
  const [findOpen,setFindOpen]=useState(false);
  const [outlineOpen,setOutlineOpen]=useState(false);
  const [outlineQuery,setOutlineQuery]=useState("");
  const [outlineFilter,setOutlineFilter]=useState<OutlineFilter>("all");
  const [outlineCurrentPage,setOutlineCurrentPage]=useState(false);
  const [findQuery,setFindQuery]=useState("");
  const [findReplacement,setFindReplacement]=useState("");
  const [findActive,setFindActive]=useState(0);
  const [checkShape,setCheckShape]=useState<CheckShape>("square");
  const [prefs,setPrefs]=useState(()=>readEditorPreferences());
  const [toolbarMoveTarget,setToolbarMoveTarget]=useState<EditorTool>("audio");
  useEffect(()=>{
    const refresh=()=>setPrefs(readEditorPreferences());
    window.addEventListener(EDITOR_PREFS_CHANGED,refresh);
    window.addEventListener("storage",refresh);
    return ()=>{window.removeEventListener(EDITOR_PREFS_CHANGED,refresh);window.removeEventListener("storage",refresh);};
  },[]);
  const toolVisible=(tool:EditorTool)=>!prefs.hiddenToolbar.includes(tool);
  const [slashText,setSlashText]=useState<string|null>(null);
  const [slashActive,setSlashActive]=useState(0);
  const slashListRef=useRef<HTMLDivElement|null>(null);
  const [quickTaskCount,setQuickTaskCount]=useState(3);
  const [targetPageNumber,setTargetPageNumber]=useState(2);
  const [targetBlockPageNumber,setTargetBlockPageNumber]=useState(1);
  const [pageRename,setPageRename]=useState<{pos:number;label:string;doc:PMNode}|null>(null);
  const [pageRange,setPageRange]=useState<{doc:PMNode;first:number;last:number;target:number;action:WavePageRangeAction}|null>(null);
  const [pageQuery,setPageQuery]=useState("");
  const [pageFinderOpen,setPageFinderOpen]=useState(false);
  const livePageSplit=prefs.livePageSplit;
  const [linkTarget,setLinkTarget]=useState<NoteLinkSelection|null>(null);
  const [linkDraft,setLinkDraft]=useState("");
  const restoredPageRef=useRef<string|null>(null);
  useEffect(()=>{setSlashActive(0);},[slashText]);
  // Scroll only the palette, not the editor body or its caret.
  useEffect(()=>{
    const list=slashListRef.current;
    if(!list||slashText===null)return;
    const active=list.querySelector<HTMLElement>('[aria-selected="true"]');
    if(!active)return;
    const bounds=list.getBoundingClientRect(),row=active.getBoundingClientRect();
    if(row.top<bounds.top)list.scrollTop+=row.top-bounds.top;
    else if(row.bottom>bounds.bottom)list.scrollTop+=row.bottom-bounds.bottom;
  },[slashActive,slashText]);

  const [currentFontFamily, setCurrentFontFamily] = useState("");
  const [currentFontSize, setCurrentFontSize] = useState<number|null>(null);
  const [currentColor, setCurrentColor] = useState<string>(editorInk(isNew,note?.style?.color));
  const [canvasBg, setCanvasBg] = useState<string>(editorBackground(isNew,note?.style?.background));
  const {theme:paperTheme}=useTheme();
  const paperBackdrop=paperTheme==="dark"?"#101218":"#FFFFFF";
  const previewInk=editorInk(isNew,note?.style?.color);
  const [paperMood,setPaperMood]=useState<PaperMood>(note?.style?.paperMood??"solid");
  const [paperRule,setPaperRule]=useState<PaperRule>(note?.style?.paperRule??"plain");
  const solidBackgroundRef=useRef(rememberedSolidPaperColor(paperMood,canvasBg,note?.style?.solidPaperColor));

  // Sync local state once the note hydrates from storage.
  const syncedRef = useRef(false);
  const initialNoteRef=useRef<Note|undefined>(note);
  useEffect(() => {
    if (syncedRef.current || !note) return;
    syncedRef.current = true;
    initialNoteRef.current=note;
    setTitle(note.title);
    setPinnedLocal(!!note.pinned);
    setReminderAt(toReminderInput(note.reminderAt));
    setReminderRepeat(note.reminderRepeat??"none");
    setFolderId(note.folderId ?? "all");
    if (note.style?.background){
      setCanvasBg(note.style.background);
      solidBackgroundRef.current=rememberedSolidPaperColor(note.style.paperMood??"solid",note.style.background,note.style.solidPaperColor);
    }
    if (note.style?.paperMood) setPaperMood(note.style.paperMood);
    if (note.style?.paperRule) setPaperRule(note.style.paperRule);
    if (note.style?.color) setCurrentColor(note.style.color);
  }, [note]);

  // Latest title ref so onUpdate doesn't need to be recreated per keystroke.
  const titleRef = useRef(title);
  useEffect(() => {
    titleRef.current = title;
  }, [title]);

  // rAF-throttled re-render to reflect toolbar active state (bold, undo/redo…)
  // without a re-render per ProseMirror transaction (which would thrash the
  // main thread on older Android WebViews and can appear as a freeze).
  const [, setTick] = useState(0);
  const rafRef = useRef<number | null>(null);
  const scheduleTick = () => {
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      setTick((n) => (n + 1) & 0x3fffffff);
    });
  };
  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);


  // Last selection inside the editor. On Android WebViews tapping a toolbar
  // button blurs the editor and can collapse/move the selection, so every
  // formatting command restores exactly this range before applying a mark.
  const selectionRef = useRef<WaveFormatSelection|null>(null);
  const defaultInkRef=useRef(editorInk(isNew,note?.style?.color));
  defaultInkRef.current=editorInk(isNew,note?.style?.color);
  const syncFormatting=(currentEditor:Editor)=>{
    const style=selectedWaveTextStyle(currentEditor.state,defaultInkRef.current);
    setCurrentFontFamily(style.fontFamily??"");
    setCurrentFontSize(style.fontSize);
    setCurrentColor(style.color??"");
  };

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        link: false,
        underline: false,
      }),
      Underline,
      TextStyle,
      Color,
      FontSize,
      FontFamily.configure({ types: ["textStyle"] }),
      Link.configure({
        autolink: true,
        openOnClick: false,
        linkOnPaste: true,
        HTMLAttributes: {
          class: "underline text-primary",
          rel: "noopener noreferrer",
          target: "_blank",
        },
      }),
      AutoLinkExtras,
      AudioNote,
      WaveImage,
      WaveDrawing,
      WavePageBreak,
      WaveTextDirection,
      InNoteSearch,
      WaveChecklistItem,
      WaveCallout,
      WaveFold,
      WaveTape,
    ],
    content: note?.body || "<p></p>",
    editorProps: {
      handleClick(_view,_pos,event){
        const element=event.target instanceof Element?event.target:null;
        // Tape owns the gesture even if the concealed answer contains
        // a saved link. Revealing an answer must never launch an app.
        if(element?.closest("[data-wave-tape]"))return false;
        const anchor=element?.closest("a[href]");
        if(!anchor)return false;
        const href=anchor.getAttribute("href");
        event.preventDefault();
        if(!href || !normalizedSafeNoteLink(href)){toast.error("Неподдерживаемая ссылка");return true;}
        void openExternalUrl(href).catch(error=>{
          console.error("External browser failed",error);
          toast.error("Не удалось открыть ссылку в браузере телефона");
        });
        return true;
      },
      handlePaste(_view,event){
        if(!_view.editable){event.preventDefault();return true;}
        // Code blocks preserve literal source, not interpreted HTML,
        // checkboxes, images or Markdown commands.
        const inCode=!!_view.state.selection.$from.parent.type.spec.code&&_view.state.selection.$from.sameParent(_view.state.selection.$to);
        if(inCode){
          event.preventDefault();
          const plain=event.clipboardData?.getData("text/plain")||"";
          if(plain.length&&plain.length<=250_000)_view.dispatch(_view.state.tr.insertText(plain.replace(/\r\n?/g,"\n")).scrollIntoView());
          else if(event.clipboardData?.getData("text/html")||plain.length)toast.error("Скопируйте обычный текст для блока кода");
          return true;
        }
        const file=clipboardImage(event);
        if(file){event.preventDefault();enqueueImageRef.current?.(()=>Promise.resolve(file));return true;}
        const html=event.clipboardData?.getData("text/html")||"";
        if(!html){
          const plain=event.clipboardData?.getData("text/plain")||"";
          // Prefer Markdown when pasted tasks have bold/italic/link markup;
          // retain the strict plain-list converter as a fallback.
          const structured=structuredMarkdownClipboardHtml(plain)||structuredPlainClipboardHtml(plain);
          if(!structured)return false;
          try{
            const container=document.createElement("div");container.innerHTML=structured;
            const slice=PMDOMParser.fromSchema(_view.state.schema).parseSlice(container);
            if(!slice.content.size)return false;
            event.preventDefault();
            _view.dispatch(_view.state.tr.replaceSelection(slice).scrollIntoView());
            return true;
          }catch{return false;}
        }
        // If rich HTML is unsafe, never let ProseMirror's default HTML
        // handler bypass our sanitizer. Insert only clipboard text/plain.
        const pastePlain=()=>{
          event.preventDefault();
          const plain=event.clipboardData?.getData("text/plain")||"";
          if(plain.length>0&&plain.length<=250_000){
            try{if(/[\r\n]/.test(plain)){
              const literal=literalPlainClipboardHtml(plain);
              if(!literal){toast.error("Слишком много строк для безопасной вставки");return true;}
              const container=document.createElement("div");container.innerHTML=literal;
              const slice=PMDOMParser.fromSchema(_view.state.schema).parseSlice(container,{preserveWhitespace:"full"});
              if(!slice.content.size){toast.error("Не удалось вставить обычный текст");return true;}
              _view.dispatch(_view.state.tr.replaceSelection(slice).scrollIntoView());
            }else _view.dispatch(_view.state.tr.insertText(plain).scrollIntoView());}
            catch{toast.error("Не удалось вставить обычный текст");}
          }else toast.error("Не удалось безопасно вставить HTML. Скопируйте обычный текст.");
          return true;
        };
        try{
          const cleaned=safeBrowserClipboardHtml(html);
          if(!cleaned)return pastePlain();
          const container=document.createElement("div");container.innerHTML=cleaned;
          const slice=PMDOMParser.fromSchema(_view.state.schema).parseSlice(container);
          if(!slice.content.size)return pastePlain();
          event.preventDefault();
          _view.dispatch(_view.state.tr.replaceSelection(slice).scrollIntoView());
          return true;
        }catch{
          return pastePlain();
        }
      },
      handleDrop(_view,event){
        const file=droppedImage(event);
        if(!file)return false;
        event.preventDefault();enqueueImageRef.current?.(()=>Promise.resolve(file));return true;
      },
      attributes: {
        class:
          "sn-tiptap min-h-full w-full whitespace-pre-wrap break-words outline-none",
        style: "color:var(--wave-note-ink,#FFFFFF);caret-color:var(--wave-note-caret,#000000);",
        spellcheck: prefs.spellcheck ? "true" : "false",
      },
    },
    // Draft only: nothing is written to storage until the checkmark is tapped.
    onUpdate: ({editor:currentEditor}) => {
      scheduleTick();
      setSlashText(currentEditor.isEditable?slashAtSelection(currentEditor.state.selection)?.query??null:null);
    },
    onCreate: ({editor})=>{
      selectionRef.current=captureWaveFormatSelection(editor.state);
      syncFormatting(editor);
    },
    onSelectionUpdate: ({ editor }) => {
      selectionRef.current=captureWaveFormatSelection(editor.state);
      // The palette belongs to the caret's actual paragraph. Do not keep
      // a stale slash query when the user taps elsewhere or selects text.
      const currentSelection=editor.state.selection;
      setSlashText(editor.isEditable?slashAtSelection(currentSelection)?.query??null:null);
      scheduleTick();
    },
    onTransaction: ({editor,transaction}) => {
      selectionRef.current=refreshWaveFormatSelection(editor.state,transaction,selectionRef.current);
      if(transaction.docChanged||transaction.selectionSet||transaction.storedMarksSet)syncFormatting(editor);
      scheduleTick();
    },
  });


  useEffect(()=>{
    if(!editor||!isNew||template!=="checklist"||appliedTemplate.current)return;
    appliedTemplate.current=true;
    editor.commands.setContent({type:"doc",content:[{type:"waveChecklistItem",
      attrs:{shape:"square",done:false},content:[{type:"text",text:" "}]}]});
  },[editor,isNew,template]);

  // Load body when the note becomes available after hydration.
  useEffect(() => {
    if (!editor || !note) return;
    const current = editor.getHTML();
    const target = note.body || "<p></p>";
    if (current === "<p></p>" && target !== "<p></p>") {
      editor.commands.setContent(target, { emitUpdate: false });
    }
    if(restoredPageRef.current!==note.id&&!editor.isDestroyed){
      restoredPageRef.current=note.id;
      restoreRememberedNotePage(editor,note.id,note.updatedAt);
    }
  }, [editor, note]);

  // Opt-in, draft-only live splitting. A user edit is the only trigger;
  // closing, navigation, undo, IME, loading and programmatic edits never
  // enqueue a new split. Cancel the pending task on any new interaction.
  useEffect(()=>{
    if(!editor||editor.isDestroyed||!livePageSplit)return;
    const dom=editor.view.dom;
    let timer:number|undefined,before:PMNode|undefined;
    const cancel=()=>{if(timer!==undefined)window.clearTimeout(timer);timer=undefined;before=undefined;};
    const beforeInput=(event:Event)=>{
      cancel();
      const input=event as InputEvent;
      if((isLivePageInput(input.inputType,input.isComposing)||isLivePageDeletion(input.inputType,input.isComposing))&&!editor.view.composing)before=editor.state.doc;
    };
    const afterInput=(event:Event)=>{
      const input=event as InputEvent;
      const deletion=isLivePageDeletion(input.inputType,input.isComposing);
      if(!before||(!deletion&&!isLivePageInput(input.inputType,input.isComposing))){cancel();return;}
      const original=before;
      timer=window.setTimeout(()=>{
        timer=undefined;before=undefined;
        if(editor.isDestroyed||!editor.isEditable||!editor.isFocused||editor.view.composing||
           savingRef.current||discardingRef.current||!imageSessionRef.current||
           editor.state.doc===original||!editor.state.selection.empty||
           slashAtSelection(editor.state.selection))return;
        if(deletion)mergeFittingAutoPage(editor);
        else {
          // A block taller than a whole sheet may require several cuts.
          // Apply them together instead of waiting for more keystrokes.
          const {$from}=editor.state.selection,view=editor.view,width=view.dom.clientWidth;
          const active=$from.depth>0?view.nodeDOM($from.before(1)):null;
          if(active?.nodeType===1&&Number.isFinite(width)&&width>=100&&width<=10000){
            const bounds=(active as Element).getBoundingClientRect();
            if(Number.isFinite(bounds.height)&&bounds.height>width*297/210&&
               splitWavePageByMeasuredHeight(editor,"page",true)?.added)return;
          }
          // Preserve the existing partial-sheet fitting behaviour.
          if(!splitOversizedWaveParagraph(editor,true)){
            if(!splitOversizedWaveContainer(editor,true))splitWavePageByMeasuredHeight(editor,"page",true);
          }
        }
      },350);
    };
    dom.addEventListener("beforeinput",beforeInput,true);
    dom.addEventListener("input",afterInput,true);
    dom.addEventListener("keydown",cancel,true);
    dom.addEventListener("pointerdown",cancel,true);
    dom.addEventListener("compositionstart",cancel,true);
    dom.addEventListener("blur",cancel,true);
    return ()=>{
      cancel();
      dom.removeEventListener("beforeinput",beforeInput,true);
      dom.removeEventListener("input",afterInput,true);
      dom.removeEventListener("keydown",cancel,true);
      dom.removeEventListener("pointerdown",cancel,true);
      dom.removeEventListener("compositionstart",cancel,true);
      dom.removeEventListener("blur",cancel,true);
    };
  },[editor,livePageSplit]);

  // Update DOM spellchecking without recreating the rich text editor.
  useEffect(()=>{
    if(!editor||editor.isDestroyed)return;
    const update=()=>{
      editor.view.dom.setAttribute("spellcheck",prefs.spellcheck?"true":"false");
      editor.view.dom.setAttribute("lang",editorSpellcheckLang(prefs.spellcheckLanguage,document.documentElement.lang));
    };
    update();
    const observer=new MutationObserver(update);
    observer.observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});
    return ()=>observer.disconnect();
  },[editor,prefs.spellcheck,prefs.spellcheckLanguage]);

  // Title, folder, star and background live in draft state only (see handleSave).



  useEffect(() => {
    return () => {
      try {
        recorderRef.current?.state === "recording" && recorderRef.current.stop();
        streamRef.current?.getTracks().forEach((t) => t.stop());
      } catch {}
      imageSessionRef.current=false;
      if(nativeRecordingRef.current){
        nativeRecordingRef.current=false;
        // Discard never writes an attachment. Settle the recording promise
        // before the abandoned draft's cleanup awaits it, otherwise that
        // cleanup could remain pending forever after unmount.
        settleRecordingRef.current?.resolve();
        settleRecordingRef.current=null;
        recordingWriteRef.current=null;
        void cancelNativeAudio().catch(error=>console.error("Microphone discard failed",error));
      }
      if(startingAudioRef.current&&nativeAudioAvailable()){
        void cancelNativeAudio().catch(error=>console.error("Microphone permission cancellation failed",error));
      }
      if (!committedNoteRef.current) {
        void Promise.allSettled([...pendingImagesRef.current]).then(()=>
          Promise.allSettled([...createdImageIdsRef.current].map(id=>deleteImageFile(id))));
        // Native Back or page teardown can bypass the editor's Cancel button.
        const pending=recordingWriteRef.current;
        void (pending ? pending.catch(()=>undefined) : Promise.resolve()).then(()=>
          Promise.allSettled([...createdAudioIdsRef.current].map(id=>deleteAudioFile(id))));
      }
    };
  }, []);

  const handlePin = () => setPinnedLocal((p) => !p);

  const handleFolder = (fid: string) => setFolderId(fid);

  const handleCanvasBg = (c: string) => {solidBackgroundRef.current=c;setCanvasBg(c);setPaperMood("solid");};
  const handlePaperMood=(mood:PaperMood)=>{
    if(paperMood==="solid")solidBackgroundRef.current=canvasBg;
    setPaperMood(mood);setCanvasBg(paperMoodBackground(mood,solidBackgroundRef.current));
  };
  const hits=findOpen&&editor?findWords(editor.state.doc,findQuery,prefs.caseSensitive):[];
  const allOutline=outlineOpen&&editor?filterNoteOutline(collectNoteOutline(editor.state.doc),outlineQuery,outlineFilter):[];
  const pagePositions=editor?notePagePositions(editor.state.doc):[0];
  const currentPage=editor?noteCurrentPage(editor.state.doc,editor.state.selection.from):1;
  const outline=editor&&outlineCurrentPage?outlineOnPage(allOutline,editor.state.doc,currentPage):allOutline;
  const activeOutlinePos=outlineOpen&&editor?currentOutlinePosition(editor.state.doc,editor.state.selection.from):undefined;
  const setSearchDecoration=(query:string,active:number)=>{
    if(editor)editor.view.dispatch(editor.state.tr.setMeta(noteSearchKey,{query,active,caseSensitive:prefs.caseSensitive}));
  };
  useEffect(()=>{if(editor&&findOpen)setSearchDecoration(findQuery,findActive);},[prefs.caseSensitive,editor,findOpen,findQuery,findActive]);
  const dismissFind=()=>{setFindOpen(false);setFindQuery("");setFindActive(0);setSearchDecoration("",0);};
  const stepFind=(step:number)=>{
    if(!editor||!hits.length)return;
    const at=(findActive+step+hits.length)%hits.length;
    setFindActive(at);setSearchDecoration(findQuery,at);
    requestAnimationFrame(()=>editor.view.dom.querySelector(".wave-find-current")?.scrollIntoView({block:"nearest"}));
  };

  const insertWaveBlock=(kind:"quote"|"callout"|"fold"|"tape"|"date"|"separator"|"bullets"|"numbered"|"heading"|"heading1"|"heading3"|"heading4"|"heading5"|"heading6"|"paragraph"|"code"|"checklist"|"checklist3"|"checklist5"|"checklist10"|"page"|"page3"|"page5"|"gallery"|"camera"|"drawing"|"audio"|"foldnested",callout:CalloutKind="important",fromSlash=false)=>{
    if(!editor||!editor.isEditable||editor.isDestroyed)return;
    if(editor.view.composing)return;
    // Do not consume a slash query if the command cannot apply. In
    // particular the Tape command needs a real text selection.
    if(kind==="tape"&&editor.state.selection.empty){
      setSlashText(null);
      toast("Сначала выделите слова, которые нужно скрыть");
      return;
    }
    // A chosen information-box style must preserve already selected text.
    // Do not fall back to inserting an empty node when wrapping is unsafe.
    if(kind==="callout"&&!fromSlash&&editor.state.selection.empty&&applySelectedCallout(editor,callout)){
      setSlashText(null);return;
    }
    if(kind==="callout"&&!fromSlash&&!editor.state.selection.empty){
      setSlashText(null);
      if(!applySelectedCallout(editor,callout))toast("Выберите текст одной страницы и одного раздела");
      return;
    }
    const {$from}=editor.state.selection;
    if((kind==="page3"||kind==="page5")&&($from.depth!==1||$from.parent.type.name!=="paragraph")){
      toast("Вставьте новые страницы из обычного абзаца вне раздела");return;
    }
    if((kind==="fold"||kind==="foldnested")&&!canInsertWaveFold(editor.state.selection,kind==="fold"?1:2)){
      toast("Выберите открытый раздел. Не более пяти уровней вложенных разделов");return;
    }
    const slashLength=fromSlash?(slashAtSelection(editor.state.selection)?.length??0):0;
    if(fromSlash&&!slashLength){setSlashText(null);return;}
    // Permission may be denied or the caret may move while Android opens
    // its dialog. Start the existing recorder first; consume the command
    // only after success and only against the unchanged original selection.
    if(kind==="audio"){
      if(recording||startingAudioRef.current||recordingWriteRef.current||savingRef.current||discardingRef.current){
        toast("Запись уже выполняется или сохраняется");return;
      }
      const original=editor.state.selection;
      setSlashText(null);
      void startRecording().then(started=>{
        if(!started||!fromSlash||!imageSessionRef.current||editor.isDestroyed||!editor.isEditable||editor.view.composing)return;
        const range=confirmedSlashDeletion(original,editor.state.selection);
        if(range)editor.view.dispatch(editor.state.tr.delete(range.from,range.to));
      });
      return;
    }
    if(kind==="gallery"||kind==="camera"){
      const original=fromSlash?editor.state.selection:undefined;
      setSlashText(null);
      if(kind==="gallery")addImage(original);else addCameraImage(original);
      return;
    }
    let chain=editor.chain().focus();
    if(slashLength)chain=chain.deleteRange({from:$from.pos-slashLength,to:$from.pos});
    setSlashText(null);
    if(kind==="quote"){chain.toggleBlockquote().run();return;}
    if(kind==="bullets"){chain.toggleBulletList().run();return;}
    if(kind==="numbered"){chain.toggleOrderedList().run();return;}
    if(kind==="heading"){chain.toggleHeading({level:2}).run();return;}
    if(kind==="heading1"){chain.setHeading({level:1}).run();return;}
    if(kind==="heading3"){chain.setHeading({level:3}).run();return;}
    if(kind==="heading4"){chain.setHeading({level:4}).run();return;}
    if(kind==="heading5"){chain.setHeading({level:5}).run();return;}
    if(kind==="heading6"){chain.setHeading({level:6}).run();return;}
    if(kind==="paragraph"){chain.setParagraph().run();return;}
    if(kind==="code"){chain.toggleCodeBlock().run();return;}
    if(kind==="checklist"){chain.insertContent({type:"waveChecklistItem",attrs:{shape:checkShape,done:false},content:[{type:"text",text:" "}]}).run();return;}
    if(kind==="checklist3"||kind==="checklist5"||kind==="checklist10"){
      const count=kind==="checklist3"?3:kind==="checklist5"?5:10;
      chain.insertContent(Array.from({length:count},()=>({
        type:"waveChecklistItem",attrs:{shape:checkShape,done:false},
        content:[{type:"text",text:" "}]
      }))).run();
      return;
    }
    if(kind==="tape"){if(!hideSelectedTape(editor))toast("Выделите видимый текст, который нужно скрыть");return;}
    if(kind==="date"){chain.insertContent(new Date().toLocaleDateString("ru-RU")).run();return;}
    if(kind==="separator"){chain.setHorizontalRule().run();return;}
    if(kind==="page"){chain.insertWavePageBreak().run();return;}
    if(kind==="page3"||kind==="page5"){
      chain.insertContent(slashBlankPages(kind==="page3"?3:5)).run();return;
    }
    if(kind==="foldnested"){chain.insertContent(slashNestedSection()).run();return;}
    if(kind==="drawing"){chain.insertWaveDrawing().run();return;}
    const node=kind==="fold"
      ? {type:"waveFold",attrs:{title:"Новый раздел",collapsed:false},content:[{type:"paragraph"}]}
      : {type:"waveCallout",attrs:{kind:callout},content:[{type:"paragraph"}]};
    chain.insertContent(node).run();
  };
  const blockChoices=[
    {id:"checklist",label:"Список дел",icon:"☐",keywords:["задача","чеклист","галочка","task"]},
    {id:"checklist3",label:"Три задачи",icon:"☷",keywords:["3","три пункта","чеклист 3"]},
    {id:"checklist5",label:"Пять задач",icon:"☷",keywords:["5","пять пунктов","чеклист 5"]},
    {id:"checklist10",label:"Десять задач",icon:"☷",keywords:["10","десять пунктов","чеклист 10"]},
    {id:"bullets",label:"Маркированный список",icon:"•"},
    {id:"numbered",label:"Нумерованный список",icon:"1."},
    {id:"heading",label:"Заголовок 2",icon:"H2",keywords:["подзаголовок","h2"]},
    {id:"heading1",label:"Заголовок 1",icon:"H1",keywords:["главный","h1"]},
    {id:"heading3",label:"Заголовок 3",icon:"H3",keywords:["мелкий","h3"]},
    {id:"heading4",label:"Заголовок 4",icon:"H4",keywords:["h4"]},
    {id:"heading5",label:"Заголовок 5",icon:"H5",keywords:["h5"]},
    {id:"heading6",label:"Заголовок 6",icon:"H6",keywords:["h6"]},
    {id:"paragraph",label:"Обычный текст",icon:"¶",keywords:["абзац","paragraph","сбросить стиль"]},
    {id:"code",label:"Блок кода",icon:"</>",keywords:["код","программа","code","моноширинный"]},
    {id:"callout",label:"Важно",icon:"!"},
    {id:"tip",label:"Совет",icon:"✦"},
    {id:"warning",label:"Предупреждение",icon:"⚠"},
    {id:"info",label:"Информация",icon:"i"},
    {id:"quote",label:"Цитата",icon:"❝"},
    {id:"fold",label:"Сворачиваемый раздел",icon:"▸"},
    {id:"foldnested",label:"Раздел с подразделом",icon:"▸▸",keywords:["вложенный","подраздел","дерево","иерархия"]},
    {id:"gallery",label:"Фотография из галереи",icon:"▧",keywords:["фото","картинка","изображение","image"]},
    {id:"camera",label:"Сфотографировать",icon:"◉",keywords:["камера","снимок","фото"]},
    {id:"drawing",label:"Рисунок",icon:"✎",keywords:["рисовать","полотно","маркер"]},
    {id:"audio",label:"Записать аудио",icon:"♪",keywords:["микрофон","диктофон","запись"]},
    {id:"tape",label:"Скрыть выбранный ответ",icon:"▰"},
    {id:"date",label:"Вставить дату",icon:"◷"},
    {id:"separator",label:"Разделитель",icon:"—"},
    {id:"page",label:"Новая страница",icon:"▤",keywords:["лист","разрыв","page"]},
    {id:"page3",label:"Три новые страницы",icon:"▤3",keywords:["3 страницы","три листа"]},
    {id:"page5",label:"Пять новых страниц",icon:"▤5",keywords:["5 страниц","пять листов"]},
  ] as const;
  const chooseBlock=(id:typeof blockChoices[number]["id"],fromSlash=false)=>{
    if(!editor||!editor.isEditable||editor.isDestroyed)return;
    if(fromSlash){
      const selection=editor.state.selection;
      const actual=slashAtSelection(selection);
      if(!selection.empty||slashText===null||!actual||actual.query!==slashText||
        !matchingSlashCommands(blockChoices,actual.query).some(item=>item.id===id)){
        setSlashText(null);return;
      }
    }
    if(id==="callout")insertWaveBlock("callout","important",fromSlash);
    else if(id==="tip"||id==="warning"||id==="info")insertWaveBlock("callout",id,fromSlash);
    else insertWaveBlock(id,"important",fromSlash);
  };
  const visibleSlashChoices=slashText===null?[]:matchingSlashCommands(blockChoices,slashText);
  
  // Keep archive work out of the editor completely, even if a previous
  // committed edit was waiting to be archived. A checkmark navigates away
  // after saving; the backup runs only once the editor is closed.
  useEffect(() => {
    window.dispatchEvent(new Event("wave-notes-editor-opened"));
    return () => { window.dispatchEvent(new Event("wave-notes-editor-closed")); };
  }, []);

  /** Back = discard: nothing typed in this session reaches the notes list. */
  const handleDiscard = async () => {
    if(savingRef.current||discardingRef.current)return;
    discardingRef.current=true;
    imageSessionRef.current=false;
    if(nativeRecordingRef.current||(startingAudioRef.current&&nativeAudioAvailable())){
      try{await cancelNativeAudio();}
      catch(error){
        imageSessionRef.current=true;discardingRef.current=false;
        console.error("Unable to discard native audio",error);toast.error("Не удалось выключить микрофон");return;
      }
      nativeRecordingRef.current=false;setRecording(false);
      settleRecordingRef.current?.resolve();
      settleRecordingRef.current=null;recordingWriteRef.current=null;
    }else if(recorderRef.current?.state==="recording")stopRecording();
    await recordingWriteRef.current?.catch(()=>undefined);
    await Promise.allSettled([...pendingImagesRef.current]);
    await cleanupNewAudio();
    await Promise.allSettled([...createdImageIdsRef.current].map(id=>deleteImageFile(id)));
    createdImageIdsRef.current.clear();
    navigate({to:"/"});
  };

  /** Save icon commits the draft to local storage; back still discards. */
  const saveSeparateCopy=async()=>{
    if(isNew||!editor||savingRef.current||discardingRef.current)return;
    savingRef.current=true;setSaving(true);
    try{
      if(startingAudioRef.current)throw Error("Подождите, пока микрофон включится");
      const audioWrite=recordingWriteRef.current;
      if(recorderRef.current?.state==="recording"||nativeRecordingRef.current)stopRecording();
      if(recordingWriteRef.current)await recordingWriteRef.current;
      else if(audioWrite)await audioWrite;
      await Promise.allSettled([...pendingImagesRef.current]);
      const body=editor.getHTML();
      const reminderValue=reminderAt?parseReminderInput(reminderAt):undefined;
      if(reminderAt&&reminderValue===undefined)throw Error("Укажите правильную дату и время напоминания");
      if(!folderExists(folderId))throw Error("Папка больше не существует. Выберите другую папку.");
      const copy=saveDraftAfterExternalChange(id,{
        title:title.trim()||note?.title||"Заметка",body,
        folderId,pinned:false,style:{background:canvasBg,paperMood,paperRule,solidPaperColor:solidPaperColorForSave(paperMood,canvasBg,solidBackgroundRef.current)},
        reminderAt:reminderValue,
        reminderRepeat:reminderRepeat==="none"?undefined:reminderRepeat,
      });
      committedNoteRef.current=true;
      // The conflict copy is durable now. Reclaim session attachments
      // removed from the editor before copying; do not leak binary blobs.
      await cleanupNewAudio(audioIdsInHtml(body));
      const retainedImages=new Set(imageIdsInHtml(body));
      await Promise.allSettled([...createdImageIdsRef.current]
        .filter(imageId=>!retainedImages.has(imageId)).map(imageId=>deleteImageFile(imageId)));
      createdImageIdsRef.current.clear();
      toast.success("Черновик сохранён отдельной заметкой");
      navigate({to:"/"});
    }catch(error){toast.error(error instanceof Error?error.message:"Не удалось сохранить копию");}
    finally{savingRef.current=false;setSaving(false);}
  };
  const handleSave = async () => {
    if (savingRef.current||discardingRef.current) return;
    setExternalConflict(false);
    savingRef.current = true;
    setSaving(true);
    try {
    // Stop MediaRecorder and wait for its final ondataavailable/onstop events.
    // Without this, a fast checkmark saves HTML before the audio node exists.
    if (startingAudioRef.current) throw new Error("Подождите, пока микрофон включится.");
    const audioWrite=recordingWriteRef.current;
    if (recorderRef.current?.state === "recording" || nativeRecordingRef.current) stopRecording();
    if (recordingWriteRef.current) await recordingWriteRef.current;
    else if(audioWrite)await audioWrite;
    // Never commit note markup before pending camera/gallery/clipboard writes settle.
    await Promise.allSettled([...pendingImagesRef.current]);
    const body = editor?.getHTML() ?? "";
    const savedPage=editor?noteCurrentPage(editor.state.doc,editor.state.selection.from)-1:0;
    const savedPageCount=editor?notePagePositions(editor.state.doc).length:1;
    const savedCaret=editor?.state.selection.empty&&editor.state.selection.$from.parent.isTextblock?editor.state.selection.from:undefined;
    const plain = (editor?.getText() ?? "").trim();
    const hasImages=imageIdsInHtml(body).length>0;
    const hasAudio=audioIdsInHtml(body).length>0;
    const hasDrawing=body.includes("data-wave-drawing");
    // A blank checklist, page break or other deliberately inserted object
    // is meaningful content even when editor.getText() is whitespace.
    const hasStructure=!!editor&&hasMeaningfulNoteContent(editor.state.doc);
    const typedTitle = title.trim();
    const reminderValue=reminderAt?parseReminderInput(reminderAt):undefined;
    if(reminderAt&&reminderValue===undefined)throw new Error("Укажите правильную дату и время напоминания");
    if(reminderValue!==undefined){
      const granted=await requestNativeReminderPermission();
      if(!granted)toast.warning("Уведомления Android отключены. Напоминание сохранится внутри приложения.");
    }

    let placement={folderId,pinned};
    if(!isNew){
      try{
        const initial=initialNoteRef.current;
        if(!initial||initial.id!==id)throw Error("Исходная заметка недоступна. Сохраните черновик отдельной копией.");
        placement=resolveEditorPlacement(initial,getNote(id),placement);
      }catch(error){setExternalConflict(true);throw error;}
    }
    if(!folderExists(placement.folderId))throw Error("Папка больше не существует. Выберите другую папку. Черновик сохранён в редакторе.");
    let savedNoteId=id;
    if (isNew) {
      // A note that was opened and left blank is cancelled entirely.
      // A recording-only note is not empty. Previously its audio would be
      // discarded even after successfully attaching and saving the Blob.
      if (!typedTitle && !plain && !hasImages && !hasDrawing && !hasAudio &&
          !hasStructure && reminderValue===undefined && !pinned) {
        await cleanupNewAudio();
        await Promise.allSettled([...createdImageIdsRef.current].map(id=>deleteImageFile(id)));
        createdImageIdsRef.current.clear();
        navigate({ to: "/" });
        return;
      }
      const created=createNote({
        title: typedTitle || nextDefaultNoteTitle(t("new_note")),
        body,
        folderId,
        pinned,
        reminderAt:reminderValue,
        reminderRepeat:reminderRepeat==="none"?undefined:reminderRepeat,
        // Preserve dark default ink when the new yellow note is reopened.
        style: { background: canvasBg, color: NEW_NOTE_INK, paperMood, paperRule, solidPaperColor:solidPaperColorForSave(paperMood,canvasBg,solidBackgroundRef.current) },
      });
      savedNoteId=created.id;
    } else {
      updateNote(id, {
        title: typedTitle || initialNoteRef.current?.title || "Заметка",
        body,
        folderId:placement.folderId,
        pinned:placement.pinned,
        reminderAt:reminderValue,
        reminderRepeat:reminderRepeat==="none"?undefined:reminderRepeat,
        style: { background: canvasBg, paperMood, paperRule, solidPaperColor:solidPaperColorForSave(paperMood,canvasBg,solidBackgroundRef.current) },
      });
    }

    committedNoteRef.current=true;
    const savedNote=getNote(savedNoteId);
    if(savedNote&&savedNote.body===body)rememberNotePage(savedNote.id,savedNote.updatedAt,savedPage,savedPageCount,savedCaret);
    await cleanupNewAudio(audioIdsInHtml(body));
    const keepImages=new Set(imageIdsInHtml(body));
    await Promise.allSettled([...createdImageIdsRef.current].filter(id=>!keepImages.has(id)).map(id=>deleteImageFile(id)));
    createdImageIdsRef.current.clear();
    toast.success(t("saved"),{duration:1600});
    navigate({ to: "/" });
    } catch (error) {
      console.error("Unable to save note", error);
      if(error instanceof Error && error.message.includes("another window or after a restore"))setExternalConflict(true);
      alert(error instanceof Error ? error.message : "Не удалось сохранить заметку. Текст остаётся в редакторе.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  /**
   * Chain scoped to the user's real selection: a range formats only that
   * fragment; a collapsed cursor sets a stored mark for the next typed text.
   */
  const scoped = () => {
    if (!editor||editor.isDestroyed||!editor.isEditable) return null;
    if(editor.view.composing)return null;
    const saved=resolveWaveFormatSelection(editor.state,selectionRef.current);
    if(!saved){
      toast("Выделите текст или поставьте курсор в обычный текст");
      return null;
    }
    const chain=editor.chain().focus(undefined,{scrollIntoView:false});
    const sel=editor.state.selection;
    if(sel instanceof TextSelection&&sel.anchor===saved.anchor&&sel.head===saved.head)return chain;
    return chain.command(({tr})=>{
      tr.setSelection(TextSelection.create(tr.doc,saved.anchor,saved.head));
      if(saved.from===saved.to)tr.setStoredMarks(saved.marks);
      return true;
    });
  };

  const applyFontSize = (s: number) => {
    scoped()?.setFontSize(`${s}px`).run();
  };

  const localizedFolderName = (f: Folder) => {
    if (f.id === "all") return t("folder_all");
    if (f.id === "work") return t("folder_work");
    if (f.id === "home") return t("folder_home");
    return f.name;
  };

  const enqueueImage=(load:()=>Promise<Blob>,original?:import("@tiptap/pm/state").Selection)=>{
    if(!editor||savingRef.current||!imageSessionRef.current)return;
    const job=(async()=>{
      let imageId:string|null=null;
      try{
        const valid=await verifiedNoteImage(await load());
        if(!imageSessionRef.current||editor.isDestroyed)return;
        imageId=await saveImageFile(valid);
        createdImageIdsRef.current.add(imageId);
        if(!imageSessionRef.current||editor.isDestroyed||!editor.isEditable||editor.view.composing)throw Error("Не удалось вставить фотографию");
        const range=original?confirmedSlashDeletion(original,editor.state.selection):null;
        if(original&&!range)throw Error("Место вставки изменилось. Повторите выбор фотографии");
        const chain=editor.chain().focus();
        if(range)chain.deleteRange(range);
        if(!chain.insertWaveImage(imageId).run())throw Error("Не удалось вставить фотографию");
      }catch(error){
        if(imageId){await deleteImageFile(imageId).catch(console.error);createdImageIdsRef.current.delete(imageId);}
        if(imageSessionRef.current)toast.error(error instanceof Error?error.message:"Не удалось добавить изображение");
      }
    })();
    pendingImagesRef.current.add(job);
    void job.finally(()=>pendingImagesRef.current.delete(job));
  };
  const addImage=(original?:import("@tiptap/pm/state").Selection)=>{
    if(!editor||savingRef.current)return;
    const picker=document.createElement("input");
    picker.type="file";picker.accept="image/jpeg,image/png,image/webp";picker.style.display="none";
    picker.addEventListener("cancel",()=>picker.remove(),{once:true});
    picker.addEventListener("change",()=>{
      const file=picker.files?.[0];picker.remove();
      if(file)enqueueImage(()=>Promise.resolve(file),original);
    },{once:true});
    document.body.append(picker);picker.click();
  };
  enqueueImageRef.current=enqueueImage;
  const addCameraImage=(original?:import("@tiptap/pm/state").Selection)=>enqueueImage(takeNotePhoto,original);
  const attachAudio = async (blob: Blob) => {
    if (!blob.size) throw new Error("Пустая аудиозапись");
    // A recording can finish after its editor was closed by Android Back.
    // Never store a binary for an abandoned draft.
    if(!imageSessionRef.current||!editor||editor.isDestroyed)
      throw new Error("Редактор закрыт, запись не сохранена");
    const audioId=await saveAudioFile(blob);
    if(!imageSessionRef.current||editor.isDestroyed){
      await deleteAudioFile(audioId);
      throw new Error("Редактор закрыт, запись не сохранена");
    }
    createdAudioIdsRef.current.add(audioId);
    try{
      if(!editor.chain().focus().insertAudioNote(`audiodb:${audioId}`).run())
        throw new Error("Не удалось вставить аудио в заметку");
    }catch(error){
      createdAudioIdsRef.current.delete(audioId);
      await deleteAudioFile(audioId).catch(cleanup=>console.error("Audio rollback failed",cleanup));
      throw error;
    }
  };
  const startRecording = async () => {
    if (recording || startingAudioRef.current || recordingWriteRef.current||discardingRef.current||savingRef.current||!imageSessionRef.current) return;
    if (nativeAudioAvailable()) {
      startingAudioRef.current=true;setStartingAudio(true);
      try {
        await startNativeAudio();
        if(!imageSessionRef.current){await cancelNativeAudio();return;}
        recordingWriteRef.current=new Promise<void>((resolve,reject)=>{settleRecordingRef.current={resolve,reject};});
        void recordingWriteRef.current.catch(()=>undefined);
        nativeRecordingRef.current=true;recordingStartedAt.current=performance.now();setRecording(true);
        return true;
      } catch(err) {
        console.error("Native microphone start",err);
        if(imageSessionRef.current)alert(err instanceof Error?err.message:"Нет доступа к микрофону");
      } finally {startingAudioRef.current=false;setStartingAudio(false);}
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder==="undefined") {alert("Микрофон недоступен");return;}
    // Prevent simultaneous permission dialogs and duplicate audio streams.
    startingAudioRef.current=true;setStartingAudio(true);
    let acquired:MediaStream|null=null;
    try {
      const stream=await navigator.mediaDevices.getUserMedia({audio:true});
      acquired=stream;
      if(!imageSessionRef.current){stream.getTracks().forEach(track=>track.stop());return;}
      streamRef.current=stream;
      const rec=new MediaRecorder(stream);
      recordingWriteRef.current=new Promise<void>((resolve,reject)=>{settleRecordingRef.current={resolve,reject};});
      void recordingWriteRef.current.catch(()=>undefined);
      // Buffers belong to this recorder only, not to the editor lifetime.
      const chunks:Blob[]=[];
      rec.ondataavailable=ev=>{if(ev.data.size)chunks.push(ev.data);};
      rec.onstop=async()=>{
        // Android/browser can end the stream independently of the Stop button.
        // Release the microphone before awaiting a potentially slow disk write.
        rec.ondataavailable=null;rec.onerror=null;rec.onstop=null;
        if(imageSessionRef.current){setRecording(false);setSavingAudio(true);}
        stream.getTracks().forEach(t=>t.stop());
        if(streamRef.current===stream)streamRef.current=null;
        if(recorderRef.current===rec)recorderRef.current=null;
        try{
          const blob=new Blob(chunks,{type:rec.mimeType||"audio/webm"});
          chunks.length=0;
          await attachAudio(blob);settleRecordingRef.current?.resolve();
        }catch(err){settleRecordingRef.current?.reject(err);if(imageSessionRef.current)alert("Не удалось сохранить аудио");}
        finally{chunks.length=0;recordingWriteRef.current=null;settleRecordingRef.current=null;if(imageSessionRef.current)setSavingAudio(false);}
      };
      rec.onerror=()=>{
        rec.onstop=null;recorderRef.current=null;
        rec.ondataavailable=null;rec.onerror=null;chunks.length=0;
        settleRecordingRef.current?.reject(new Error("Ошибка аудиозаписи"));
        recordingWriteRef.current=null;settleRecordingRef.current=null;
        stream.getTracks().forEach(t=>t.stop());streamRef.current=null;
        if(imageSessionRef.current){setRecording(false);setSavingAudio(false);toast.error("Запись прервана. Не удалось сохранить аудио.");}
      };
      rec.start();recorderRef.current=rec;recordingStartedAt.current=performance.now();setRecording(true);
      return true;
    }catch(err){
      acquired?.getTracks().forEach(track=>track.stop());
      if(streamRef.current===acquired)streamRef.current=null;
      settleRecordingRef.current?.reject(err);
      settleRecordingRef.current=null;recordingWriteRef.current=null;
      recorderRef.current=null;setRecording(false);
      console.error(err);
      if(imageSessionRef.current)alert("Не удалось получить доступ к микрофону");
    }finally{startingAudioRef.current=false;setStartingAudio(false);}
  };
  const stopRecording=()=>{
    if(nativeRecordingRef.current){
      nativeRecordingRef.current=false;setRecording(false);setSavingAudio(true);
      void stopNativeAudio(()=>{
        if(!imageSessionRef.current||!editor||editor.isDestroyed)throw Error("Редактор закрыт, запись не сохранена");
      }).then(attachAudio).then(()=>settleRecordingRef.current?.resolve())
        .catch(err=>{settleRecordingRef.current?.reject(err);if(imageSessionRef.current)alert(err instanceof Error?err.message:"Не удалось сохранить запись");})
        .finally(()=>{recordingWriteRef.current=null;settleRecordingRef.current=null;if(imageSessionRef.current)setSavingAudio(false);});
      return;
    }
    try {if(recorderRef.current?.state==="recording"){setSavingAudio(true);recorderRef.current.stop();}}catch(err){
      const failed=recorderRef.current;
      if(failed){failed.onstop=null;failed.ondataavailable=null;failed.onerror=null;}
      streamRef.current?.getTracks().forEach(track=>track.stop());
      streamRef.current=null;
      settleRecordingRef.current?.reject(err);
      settleRecordingRef.current=null;recordingWriteRef.current=null;
      if(imageSessionRef.current){setSavingAudio(false);toast.error("Не удалось завершить аудиозапись");}
    }
    recorderRef.current=null;setRecording(false);
  };

  if (!hydrated) {
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
      </div>
    );
  }

  if (!note && !isNew && initialNoteRef.current?.id!==id) {
    return (
      <div className="grid min-h-screen place-items-center px-6 text-center">
        <div>
          <p className="text-lg font-semibold">{t("not_found")}</p>
          <Button className="mt-4 rounded-full" onClick={() => navigate({ to: "/" })}>
            {t("to_list")}
          </Button>
        </div>
      </div>
    );
  }


  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      {/* ROW 1: Header — back, title, folder, save (the app frame already clears the status bar) */}
      <header className="z-30 shrink-0">
        <div className="glass mx-3 mt-2 flex items-center gap-1.5 rounded-xl px-2 py-1.5">
          <button
            onClick={handleDiscard}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-secondary"
            aria-label={t("back")}
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("new_note")}
            className="min-w-0 flex-1 bg-transparent px-2 py-2 font-display text-base font-semibold outline-none placeholder:text-muted-foreground"
          />
            <DropdownMenu onOpenChange={open=>{if(!open)setEditorFolderQuery("");}}>
              <DropdownMenuTrigger asChild>
                <button
                  className="flex h-7 max-w-[6.5rem] shrink-0 items-center rounded-full border border-border bg-secondary/50 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground hover:bg-secondary"
                  aria-label={t("folder")}
                >
                  <span className="truncate">{folders.some(f=>f.id===folderId)?localizedFolderName(folders.find(f=>f.id===folderId)!):"Папка удалена"}</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" sideOffset={6}
                className="max-h-[min(24rem,70dvh)] w-64 overflow-y-auto rounded-2xl">
                <div className="sticky top-0 z-10 bg-popover p-2">
                  <Input aria-label="Поиск папки в редакторе" placeholder="Найти папку…"
                    maxLength={80} value={editorFolderQuery}
                    onKeyDown={event=>event.stopPropagation()}
                    onChange={event=>setEditorFolderQuery(event.target.value)}/>
                </div>
                {folderNavigationRows(folders,new Set(),editorFolderQuery).map(({folder:f,path,depth}) => (
                  <DropdownMenuItem
                    key={f.id}
                    onClick={() => {handleFolder(f.id);setEditorFolderQuery("");}}
                    title={path}
                    aria-label={f.id==="all"?localizedFolderName(f):path}
                    className={`gap-2 py-2 text-xs font-semibold ${
                      folderId === f.id ? "text-primary" : ""
                    }`}
                  >
                    <span className="min-w-0 truncate" style={{paddingLeft:depth*7}}>
                      {f.id==="all"?localizedFolderName(f):path}
                    </span>
                    {folderId === f.id && (
                      <span className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                    )}
                  </DropdownMenuItem>
                ))}
                {editorFolderQuery.trim()&&
                  folderNavigationRows(folders,new Set(),editorFolderQuery).length===1&&
                  <p className="px-3 py-2 text-xs text-muted-foreground">Другие папки не найдены</p>}
              </DropdownMenuContent>
            </DropdownMenu>
          <Popover>
            <PopoverTrigger asChild>
              <button type="button" aria-label="Напоминание" className="grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-secondary">
                <CalendarDays className="h-4 w-4"/>
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" sideOffset={8} className="w-64 rounded-xl p-3">
              <p className="mb-2 text-sm font-semibold">Напоминание к заметке</p>
              <input type="datetime-local" aria-label="Дата и время напоминания" value={reminderAt}
                onChange={event=>setReminderAt(event.target.value)}
                className="w-full rounded-lg border border-border bg-background p-2 text-sm"/>
              <div className="mt-2 flex gap-1">
                {([["hour","Через час"],["tomorrow","Завтра"],["week","Через неделю"]] as const).map(([preset,label])=>
                  <button type="button" key={preset} onClick={()=>setReminderAt(toReminderInput(reminderPresetTime(preset)))}
                    className="min-h-9 rounded-md border border-border px-2 text-[11px]">{label}</button>)}
              </div>
              <label className="mt-2 block text-xs">Повторять
                <select aria-label="Повторение напоминания" value={reminderRepeat}
                  onChange={e=>setReminderRepeat(e.target.value as ReminderRepeat|"none")}
                  className="mt-1 w-full rounded-lg border border-border bg-background p-2 text-xs">
                  <option value="none">Не повторять</option><option value="daily">Каждый день</option>
                  <option value="weekly">Каждую неделю</option>
                </select>
              </label>
              <button type="button" onClick={()=>setReminderAt("")}
                className="mt-2 rounded-lg border border-border px-3 py-2 text-xs">Убрать напоминание</button>
              <p className="mt-2 text-xs text-muted-foreground">После сохранения Android сможет показывать уведомления, если разрешить их в системе. Время может немного сдвигаться из-за энергосбережения.</p>
            </PopoverContent>
          </Popover>
          {externalConflict&&!isNew&&<button type="button" onClick={saveSeparateCopy}
            disabled={saving} aria-label="Сохранить черновик отдельной копией"
            className="rounded-lg border border-amber-500 px-2 py-1 text-xs">
            Сохранить копию
          </button>}
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            aria-label={t("save")}
            title={t("save")}
            aria-busy={saving}
            className="group ml-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-wait"
          >
            <span className="grid h-[38px] w-[38px] place-items-center rounded-full border border-border bg-secondary/50 text-white shadow-sm transition-colors duration-150 group-hover:bg-secondary group-active:bg-secondary/80 group-disabled:opacity-70 motion-reduce:transition-none">
              {saving ? (
                <LoaderCircle aria-hidden="true" className="h-[22px] w-[22px] animate-spin" strokeWidth={2.1} />
              ) : (
                // Balanced white outline: no stretched filled pictogram.
                <svg
                  aria-hidden="true"
                  className="block h-[22px] w-[22px] shrink-0 text-white"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.95}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  preserveAspectRatio="xMidYMid meet"
                >
                  <path d="M5.5 3.5H16L20.5 8v11c0 1-.8 1.8-1.8 1.8H5.3c-1 0-1.8-.8-1.8-1.8V5.5c0-1.1.9-2 2-2Z" />
                  <path d="M7.2 3.5v6.4h9.2V4" />
                  <path d="M7.3 20.8v-7.2h9.4v7.2" />
                  <path d="M9.4 16.7h5.2" strokeWidth={1.6} />
                </svg>
              )}
            </span>
          </button>
        </div>
      </header>

      {/* Sticky toolbar stack — never scrolls away, always above the canvas */}
      <div className="sticky top-0 z-50 shrink-0 bg-background pb-1">
      {recording&&<div className="mx-3 mt-2 flex items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-background px-3 py-1.5 text-xs">
        <span className="flex items-center gap-2 text-destructive"><span className="h-2 w-2 rounded-full bg-destructive" aria-hidden="true"/>Запись <span role="timer" aria-label="Время записи" className="tabular-nums">{formatAudioTime(recordingSeconds)}</span></span>
        <button type="button" aria-label="Остановить аудиозапись" onClick={stopRecording} className="rounded-md border px-3 py-1.5">Стоп</button>
      </div>}
      {savingAudio&&!recording&&<p role="status" className="mx-3 mt-2 rounded-lg border border-border px-3 py-1.5 text-xs">Сохранение аудиозаписи…</p>}
      {/* ROW 2: Action toolbar — undo/redo/mic/star + arrow + folder */}
      <div className="mx-3 mt-3">
        <div className="glass no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl px-2 py-1">
          <button
            onClick={() => editor?.chain().focus().undo().run()}
            disabled={!editor?.can().undo()}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-secondary disabled:opacity-40"
            aria-label={t("undo")}
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            onClick={() => editor?.chain().focus().redo().run()}
            disabled={!editor?.can().redo()}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-secondary disabled:opacity-40"
            aria-label={t("redo")}
          >
            <Redo2 className="h-4 w-4" />
          </button>
                    {toolVisible("audio")&&<button style={{order:10+prefs.toolbarOrder.indexOf("audio")}}
            onClick={recording ? stopRecording : startRecording}
            disabled={startingAudio||savingAudio}
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-secondary ${
              recording ? "bg-destructive text-destructive-foreground animate-pulse" : ""
            }`}
            aria-label={t("audio")}
          >
            {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>}
          {toolVisible("drawing")&&<button style={{order:10+prefs.toolbarOrder.indexOf("drawing")}} type="button" onClick={()=>editor?.chain().focus().insertWaveDrawing().run()}
            aria-label="Добавить рисунок" className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-secondary">
            <PenTool className="h-4 w-4"/>
          </button>}
          {toolVisible("camera")&&<button style={{order:10+prefs.toolbarOrder.indexOf("camera")}} type="button" onClick={()=> addCameraImage()} aria-label="Сфотографировать для заметки"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-secondary">
            <Camera className="h-4 w-4"/>
          </button>}
          {toolVisible("gallery")&&<button style={{order:10+prefs.toolbarOrder.indexOf("gallery")}} type="button" onClick={()=> addImage()} aria-label="Добавить фотографию из галереи"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-secondary">
            <ImagePlus className="h-4 w-4"/>
          </button>}
          {toolVisible("pin")&&<button
            style={{order:10+prefs.toolbarOrder.indexOf("pin")}}
            onClick={handlePin}
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-secondary ${
              pinned ? "text-primary" : "text-muted-foreground"
            }`}
            aria-label={t("star")}
            aria-pressed={pinned}
            title={pinned?"Открепить заметку":"Закрепить заметку"}
          >
            <Star className="h-4 w-4" fill={pinned ? "currentColor" : "none"} />
          </button>}

          {toolVisible("outline")&&<button style={{order:10+prefs.toolbarOrder.indexOf("outline")}} type="button" aria-label="Оглавление заметки" aria-expanded={outlineOpen}
            onClick={()=>setOutlineOpen(open=>!open)}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-secondary">
            <ListTree className="h-4 w-4"/>
          </button>}
          {toolVisible("search")&&<button style={{order:10+prefs.toolbarOrder.indexOf("search")}} type="button" onClick={()=>findOpen?dismissFind():setFindOpen(true)}
            aria-label="Найти в заметке" aria-expanded={findOpen}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-secondary">
            <Search className="h-4 w-4"/>
          </button>}
          {toolVisible("checklist")&&<Popover>
            <PopoverTrigger asChild>
              <button style={{order:10+prefs.toolbarOrder.indexOf("checklist")}} type="button" aria-label="Добавить список дел" className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-secondary">
                <ListChecks className="h-4 w-4"/>
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" sideOffset={8} className="w-52 rounded-xl p-2">
              {editor&&checklistCounts(editor).total>0&&<div className="mb-2 rounded-lg border border-border p-2">
                <p className="mb-1 text-xs text-muted-foreground">Задачи: {checklistCounts(editor).done}/{checklistCounts(editor).total}</p>
                <div className="flex gap-1">
                  <button type="button" onClick={()=>setAllChecklistItems(editor,true)} className="rounded-md bg-secondary px-2 py-2 text-xs">Выполнить все</button>
                  <button type="button" onClick={()=>setAllChecklistItems(editor,false)} className="rounded-md bg-secondary px-2 py-2 text-xs">Сбросить все</button>
                </div>
              </div>}
              {editor&&currentPageTaskCounts(editor).total>0&&pagePositions.length>1&&<div className="mb-2 rounded-lg border border-border p-2">
                <p className="mb-1 text-xs text-muted-foreground">Текущая страница: {currentPageTaskCounts(editor).done}/{currentPageTaskCounts(editor).total}</p>
                <div className="flex gap-1">
                  <button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>setCurrentPageTasksDone(editor,true)}
                    className="rounded-md bg-secondary px-2 py-2 text-xs">Выполнить страницу</button>
                  <button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>setCurrentPageTasksDone(editor,false)}
                    className="rounded-md bg-secondary px-2 py-2 text-xs">Сбросить страницу</button>
                </div>
              </div>}
              {editor&&selectedSectionTaskCounts(editor)&&<div className="mb-2 rounded-lg border border-border p-2">
                <p className="mb-1 text-xs text-muted-foreground">Задачи текущего раздела: {selectedSectionTaskCounts(editor)?.done}/{selectedSectionTaskCounts(editor)?.total}</p>
                <div className="flex gap-1">
                  <button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>setSelectedSectionTasksDone(editor,true)}
                    className="rounded-md bg-secondary px-2 py-2 text-xs">Выполнить раздел</button>
                  <button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>setSelectedSectionTasksDone(editor,false)}
                    className="rounded-md bg-secondary px-2 py-2 text-xs">Сбросить раздел</button>
                </div>
              </div>}
              <div className="mb-2 rounded-lg border border-border p-2">
                <p className="mb-1 text-xs font-semibold">Выделенные задачи</p>
                <div className="flex gap-1">
                  <button type="button" onMouseDown={event=>event.preventDefault()}
                    aria-label="Отметить выделенные задачи выполненными"
                    onClick={()=>{if(!editor)return;
                      const changed=setSelectedTasksDone(editor,true);
                      if(changed)toast.success("Выполнено выбранных задач: "+changed);
                      else toast("Выделите незавершённые пункты списка дел");
                    }} className="rounded-md bg-secondary px-2 py-2 text-xs">Выполнить выбор</button>
                  <button type="button" onMouseDown={event=>event.preventDefault()}
                    aria-label="Сбросить выполнение выделенных задач"
                    onClick={()=>{if(!editor)return;
                      const changed=setSelectedTasksDone(editor,false);
                      if(changed)toast.success("Сброшено выбранных задач: "+changed);
                      else toast("Выделите выполненные пункты списка дел");
                    }} className="rounded-md bg-secondary px-2 py-2 text-xs">Сбросить выбор</button>
                </div>
              </div>
              <p className="px-2 pb-1 text-xs font-semibold">Форма отметок</p>
              {([{shape:"square",label:"Квадрат",symbol:"□"},{shape:"circle",label:"Круг",symbol:"○"},
                {shape:"diamond",label:"Ромб",symbol:"◇"},{shape:"check",label:"Галочка",symbol:"✓"}] as const).map(choice=>(
                <button type="button" key={choice.shape} onMouseDown={event=>event.preventDefault()}
                  onClick={()=>{
                    setCheckShape(choice.shape);
                    if(!editor)return;
                    editor.chain().focus().insertContent({type:"waveChecklistItem",
                      attrs:{shape:choice.shape,done:false},content:[{type:"text",text:" "}]}).run();
                  }}
                  className={`flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-secondary ${checkShape===choice.shape?"text-primary":""}`}>
                  <span className="w-5 text-center text-lg">{choice.symbol}</span>{choice.label}
                </button>
              ))}
              <button type="button" onMouseDown={e=>e.preventDefault()}
                aria-label="Продолжить текущий пункт списка" className="w-full rounded-md bg-secondary px-2 py-2 text-xs"
                onClick={()=>{if(!editor||!continueSelectedListItem(editor))toast("Установите курсор внутри пункта списка или задачи");}}>
                Следующий пункт от курсора
               </button>
               <div className="mt-1 grid grid-cols-2 gap-1">
                 <button type="button" onMouseDown={e=>e.preventDefault()}
                   aria-label="Вставить пустую задачу перед текущей"
                   className="rounded-md border border-border px-2 py-2 text-xs"
                   onClick={()=>{if(!editor||(!insertUncheckedChecklistBefore(editor)&&!insertEmptyListItems(editor,1,"before")))toast("Установите курсор внутри пункта списка или задачи");}}>Пункт перед +</button>
                 <button type="button" onMouseDown={e=>e.preventDefault()}
                   aria-label="Вставить пустую задачу после текущей"
                   className="rounded-md border border-border px-2 py-2 text-xs"
                   onClick={()=>{if(!editor||(!insertUncheckedChecklistAfter(editor)&&!insertEmptyListItems(editor,1,"after")))toast("Установите курсор внутри пункта списка или задачи");}}>Пункт после +</button>
               </div>
              <div className="mt-1 flex items-center gap-2">
                <label className="text-xs text-muted-foreground" htmlFor="wave-quick-tasks">Новых пунктов</label>
                <select id="wave-quick-tasks" aria-label="Количество новых задач" value={quickTaskCount}
                  onChange={event=>setQuickTaskCount(Number(event.target.value))}
                  className="min-w-0 rounded-md border border-border bg-background p-2 text-xs">
                  {[1,3,5,10].map(amount=><option key={amount} value={amount}>{amount}</option>)}
                </select>
                <button type="button" onMouseDown={event=>event.preventDefault()}
                  aria-label="Добавить несколько пустых задач после текущей"
                  onClick={()=>{if(!editor||(!insertUncheckedChecklistRowsAfter(editor,quickTaskCount)&&!insertEmptyListItems(editor,quickTaskCount,"after")))toast("Установите курсор внутри пункта списка или задачи");}}
                  className="flex-1 rounded-md border border-border px-2 py-2 text-xs">После +</button>
                <button type="button" onMouseDown={event=>event.preventDefault()}
                  aria-label="Добавить несколько пустых задач перед текущей"
                  onClick={()=>{if(!editor||(!insertUncheckedChecklistRowsBefore(editor,quickTaskCount)&&!insertEmptyListItems(editor,quickTaskCount,"before")))toast("Установите курсор внутри пункта списка или задачи");}}
                  className="flex-1 rounded-md border border-border px-2 py-2 text-xs">Перед +</button>
              </div>
              <button type="button" onMouseDown={event=>event.preventDefault()}
                aria-label="Продолжить каждую выделенную задачу новым пунктом"
                title="Добавить по одному невыполненному пункту к выбранным задачам, одна отмена"
                className="mt-1 w-full rounded-md border border-border px-2 py-2 text-left text-xs"
                onClick={()=>{if(!editor)return;
                  const count=continueSelectedChecklistRows(editor)||continueSelectedOrdinaryListRows(editor);
                  if(count)toast.success("Продолжено пунктов: "+count);
                  else toast("Выделите соседние задачи или пункты одного списка");
                }}>Продолжить выбранные задачи +</button>
              <div className="mt-2 grid grid-cols-1 gap-1 border-t border-border pt-2">
                <p className="px-2 text-xs font-semibold">Преобразование без потери текста</p>
                <button type="button" onMouseDown={event=>event.preventDefault()}
                  aria-label="Превратить выделенные абзацы в задачи"
                  className="w-full rounded-md bg-secondary px-2 py-2 text-left text-xs"
                  onClick={()=>{if(!editor)return;
                    const count=convertSelectedChecklistBlocks(editor,"tasks",checkShape);
                    if(count)toast.success("Преобразовано в задачи: "+count);
                    else toast("Выделите обычные абзацы без картинок и разделителей страниц");
                  }}>Выделенные абзацы → задачи</button>
                <button type="button" onMouseDown={event=>event.preventDefault()}
                  aria-label="Превратить выбранные пункты обычного списка в задачи"
                  className="w-full rounded-md bg-secondary px-2 py-2 text-left text-xs"
                  onClick={()=>{if(!editor)return;
                    const count=convertSelectedListItemsToTasks(editor,checkShape);
                    if(count)toast.success("Преобразовано в задачи: "+count);
                    else toast("Выберите простые пункты одного обычного списка");
                  }}>Пункты списка → задачи</button>
                <button type="button" onMouseDown={event=>event.preventDefault()}
                  aria-label="Превратить выбранные задачи в абзацы"
                  className="w-full rounded-md bg-secondary px-2 py-2 text-left text-xs"
                  onClick={()=>{if(!editor)return;
                    const count=convertSelectedChecklistBlocks(editor,"paragraphs");
                    if(count)toast.success("Преобразовано в абзацы: "+count);
                    else toast("Выделите пункты списка дел");
                  }}>Выбранные задачи → абзацы</button>
                <div className="grid grid-cols-2 gap-1">
                  {(["bulletList","orderedList"] as const).map(kind=><button key={kind} type="button"
                    onMouseDown={event=>event.preventDefault()}
                    aria-label={kind==="bulletList"?"Преобразовать задачи в маркированный список":"Преобразовать задачи в нумерованный список"}
                    title="Отметки выполнения снимаются; отмена восстанавливает их"
                    className="rounded-md bg-secondary px-2 py-2 text-xs"
                    onClick={()=>{if(!editor)return;
                      const count=convertSelectedTasksToList(editor,kind);
                      if(count)toast.success("Преобразовано пунктов: "+count+"; отметки сняты");
                      else toast("Выделите соседние задачи одного раздела");
                    }}>{kind==="bulletList"?"Задачи → •":"Задачи → 1."}</button>)}
                </div>
              </div>
              <div className="mt-2 border-t border-border pt-2">
                <label htmlFor="wave-current-check-shape" className="block px-2 pb-1 text-xs font-semibold">Изменить форму выделенных отметок</label>
                <select id="wave-current-check-shape" aria-label="Изменить форму выбранной отметки"
                  defaultValue="" className="w-full rounded-md border border-border bg-background px-2 py-2 text-xs"
                  onChange={event=>{
                    if(!editor||!setSelectedChecklistShape(editor,event.target.value as CheckShape))
                      toast("Поместите курсор внутрь пункта списка");
                    event.target.value="";
                  }}>
                  <option value="" disabled>Форма текущего пункта</option>
                  <option value="square">Квадрат</option>
                  <option value="circle">Круг</option>
                  <option value="diamond">Ромб</option>
                  <option value="check">Галочка</option>
                </select>
              </div>
            </PopoverContent>
          </Popover>}
          {toolVisible("paperMood")&&<Popover>
            <PopoverTrigger asChild>
              <button style={{order:10+prefs.toolbarOrder.indexOf("paperMood")}} type="button" aria-label="Оформление листа" className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-secondary">
                <WandSparkles className="h-4 w-4"/>
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-56 rounded-xl p-2">
              <p className="px-2 py-1 text-xs font-semibold">Спокойное оформление</p>
              <div aria-label="Предпросмотр оформления листа" className="mx-1 mb-2 min-h-16 rounded-lg border p-2 text-xs" style={{backgroundColor:opaquePaperPreview(canvasBg,paperBackdrop),...paperAppearance(paperMood,paperRule,canvasBg,paperBackdrop),color:previewInk}}>
                <span className="font-semibold">Заголовок</span><span className="block">Пример текста <span aria-hidden="true" style={{borderLeft:"2px solid "+paperCaretColor(paperMood,paperRule,canvasBg,paperBackdrop)}}>&nbsp;</span></span>
              </div>
              {(paperTextContrast(previewInk,paperMood,paperRule,canvasBg,paperBackdrop)??4.5)<4.5&&<p role="status" className="mx-1 mb-2 text-[10px] text-muted-foreground">Текст может быть плохо виден на этом фоне. Цвет текста не изменён.</p>}
              {PAPER_MOODS.map(mood=><button type="button" key={mood.id}
                aria-pressed={paperMood===mood.id} onClick={()=>handlePaperMood(mood.id)}
                className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-secondary ${paperMood===mood.id?"text-primary":""}`}>
                <span className="h-6 w-6 shrink-0 rounded-md border border-border" style={{backgroundColor:opaquePaperPreview(paperMoodBackground(mood.id,paperMood==="solid"?canvasBg:solidBackgroundRef.current),paperBackdrop),...paperAppearance(mood.id,paperRule,paperMoodBackground(mood.id,paperMood==="solid"?canvasBg:solidBackgroundRef.current),paperBackdrop)}}/>
                <span className="min-w-0">{mood.name}
                  {(paperTextContrast(previewInk,mood.id,paperRule,paperMoodBackground(mood.id,paperMood==="solid"?canvasBg:solidBackgroundRef.current),paperBackdrop)??4.5)<4.5&&
                    <span className="block text-[10px] text-muted-foreground">Низкий контраст текста</span>}
                </span>
              </button>)}
            </PopoverContent>
          </Popover>}
          {toolVisible("paperRule")&&<Popover>
            <PopoverTrigger asChild>
              <button style={{order:10+prefs.toolbarOrder.indexOf("paperRule")}} type="button" aria-label="Разметка бумаги" className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-secondary">
                <Grid3X3 className="h-4 w-4"/>
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-56 rounded-xl p-2">
              <p className="px-2 py-1 text-xs font-semibold">Разметка листа</p>
              <div aria-label="Предпросмотр разметки листа" className="mx-1 mb-2 h-[84px] rounded-lg border p-2 text-xs" style={{backgroundColor:opaquePaperPreview(canvasBg,paperBackdrop),...paperAppearance(paperMood,paperRule,canvasBg,paperBackdrop),color:previewInk}}>
                <span className="font-semibold">Заголовок</span><span className="block">Пример текста <span aria-hidden="true" style={{borderLeft:"2px solid "+paperCaretColor(paperMood,paperRule,canvasBg,paperBackdrop)}}>&nbsp;</span></span>
              </div>
              {(paperTextContrast(previewInk,paperMood,paperRule,canvasBg,paperBackdrop)??4.5)<4.5&&<p role="status" className="mx-1 mb-2 text-[10px] text-muted-foreground">Текст может быть плохо виден на этой разметке. Цвет текста не изменён.</p>}
              <p className="px-2 pb-1 text-[10px] text-muted-foreground">Текущая разметка: {PAPER_RULES.find(rule=>rule.id===paperRule)?.name} · {paperRuleDescription(paperRule)}</p>
              <div className="max-h-[min(55vh,360px)] overflow-y-auto">
              {PAPER_RULES.map(rule=><button type="button" key={rule.id} onClick={()=>setPaperRule(rule.id)} aria-pressed={paperRule===rule.id}
                className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-secondary ${paperRule===rule.id?"text-primary":""}`}>
                <span aria-hidden="true" className="h-10 w-12 shrink-0 rounded-md border border-border"
                  style={{backgroundColor:opaquePaperPreview(canvasBg,paperBackdrop),...paperAppearance(paperMood,rule.id,canvasBg,paperBackdrop)}}/>
                <span className="min-w-0">{rule.name}<span className="block text-[10px] text-muted-foreground">{paperRuleDescription(rule.id)}</span>
                  {(paperTextContrast(previewInk,paperMood,rule.id,canvasBg,paperBackdrop)??4.5)<4.5&&
                    <span className="block text-[10px] text-muted-foreground">Низкий контраст текста</span>}
                </span>
              </button>)}
              </div>
            </PopoverContent>
          </Popover>}
          {toolVisible("insert")&&<Popover>
            <PopoverTrigger asChild>
              <button style={{order:10+prefs.toolbarOrder.indexOf("insert")}} type="button" aria-label="Вставить блок" className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-secondary">
                <Blocks className="h-4 w-4"/>
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" sideOffset={8} onOpenAutoFocus={e=>e.preventDefault()}
              className="max-h-[min(23rem,65dvh)] w-56 overflow-y-auto rounded-xl p-2">
              <p className="px-2 pb-1 text-xs font-semibold">Вставить в заметку</p>
              {blockChoices.map(item=><button type="button" key={item.id}
                onPointerDown={e=>e.preventDefault()} onMouseDown={e=>e.preventDefault()}
                onClick={()=>chooseBlock(item.id)}
                className="flex min-h-10 w-full items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-secondary">
                <span className="w-5 text-center">{item.icon}</span>{item.label}
              </button>)}
            </PopoverContent>
          </Popover>}
          {toolVisible("direction")&&<>
          <button style={{order:10+prefs.toolbarOrder.indexOf("direction")}} type="button" aria-label="Направление текста справа налево"
            title="Изменить направление текущего абзаца или выделенных абзацев"
            onMouseDown={event=>event.preventDefault()}
            onClick={()=>{if(!editor)return;
              const next=editor.state.selection.$from.parent.attrs.textDirection==="rtl"?"ltr":"rtl";
              if(!setWaveTextDirection(editor,next))toast("Выделите текстовый блок");
            }}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-secondary">
            <span aria-hidden="true" className="text-xs font-bold">RTL</span>
          </button>
          <button style={{order:10+prefs.toolbarOrder.indexOf("direction")}} type="button" title="Определить направление выделенных абзацев по первой букве"
            aria-label="Автоматическое направление текста"
            onMouseDown={event=>event.preventDefault()}
            className="grid h-8 shrink-0 place-items-center rounded-full px-2 text-xs font-semibold hover:bg-secondary"
            onClick={()=>{if(!editor)return;
              const changed=setWaveTextDirection(editor,"auto");
              if(changed)toast.success("Направление абзацев обновлено");
            }}>Авто RTL</button>
          <button style={{order:10+prefs.toolbarOrder.indexOf("direction")}} type="button" title="Определить направление во всех абзацах и задачах заметки"
            aria-label="Автоматическое направление всей заметки"
            onMouseDown={event=>event.preventDefault()}
            className="grid h-8 shrink-0 place-items-center rounded-full px-2 text-xs font-semibold hover:bg-secondary"
            onClick={()=>{if(!editor)return;
              const changed=setWaveTextDirection(editor,"auto","document");
              if(changed)toast.success("Направление обновлено в "+changed+" блоках");
            }}>Все RTL</button>
          <button style={{order:10+prefs.toolbarOrder.indexOf("direction")}} type="button"
            aria-label="Автоматическое направление текста текущей страницы"
            title="Определить направление только на странице с курсором"
            onMouseDown={event=>event.preventDefault()}
            className="grid h-8 shrink-0 place-items-center rounded-full px-2 text-xs font-semibold hover:bg-secondary"
            onClick={()=>{if(!editor)return;
              const count=setWaveTextDirection(editor,"auto","page");
              if(count)toast.success("Направление на странице обновлено: "+count);
              else toast("Выберите текст на одной странице");
            }}>RTL страница</button>
          <button style={{order:10+prefs.toolbarOrder.indexOf("direction")}} type="button"
            aria-label="Справа налево на текущей странице"
            title="Применить RTL только к блокам одной страницы"
            onMouseDown={event=>event.preventDefault()}
            className="grid h-8 shrink-0 place-items-center rounded-full px-2 text-xs font-semibold hover:bg-secondary"
            onClick={()=>{if(!editor)return;
              const n=setWaveTextDirection(editor,"rtl","page");
              if(n)toast.success("RTL установлен для "+n+" блоков");
              else toast("Уже RTL или выделены разные страницы");
            }}>Стр. RTL</button>
          <button style={{order:10+prefs.toolbarOrder.indexOf("direction")}} type="button"
            aria-label="Слева направо на текущей странице"
            title="Применить LTR только к блокам одной страницы"
            onMouseDown={event=>event.preventDefault()}
            className="grid h-8 shrink-0 place-items-center rounded-full px-2 text-xs font-semibold hover:bg-secondary"
            onClick={()=>{if(!editor)return;
              const n=setWaveTextDirection(editor,"ltr","page");
              if(n)toast.success("LTR установлен для "+n+" блоков");
              else toast("Уже LTR или выделены разные страницы");
            }}>Стр. LTR</button>
          <button style={{order:10+prefs.toolbarOrder.indexOf("direction")}} type="button"
            aria-label="Автоматическое направление текста внутри раздела"
            title="Определить направление только внутри текущего вложенного раздела"
            onMouseDown={event=>event.preventDefault()}
            className="grid h-8 shrink-0 place-items-center rounded-full px-2 text-xs font-semibold hover:bg-secondary"
            onClick={()=>{if(!editor)return;
              const count=setWaveTextDirection(editor,"auto","section");
              if(count)toast.success("Направление в разделе обновлено: "+count);
              else toast("Установите курсор внутри раздела");}}>RTL раздела</button>
          <button style={{order:10+prefs.toolbarOrder.indexOf("direction")}} type="button"
            aria-label="Справа налево внутри текущего раздела"
            title="Сделать RTL во всех текстовых блоках текущего вложенного раздела"
            onMouseDown={event=>event.preventDefault()}
            className="grid h-8 shrink-0 place-items-center rounded-full px-2 text-xs font-semibold hover:bg-secondary"
            onClick={()=>{if(!editor)return;
              const count=setWaveTextDirection(editor,"rtl","section");
              if(count)toast.success("RTL установлен для "+count+" блоков раздела");
              else toast("Установите курсор внутри раздела или направление уже RTL");
            }}>Разд. RTL</button>
          <button style={{order:10+prefs.toolbarOrder.indexOf("direction")}} type="button"
            aria-label="Слева направо внутри текущего раздела"
            title="Сделать LTR во всех текстовых блоках текущего вложенного раздела"
            onMouseDown={event=>event.preventDefault()}
            className="grid h-8 shrink-0 place-items-center rounded-full px-2 text-xs font-semibold hover:bg-secondary"
            onClick={()=>{if(!editor)return;
              const count=setWaveTextDirection(editor,"ltr","section");
              if(count)toast.success("LTR установлен для "+count+" блоков раздела");
              else toast("Установите курсор внутри раздела или направление уже LTR");
            }}>Разд. LTR</button>
          </>}
          {editor&&toolVisible("formatting")&&(
            <div style={{order:10+prefs.toolbarOrder.indexOf("formatting")}}
              className="flex shrink-0 items-center gap-1" aria-label="Группа форматирования">
              <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-border" />
              <FormatButton active={editor.isActive("bold")} onClick={() => scoped()?.toggleBold().run()} label="Bold">
                <Bold className="h-4 w-4" />
              </FormatButton>
              <FormatButton active={editor.isActive("italic")} onClick={() => scoped()?.toggleItalic().run()} label="Italic">
                <Italic className="h-4 w-4" />
              </FormatButton>
              <FormatButton active={editor.isActive("underline")} onClick={() => scoped()?.toggleUnderline().run()} label="Underline">
                <UnderlineIcon className="h-4 w-4" />
              </FormatButton>
              <FormatButton active={editor.isActive("strike")} onClick={() => scoped()?.toggleStrike().run()} label="Strikethrough">
                <Strikethrough className="h-4 w-4" />
              </FormatButton>
            </div>
          )}
        </div>
        {slashText!==null && <div ref={slashListRef} className="mt-2 max-h-44 overflow-y-auto rounded-xl border border-border bg-card p-1 shadow-lg"
            role="listbox" aria-label="Быстрое меню вставки">
            {visibleSlashChoices.length?visibleSlashChoices.map((item,index)=><button type="button" key={item.id}
              role="option" aria-selected={slashActive===index}
              onPointerDown={event=>event.preventDefault()} onMouseDown={event=>event.preventDefault()} onClick={()=>chooseBlock(item.id,true)}
              className={"flex min-h-9 w-full items-center gap-2 rounded-lg px-3 text-left text-xs hover:bg-secondary "+
                (slashActive===index?"bg-secondary font-semibold":"")}>
              <span className="w-5 text-center">{item.icon}</span>{item.label}
            </button>):<p className="px-3 py-2 text-xs text-muted-foreground">Команда не найдена</p>}
            <p className="px-3 py-1 text-[10px] text-muted-foreground">↑ ↓ выбор · Enter вставить · Esc закрыть</p>
          </div>}
        {editor&&toolVisible("pageActions")&&<div className="mt-2 flex flex-wrap items-center gap-1 rounded-lg border border-border px-2 py-1" aria-label="Страницы и перемещение блоков">
          <span className="mr-1 text-xs text-muted-foreground">Страница {currentPage}/{pagePositions.length}</span>
          <button type="button" aria-label="Предыдущая страница" disabled={currentPage<=1}
            className="rounded-md border px-2 py-1 text-xs disabled:opacity-30"
            onClick={()=>navigateWavePage(editor,currentPage-2)}>‹</button>
          <button type="button" aria-label="Следующая страница" disabled={currentPage>=pagePositions.length}
            className="rounded-md border px-2 py-1 text-xs disabled:opacity-30"
            onClick={()=>navigateWavePage(editor,currentPage)}>›</button>
          <details className="w-full sm:w-auto">
            <summary className="cursor-pointer select-none rounded-md border px-3 py-1 text-xs font-medium">Страницы · управление</summary>
            <div className="mt-2 flex flex-wrap items-center gap-1">
          <button type="button" aria-label="Перейти к первой странице" disabled={currentPage===1}
            className="rounded-md border px-2 py-1 text-xs disabled:opacity-30"
            onClick={()=>navigateWavePage(editor,0)}>Первая</button>
          <button type="button" aria-label="Перейти к последней странице" disabled={currentPage===pagePositions.length}
            className="rounded-md border px-2 py-1 text-xs disabled:opacity-30"
            onClick={()=>navigateWavePage(editor,pagePositions.length-1)}>Последняя</button>
          <button type="button" aria-label="К началу текущей страницы"
            className="rounded-md border px-2 py-1 text-xs"
            onClick={()=>navigateWavePage(editor,currentPage-1,"start")}>К началу текста</button>
          <button type="button" aria-label="К концу текущей страницы"
            className="rounded-md border px-2 py-1 text-xs"
            onClick={()=>navigateWavePage(editor,currentPage-1,"end")}>К концу текста</button>
          {currentPage>1&&<button type="button" aria-label="Переименовать текущую страницу"
            className="rounded-md border px-2 py-1 text-xs"
            onClick={()=>{
              const {doc,selection}=editor.state;
              if(noteCurrentPage(doc,selection.from)!==noteCurrentPage(doc,selection.empty?selection.to:Math.max(selection.from,selection.to-1))){
                toast("Выделение должно находиться на одной странице");return;
              }
              const found=renameCurrentPage(doc,selection.from,"");
              if(!found)return;
              const current=String(editor.state.doc.nodeAt(found.pos)?.attrs.label||"");
              setPageRename({pos:found.pos,label:current,doc:editor.state.doc});
            }}>Название страницы</button>}
          {pagePositions.length>1&&<input type="number" min={1} max={pagePositions.length}
            step={1} defaultValue={currentPage} key={currentPage}
            aria-label="Перейти к странице заметки по номеру"
            title="Номер страницы, Enter для перехода"
            className="w-16 rounded-md border border-border bg-background p-1 text-center text-xs"
            onKeyDown={event=>{if(event.key==="Enter"){event.preventDefault();event.currentTarget.blur();}}}
            onBlur={event=>{
              const number=Number(event.currentTarget.value);
              if(Number.isSafeInteger(number)&&number>=1&&number<=pagePositions.length){
                if(number!==currentPage&&!navigateWavePage(editor,number-1))
                  event.currentTarget.value=String(currentPage);
              }else event.currentTarget.value=String(currentPage);
            }}/>}
          {pagePositions.length>1&&<button type="button" className="rounded-md border px-2 py-1 text-xs"
            aria-expanded={pageFinderOpen} aria-label="Поиск страницы по названию"
            onMouseDown={event=>event.preventDefault()}
            onClick={()=>{setPageFinderOpen(open=>!open);setPageQuery("");}}>Найти страницу</button>}
          {pageFinderOpen&&pagePositions.length>1&&<div className="w-full rounded-lg border border-border p-2">
            <Input aria-label="Поиск по названиям страниц" placeholder="Название или номер страницы…" maxLength={100}
              value={pageQuery} onChange={event=>setPageQuery(event.target.value)}/>
            <div className="mt-1 max-h-40 overflow-y-auto">
              {findNamedPages(editor.state.doc,pageQuery).map(({index,name})=><button type="button" key={index}
                aria-current={index===currentPage-1?"page":undefined}
                className="flex w-full items-center gap-2 rounded px-2 py-2 text-left text-xs hover:bg-secondary"
                onClick={()=>{if(navigateWavePage(editor,index)){setPageFinderOpen(false);setPageQuery("");}}}>
                <span className="shrink-0 text-muted-foreground">{index+1}</span><span className="min-w-0 break-words">{name}</span>
              </button>)}
              {!findNamedPages(editor.state.doc,pageQuery).length&&<p className="p-2 text-xs text-muted-foreground">Страницы не найдены</p>}
            </div>
          </div>}
          {pagePositions.length>1&&<select aria-label="Выбрать страницу" value={String(currentPage)}
            onChange={event=>{navigateWavePage(editor,Number(event.target.value)-1);}}
            className="max-w-32 rounded-md border border-border bg-background p-1 text-xs">
            {pageDisplayNames(editor.state.doc).map((name,index)=><option key={index} value={index+1}>{name}</option>)}
          </select>}
          {currentPage>1&&<button type="button" aria-label="Объединить с предыдущей страницей"
            className="rounded-md border px-2 py-1 text-xs"
            onMouseDown={event=>event.preventDefault()}
            onClick={()=>{if(!mergeCurrentPageWithPrevious(editor))toast("Выделение должно находиться на одной странице");}}>
            Объединить страницы</button>}
          <button type="button" aria-label="Добавить пустую страницу перед текущей" className="rounded-md border px-2 py-1 text-xs"
            onClick={()=>{if(!insertBlankPageBefore(editor))toast("Не удалось добавить страницу");}}>Страница перед +</button>
          <button type="button" aria-label="Добавить три пустые страницы перед текущей"
            title="Три чистые страницы перед выбранной, одна отмена"
            onMouseDown={event=>event.preventDefault()}
            className="rounded-md border px-2 py-1 text-xs"
            onClick={()=>{if(!insertBlankPagesBefore(editor,3))toast("Выберите текст одной страницы");}}>Перед +3</button>
          <button type="button" aria-label="Добавить пять пустых страниц перед текущей"
            title="Пять чистых страниц перед выбранной, одна отмена"
            onMouseDown={event=>event.preventDefault()}
            className="rounded-md border px-2 py-1 text-xs"
            onClick={()=>{if(!insertBlankPagesBefore(editor,5))toast("Выберите текст одной страницы");}}>Перед +5</button>
          <button type="button" aria-label="Разделить страницу в месте курсора"
            title="Создать следующую страницу с текста после курсора, включая цитату или информационный блок"
            className="rounded-md border px-2 py-1 text-xs"
            onMouseDown={event=>event.preventDefault()}
            onClick={()=>{if(!splitPageAtCaret(editor))toast("Поставьте курсор внутри обычного абзаца или цитаты, вне защищённого текста");}}>Разделить здесь</button>
          <button type="button" aria-label="Начать новую страницу с выбранного блока или группы"
            onMouseDown={event=>event.preventDefault()}
            className="rounded-md border px-2 py-1 text-xs"
            onClick={()=>{if(!splitPageBeforeBlock(editor))toast("Выберите блок или группу после начала одной страницы");}}>Страница с блока</button>
          <button type="button" aria-label="Разделить текущую страницу по десять блоков"
            title="Разделить по 10 целых блоков, не по высоте листа. Одна отмена."
            className="rounded-md border px-2 py-1 text-xs" onMouseDown={event=>event.preventDefault()}
            onClick={()=>{const added=splitWavePageByBlocks(editor,10);toast(added?"Добавлено страниц: "+added:"Нет подходящих блоков для разделения");}}>По 10 блоков</button>
          <button type="button" aria-label="Разделить текущую страницу по высоте листа"
            title="Разделить по высоте A4, включая длинные абзацы, списки и цитаты. Защищённые блоки остаются целыми."
            className="rounded-md border px-2 py-1 text-xs" onMouseDown={event=>event.preventDefault()}
            onClick={()=>{const result=splitWavePageByMeasuredHeight(editor);
              if(!result){toast("Не удалось измерить страницу. Дождитесь загрузки содержимого.");return;}
              toast((result.added?"Добавлено страниц: "+result.added:"Разделение не требуется")+(result.oversized?". Крупных блоков оставлено целиком: "+result.oversized:""));}}>По высоте листа</button>
          <button type="button" aria-label="Разделить всю заметку по высоте листа"
            className="rounded-md border px-2 py-1 text-xs" onMouseDown={event=>event.preventDefault()}
            onClick={()=>{const result=splitWavePageByMeasuredHeight(editor,"document");
              toast(result?(result.added?"Добавлено страниц: "+result.added:"Разделение не требуется")+(result.oversized?". Крупных блоков оставлено целиком: "+result.oversized:""):"Не удалось измерить все страницы");}}>Вся заметка по высоте</button>
          <button type="button" aria-label="Разделить длинный абзац по высоте листа"
            className="rounded-md border px-2 py-1 text-xs" onMouseDown={event=>event.preventDefault()}
            onClick={()=>{if(!splitOversizedWaveParagraph(editor))toast("Выберите длинный обычный абзац, который не помещается на листе");}}>Длинный абзац</button>
          <button type="button" aria-label="Разделить длинный список, цитату или информационный блок по высоте листа" className="rounded-md border px-2 py-1 text-xs" onMouseDown={event=>event.preventDefault()}
            onClick={()=>{if(!splitOversizedWaveContainer(editor))toast("Выберите список, цитату или информационный блок, где целые пункты можно перенести на следующий лист");}}>Список / цитата / блок</button>
          <label className="flex items-center gap-1 rounded-md border px-2 py-1 text-xs" title="Добавляет границы при вводе, объединяет только автоматически созданные безымянные страницы после удаления текста.">
            <input type="checkbox" checked={livePageSplit} onChange={event=>{try{saveEditorPreferences({livePageSplit:event.target.checked});}catch{toast.error("Не удалось сохранить настройку авторазбивки");}}}/>
            Авторазбивка при вводе
          </label>
          <button type="button" aria-label="Объединить со следующей страницей" disabled={currentPage>=pagePositions.length}
            className="rounded-md border px-2 py-1 text-xs disabled:opacity-30"
            onClick={()=>{if(!mergeCurrentPageWithNext(editor))toast("Не удалось объединить страницы");}}>Со след. объединить</button>
          {currentPage>=3&&<button type="button" aria-label="Объединить с двумя предыдущими страницами"
            className="rounded-md border px-2 py-1 text-xs"
            onMouseDown={event=>event.preventDefault()}
            onClick={()=>{if(!mergePrecedingWavePages(editor,2))toast("Выберите текст одной страницы");}}>Объединить −2</button>}
          {currentPage>=4&&<button type="button" aria-label="Объединить с тремя предыдущими страницами"
            className="rounded-md border px-2 py-1 text-xs"
            onMouseDown={event=>event.preventDefault()}
            onClick={()=>{if(!mergePrecedingWavePages(editor,3))toast("Выберите текст одной страницы");}}>Объединить −3</button>}
          {pagePositions.length-currentPage>=2&&<button type="button" aria-label="Объединить с двумя следующими страницами"
            className="rounded-md border px-2 py-1 text-xs"
            onMouseDown={event=>event.preventDefault()}
            onClick={()=>{if(!mergeFollowingWavePages(editor,2))toast("Выберите текст одной страницы");}}>Объединить +2</button>}
          {pagePositions.length-currentPage>=3&&<button type="button" aria-label="Объединить с тремя следующими страницами"
            className="rounded-md border px-2 py-1 text-xs"
            onMouseDown={event=>event.preventDefault()}
            onClick={()=>{if(!mergeFollowingWavePages(editor,3))toast("Выберите текст одной страницы");}}>Объединить +3</button>}
          <button type="button" aria-label="Добавить пустую страницу после текущей" className="rounded-md border px-2 py-1 text-xs"
            onClick={()=>{if(!insertBlankPageAfter(editor))toast("Не удалось добавить страницу");}}>Страница +</button>
          <button type="button" aria-label="Добавить три пустые страницы после текущей"
            title="Три чистые страницы, одна операция отмены"
            onMouseDown={event=>event.preventDefault()}
            className="rounded-md border px-2 py-1 text-xs"
            onClick={()=>{if(!insertBlankPagesAfter(editor,3))toast("Выберите текст одной страницы");}}>+3 страницы</button>
           <button type="button" aria-label="Добавить пять пустых страниц после текущей"
             title="Пять чистых страниц, одна операция отмены"
             onMouseDown={event=>event.preventDefault()}
             className="rounded-md border px-2 py-1 text-xs"
             onClick={()=>{if(!insertBlankPagesAfter(editor,5))toast("Выберите текст одной страницы");}}>+5 страниц</button>
          <button type="button" aria-label="Удалить пустую текущую страницу" disabled={currentPage<=1}
            className="rounded-md border px-2 py-1 text-xs disabled:opacity-30"
            onClick={()=>{if(!removeEmptyCurrentPage(editor))toast("Удалить можно только пустую страницу");}}>Пустую −</button>
          <button type="button" aria-label="Удалить все пустые страницы"
            className="rounded-md border px-2 py-1 text-xs"
            onClick={()=>{const count=removeAllEmptyPages(editor);if(count)toast.success("Удалено пустых страниц: "+count);else toast("Пустых страниц нет");}}>
            Убрать пустые
          </button>
          <button type="button" aria-label="Дублировать текущую страницу" className="rounded-md border px-2 py-1 text-xs"
            onClick={()=>{if(!duplicateCurrentPage(editor))toast("Не удалось дублировать страницу");}}>Копия страницы</button>
          <button type="button" aria-label="Создать две копии текущей страницы"
            title="Две копии страницы с текстом и вложениями, одна отмена"
            onMouseDown={event=>event.preventDefault()}
            className="rounded-md border px-2 py-1 text-xs"
            onClick={()=>{if(!duplicateCurrentPageMultiple(editor,2))toast("Выберите текст только одной страницы");}}>Копия ×2</button>
          <button type="button" aria-label="Создать три копии текущей страницы"
            title="Три копии страницы с текстом и вложениями, одна отмена"
            onMouseDown={event=>event.preventDefault()}
            className="rounded-md border px-2 py-1 text-xs"
            onClick={()=>{if(!duplicateCurrentPageMultiple(editor,3))toast("Выберите текст только одной страницы");}}>Копия ×3</button>
          <button type="button" aria-label="Переместить страницу выше" disabled={currentPage<=2}
            className="rounded-md border px-2 py-1 text-xs disabled:opacity-30"
            onClick={()=>moveCurrentPage(editor,"up")}>Стр. ↑</button>
          <button type="button" aria-label="Переместить страницу ниже" disabled={currentPage<=1||currentPage>=pagePositions.length}
            className="rounded-md border px-2 py-1 text-xs disabled:opacity-30"
            onClick={()=>moveCurrentPage(editor,"down")}>Стр. ↓</button>
           <button type="button" aria-label="Переместить страницу в начало"
             onMouseDown={event=>event.preventDefault()} disabled={currentPage<=2}
             className="rounded-md border px-2 py-1 text-xs disabled:opacity-30"
             onClick={()=>{if(!moveCurrentPageToEdge(editor,"first"))toast("Не удалось переместить страницу");}}>Стр. ⇤</button>
           <button type="button" aria-label="Переместить страницу в конец"
             onMouseDown={event=>event.preventDefault()}
             disabled={currentPage<=1||currentPage>=pagePositions.length}
             className="rounded-md border px-2 py-1 text-xs disabled:opacity-30"
             onClick={()=>{if(!moveCurrentPageToEdge(editor,"last"))toast("Не удалось переместить страницу");}}>Стр. ⇥</button>
           <label className="inline-flex items-center gap-1 text-xs">
             <span>Переместить на</span>
             <input type="number" min={2} max={pagePositions.length} step={1}
               aria-label="Номер страницы для перемещения" value={targetPageNumber}
               onChange={event=>setTargetPageNumber(Number(event.target.value))}
               className="w-14 rounded-md border border-border bg-background px-1 py-1 text-center"/>
           </label>
           <button type="button" aria-label="Переместить страницу на указанный номер"
             disabled={currentPage<=1||!Number.isSafeInteger(targetPageNumber)||targetPageNumber<2||targetPageNumber>pagePositions.length||targetPageNumber===currentPage}
             className="rounded-md border px-2 py-1 text-xs disabled:opacity-30"
             onMouseDown={event=>event.preventDefault()}
             onClick={()=>{if(!moveCurrentPageToIndex(editor,targetPageNumber-1))toast("Выберите страницу от 2 до "+pagePositions.length);}}>Переместить</button>
           {pagePositions.length>1&&<button type="button" aria-label="Управление диапазоном страниц"
             onMouseDown={event=>event.preventDefault()} className="rounded-md border px-2 py-1 text-xs"
             onClick={()=>setPageRange({doc:editor.state.doc,first:Math.min(currentPage,pagePositions.length-1),last:Math.min(currentPage+1,pagePositions.length),target:2,action:"merge"})}>
             Диапазон страниц
           </button>}
           <button type="button" aria-label="Автоматическое направление текста текущей страницы"
             onMouseDown={event=>event.preventDefault()}
             className="rounded-md border px-2 py-1 text-xs"
             onClick={()=>{const changed=setWaveTextDirection(editor,"auto","page");
               if(changed)toast.success("Обновлено блоков на странице: "+changed);
               else toast("Направление менять не нужно");}}>Авто RTL стр.</button>
            </div>
          </details>
          <details className="w-full sm:w-auto">
            <summary className="cursor-pointer select-none rounded-md border px-3 py-1 text-xs font-medium">Блоки · управление</summary>
            <div className="mt-2 flex flex-wrap items-center gap-1">
          <button type="button" aria-label="Поднять блок или группу" className="rounded-md border px-2 py-1 text-xs"
            title="Переместить блок или выделенную группу вверх" onClick={()=>moveSelectedWaveBlock(editor,"up")}>↑</button>
          <button type="button" aria-label="Опустить блок или группу" className="rounded-md border px-2 py-1 text-xs"
            title="Переместить блок или выделенную группу вниз" onClick={()=>moveSelectedWaveBlock(editor,"down")}>↓</button>
          <WaveBlockDrag editor={editor}/>
          <button type="button" aria-label="Переместить выбранный блок или группу в начало страницы"
            title="Переместить блоки в начало текущей страницы, сохранив текст и вложения"
            onMouseDown={event=>event.preventDefault()}
            className="rounded-md border px-2 py-1 text-xs"
            onClick={()=>{if(!moveWaveBlocksToPageEdge(editor,"start"))toast("Блок уже в начале страницы или выделение пересекает страницы");}}>Блок ⇤</button>
          <button type="button" aria-label="Переместить выбранный блок или группу в конец страницы"
            title="Переместить блоки в конец текущей страницы, сохранив текст и вложения"
            onMouseDown={event=>event.preventDefault()}
            className="rounded-md border px-2 py-1 text-xs"
            onClick={()=>{if(!moveWaveBlocksToPageEdge(editor,"end"))toast("Блок уже в конце страницы или выделение пересекает страницы");}}>Блок ⇥</button>
          <button type="button" aria-label="Увеличить отступ пункта нумерованного или маркированного списка"
            title="Создать вложенный уровень списка, сохранив нумерацию"
            onMouseDown={event=>event.preventDefault()}
            className="rounded-md border px-2 py-1 text-xs"
            onClick={()=>{if(!editor.chain().focus().sinkListItem("listItem").run())toast("Установите курсор в пункт списка");}}>Список ↘</button>
          <button type="button" aria-label="Уменьшить отступ пункта нумерованного или маркированного списка"
            title="Вернуть пункт списка на внешний уровень"
            onMouseDown={event=>event.preventDefault()}
            className="rounded-md border px-2 py-1 text-xs"
            onClick={()=>{if(!editor.chain().focus().liftListItem("listItem").run())toast("Установите курсор во вложенный пункт списка");}}>Список ↗</button>
          <button type="button" aria-label="Перенести блок на предыдущую страницу"
            className="rounded-md border px-2 py-1 text-xs"
            title="Перенести блок или выделенную группу на предыдущую страницу, сохранив вложения"
            onMouseDown={event=>event.preventDefault()}
            onClick={()=>{if(!moveWaveBlocksToAdjacentPage(editor,"previous"))toast("Выберите блок на странице после первой");}}>⇤ Стр.</button>
          <button type="button" aria-label="Перенести блок на следующую страницу"
            className="rounded-md border px-2 py-1 text-xs"
            title="Перенести блок или выделенную группу на следующую страницу, сохранив вложения"
            onMouseDown={event=>event.preventDefault()}
            onClick={()=>{if(!moveWaveBlocksToAdjacentPage(editor,"next"))toast("Выберите блок перед следующей страницей");}}>Стр. ⇥</button>
          <label className="inline-flex items-center gap-1 text-xs">
            <span>Блок на стр.</span>
            <input type="number" min={1} max={pagePositions.length} step={1}
              aria-label="Номер страницы назначения блока" value={targetBlockPageNumber}
              onChange={event=>setTargetBlockPageNumber(Number(event.target.value))}
              className="w-14 rounded-md border border-border bg-background px-1 py-1 text-center"/>
          </label>
          <button type="button" aria-label="Перенести выбранный блок или группу на указанную страницу"
            onMouseDown={event=>event.preventDefault()}
            disabled={pagePositions.length<2||!Number.isSafeInteger(targetBlockPageNumber)||
              targetBlockPageNumber<1||targetBlockPageNumber>pagePositions.length}
            className="rounded-md border px-2 py-1 text-xs disabled:opacity-30"
            onClick={()=>{if(!moveWaveBlocksToPage(editor,targetBlockPageNumber))toast("Выберите блок на другой странице");}}>
            Перенести блок</button>
          <button type="button" aria-label="Скопировать выбранные блоки на указанную страницу"
            title="Оригиналы остаются на месте, оформление и фото сохраняются"
            onMouseDown={event=>event.preventDefault()}
            disabled={pagePositions.length<2||!Number.isSafeInteger(targetBlockPageNumber)||
              targetBlockPageNumber<1||targetBlockPageNumber>pagePositions.length}
            className="rounded-md border px-2 py-1 text-xs disabled:opacity-30"
            onClick={()=>{if(!copyWaveBlocksToPage(editor,targetBlockPageNumber))toast("Выберите блок на другой странице");}}>
            Копия на страницу</button>
          <button type="button" aria-label="Перенести блок в начало указанной страницы"
            title="Перенести блок или группу перед существующим содержимым страницы"
            onMouseDown={event=>event.preventDefault()}
            disabled={pagePositions.length<2||!Number.isSafeInteger(targetBlockPageNumber)||
              targetBlockPageNumber<1||targetBlockPageNumber>pagePositions.length}
            className="rounded-md border px-2 py-1 text-xs disabled:opacity-30"
            onClick={()=>{if(!moveWaveBlocksToPage(editor,targetBlockPageNumber,"start"))toast("Выберите блок на другой странице");}}>
            Блок в начало стр.</button>
          <button type="button" aria-label="Копировать блок в начало указанной страницы"
            title="Оригинал остаётся на месте, копия появляется перед содержимым страницы"
            onMouseDown={event=>event.preventDefault()}
            disabled={pagePositions.length<2||!Number.isSafeInteger(targetBlockPageNumber)||
              targetBlockPageNumber<1||targetBlockPageNumber>pagePositions.length}
            className="rounded-md border px-2 py-1 text-xs disabled:opacity-30"
            onClick={()=>{if(!copyWaveBlocksToPage(editor,targetBlockPageNumber,"start"))toast("Выберите блок на другой странице");}}>
            Копия в начало стр.</button>
          <button type="button" aria-label="Перенести выбранные блоки на новую страницу"
            title="Создать страницу после текущей и перенести выбранные блоки одним действием"
            onMouseDown={event=>event.preventDefault()} className="rounded-md border px-2 py-1 text-xs"
            onClick={()=>{if(!transferWaveBlocksToNewPage(editor,"move"))toast("Выберите блоки одной страницы или поставьте курсор внутри списка или цитаты");}}>Блок на новую стр.</button>
          <button type="button" aria-label="Копировать выбранные блоки на новую страницу"
            title="Создать страницу после текущей, оставив оригиналы на месте"
            onMouseDown={event=>event.preventDefault()} className="rounded-md border px-2 py-1 text-xs"
            onClick={()=>{if(!transferWaveBlocksToNewPage(editor,"copy"))toast("Выберите блоки одной страницы или поставьте курсор внутри списка или цитаты");}}>Копия на новую стр.</button>
          <button type="button" aria-label="Вложить блок в раздел" title="Переместить блок или выделенную группу в предыдущий раздел"
            onMouseDown={event=>event.preventDefault()} className="rounded-md border px-2 py-1 text-xs" onClick={()=>{if(!nestSelectedWaveBlock(editor))toast("Выберите блоки сразу после раздела");}}>↘</button>
          <button type="button" aria-label="Дублировать блок или группу"
            className="rounded-md border px-2 py-1 text-xs" title="Дублировать блок или выделенную группу" onClick={()=>duplicateSelectedWaveBlock(editor)}>⧉</button>
          <select aria-label="Изменить тип информационного блока" defaultValue=""
            className="max-w-32 rounded-md border border-border bg-background px-1 py-1 text-xs"
            onChange={event=>{
              const kind=event.target.value as CalloutKind;
              if(!setSelectedCalloutKind(editor,kind))toast("Поместите курсор внутрь информационного блока");
              event.target.value="";
            }}>
            <option value="" disabled>Тип блока</option>
            <option value="important">Важно</option>
            <option value="tip">Совет</option>
            <option value="warning">Предупреждение</option>
            <option value="info">Информация</option>
          </select>
          <button type="button" aria-label="Убрать рамку информационного блока"
            title="Сохранить все вложенные блоки, убрав только рамку"
            onMouseDown={event=>event.preventDefault()} className="rounded-md border px-2 py-1 text-xs"
            onClick={()=>{if(!unwrapSelectedCallout(editor))toast("Выберите один информационный блок");}}>Убрать рамку</button>
          <button type="button" aria-label="Переместить выбранные блоки в начало текущего раздела"
            onMouseDown={event=>event.preventDefault()} title="Без изменения соседних разделов"
            className="rounded-md border px-2 py-1 text-xs"
            onClick={()=>{if(!moveWaveBlocksToSectionEdge(editor,"start"))toast("Выберите блоки внутри раздела");}}>Блок ⇤ раздел</button>
          <button type="button" aria-label="Переместить выбранные блоки в конец текущего раздела"
            onMouseDown={event=>event.preventDefault()} title="Без изменения соседних разделов"
            className="rounded-md border px-2 py-1 text-xs"
            onClick={()=>{if(!moveWaveBlocksToSectionEdge(editor,"end"))toast("Выберите блоки внутри раздела");}}>Блок ⇥ раздел</button>
          <button type="button" aria-label="Снова скрыть все открытые ответы Tape"
            title="Скрыть раскрытые ответы без изменения сохранённого текста"
            onMouseDown={event=>event.preventDefault()}
            className="rounded-md border px-2 py-1 text-xs"
            onClick={()=>{const count=closeRevealedTape(editor);
              if(count)toast.success("Скрыто ответов: "+count);
              else toast("Все ответы Tape уже скрыты");
            }}>Скрыть Tape</button>
          <button type="button" aria-label="Убрать скрытие выбранного ответа Tape"
            title="Снять скрытие только с выбранного ответа, сохранив текст и оформление"
            onMouseDown={event=>event.preventDefault()} className="rounded-md border px-2 py-1 text-xs"
            onClick={()=>{if(removeSelectedTape(editor))toast.success("Скрытие ответа снято");else toast("Выделите скрытый текст одного абзаца или поставьте курсор внутри ответа");}}>Убрать Tape</button>
          <button type="button" aria-label="Переместить раздел вверх" title="Переместить весь раздел вверх" className="rounded-md border px-2 py-1 text-xs" onClick={()=>moveContainingWaveSection(editor,"up")}>Раздел ↑</button>
          <button type="button" aria-label="Переместить раздел вниз" title="Переместить весь раздел вниз" className="rounded-md border px-2 py-1 text-xs" onClick={()=>moveContainingWaveSection(editor,"down")}>Раздел ↓</button>
          <button type="button" aria-label="Дублировать раздел" title="Дублировать раздел со всеми блоками" className="rounded-md border px-2 py-1 text-xs" onClick={()=>duplicateContainingWaveSection(editor)}>Раздел ⧉</button>
          <button type="button" aria-label="Вынести блок из раздела" title="Вынести блок из вложенного раздела" className="rounded-md border px-2 py-1 text-xs"
            onMouseDown={event=>event.preventDefault()}
            onClick={()=>{if(!liftSelectedWaveBlocks(editor))toast("Выберите блоки внутри одного раздела");}}>↗</button>
          <button type="button" aria-label="Создать раздел из выбранных блоков" onMouseDown={event=>event.preventDefault()}
            className="rounded-md border px-2 py-1 text-xs" onClick={()=>{if(!wrapSelectedWaveBlocks(editor,"fold"))toast("Выберите блоки одной страницы и раздела");}}>В раздел</button>
          <button type="button" aria-label="Создать информационный блок из выбранных блоков" onMouseDown={event=>event.preventDefault()}
            className="rounded-md border px-2 py-1 text-xs" onClick={()=>{if(!wrapSelectedWaveBlocks(editor,"callout"))toast("Выберите обычные блоки одной страницы");}}>В инфоблок</button>
           <label className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs">
             <input type="checkbox" checked={prefs.spellcheck} onChange={event=>{
               try{saveEditorPreferences({spellcheck:event.target.checked});}
               catch{toast.error("Не удалось сохранить настройку правописания");}
             }}/>Правописание
           </label>
           <select aria-label="Язык правописания в редакторе" value={prefs.spellcheckLanguage}
             className="max-w-36 rounded-md border border-border bg-background px-2 py-1 text-xs"
             onChange={event=>{
               try{saveEditorPreferences({spellcheckLanguage:validSpellcheckLanguage(event.target.value)});}
               catch{toast.error("Не удалось сохранить язык правописания");}
             }}>
             {SPELLCHECK_LANGUAGES.map(lang=><option key={lang.value} value={lang.value}>{lang.label}</option>)}
           </select>
           <button type="button" aria-label="Справа налево во всей заметке"
             onMouseDown={event=>event.preventDefault()} className="rounded-md border px-2 py-1 text-xs"
             onClick={()=>{const n=setWaveTextDirection(editor,"rtl","document");if(n)toast.success("Обновлено блоков: "+n);}}>Вся RTL</button>
           <button type="button" aria-label="Слева направо во всей заметке"
             onMouseDown={event=>event.preventDefault()} className="rounded-md border px-2 py-1 text-xs"
             onClick={()=>{const n=setWaveTextDirection(editor,"ltr","document");if(n)toast.success("Обновлено блоков: "+n);}}>Вся LTR</button>
           <select aria-label="Профиль инструментов" defaultValue=""
             className="rounded-md border border-border bg-background px-2 py-1 text-xs"
             title="Выбрать кнопки для работы с текстом или медиа без изменения содержимого"
             onChange={event=>{
               const mode=event.target.value;
               if(mode==="writing"||mode==="media"||mode==="tasks"||mode==="pages"||mode==="all"){
                 try{saveEditorPreferences(toolbarPreset(mode));toast.success("Панель инструментов обновлена");}
                 catch{toast.error("Не удалось сохранить профиль инструментов");}
               }
               event.target.value="";
             }}>
             <option value="" disabled>Панель…</option>
             <option value="writing">Текст</option>
             <option value="media">Фото и звук</option>
             <option value="tasks">Для задач</option>
              <option value="pages">Для страниц</option>
             <option value="all">Все инструменты</option>
           </select>
           <select aria-label="Показать или скрыть инструмент" defaultValue=""
             className="max-w-44 rounded-md border border-border bg-background px-2 py-1 text-xs"
             onChange={event=>{
               const tool=TOOLBAR_TOOLS.find(item=>item.id===event.target.value);
               if(tool){
                 try{const latest=readEditorPreferences();saveEditorPreferences(toolbarVisibilityPatch(latest.hiddenToolbar,tool.id,latest.hiddenToolbar.includes(tool.id)));}
                 catch{toast.error("Не удалось сохранить видимость инструмента");}
               }
               event.target.value="";
             }}>
             <option value="" disabled>Видимость кнопок…</option>
             {TOOLBAR_TOOLS.filter(tool=>tool.id!=="pageActions").map(tool=><option key={tool.id} value={tool.id}>{prefs.hiddenToolbar.includes(tool.id)?"Показать: ":"Скрыть: "}{tool.label}</option>)}
           </select>
           <div className="flex flex-wrap items-center gap-1">
             <select aria-label="Инструмент для изменения порядка" value={toolbarMoveTarget}
               onChange={event=>{const tool=TOOLBAR_TOOLS.find(t=>t.id===event.target.value&&t.id!=="pageActions");if(tool)setToolbarMoveTarget(tool.id);}}
               className="max-w-40 rounded-md border border-border bg-background px-2 py-1 text-xs">
               {prefs.toolbarOrder.filter(id=>id!=="pageActions").map(id=><option key={id} value={id}>{TOOLBAR_TOOLS.find(t=>t.id===id)?.label}</option>)}
             </select>
             <select aria-label="Номер позиции инструмента" value={prefs.toolbarOrder.indexOf(toolbarMoveTarget)+1}
               className="rounded-md border border-border bg-background px-1 py-1 text-xs"
               onChange={event=>{const position=Number(event.target.value);try{const latest=readEditorPreferences();saveEditorPreferences({toolbarOrder:moveToolbarToolToPosition(latest.toolbarOrder,toolbarMoveTarget,position)});}catch{toast.error("Не удалось сохранить порядок инструментов");}}}>
               {prefs.toolbarOrder.filter(id=>id!=="pageActions").map((_,index)=><option key={index} value={index+1}>{index+1}</option>)}
             </select>
             {(["first","up","down","last"] as const).map(direction=><button type="button" key={direction}
               aria-label={direction==="first"?"Инструмент в начало":direction==="up"?"Инструмент левее":direction==="down"?"Инструмент правее":"Инструмент в конец"}
               disabled={direction==="first"||direction==="up"?prefs.toolbarOrder.indexOf(toolbarMoveTarget)===0:prefs.toolbarOrder.indexOf(toolbarMoveTarget)===prefs.toolbarOrder.length-2}
               onMouseDown={event=>event.preventDefault()}
               className="rounded-md border px-2 py-1 text-xs disabled:opacity-30"
               onClick={()=>{try{const latest=readEditorPreferences();saveEditorPreferences({toolbarOrder:moveToolbarTool(latest.toolbarOrder,toolbarMoveTarget,direction)});}catch{toast.error("Не удалось сохранить порядок инструментов");}}}>
               {direction==="first"?"⇤":direction==="up"?"←":direction==="down"?"→":"⇥"}
             </button>)}
           </div>
            </div>
          </details>
        </div>}
        {outlineOpen&&<div className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-border bg-card p-2"
          role="navigation" aria-label="Оглавление заметки">
          {editor&&countFoldSections(editor)>0&&<div className="mb-2 flex flex-wrap gap-2 px-2">
            <button type="button" onMouseDown={event=>event.preventDefault()} onClick={()=>setAllFoldSections(editor,false)}
              className="rounded-md border px-2 py-1.5 text-xs">Раскрыть все</button>
            <button type="button" onMouseDown={event=>event.preventDefault()} onClick={()=>setAllFoldSections(editor,true)}
              className="rounded-md border px-2 py-1.5 text-xs">Свернуть все</button>
            <button type="button" onMouseDown={event=>event.preventDefault()} onClick={()=>setFoldSectionsToDepth(editor,1)}
              className="rounded-md border px-2 py-1.5 text-xs">Уровень 1</button>
            <button type="button" onMouseDown={event=>event.preventDefault()} onClick={()=>setFoldSectionsToDepth(editor,2)}
              className="rounded-md border px-2 py-1.5 text-xs">Уровень 2</button>
            <button type="button" onMouseDown={event=>event.preventDefault()} onClick={()=>setFoldSectionsToDepth(editor,3)}
              className="rounded-md border px-2 py-1.5 text-xs">Уровень 3</button>
            <button type="button" onMouseDown={event=>event.preventDefault()} onClick={()=>setFoldSectionsToDepth(editor,4)}
              className="rounded-md border px-2 py-1.5 text-xs">Уровень 4</button>
            <button type="button" onMouseDown={event=>event.preventDefault()} onClick={()=>setFoldSectionsToDepth(editor,5)}
              className="rounded-md border px-2 py-1.5 text-xs">Уровень 5</button>
            <button type="button" onMouseDown={event=>event.preventDefault()}
              aria-label="Раскрыть вложенные подразделы выбранного раздела"
              onClick={()=>{if(!setSelectedFoldSubsections(editor,false))toast("Нет свёрнутых подразделов");}}
              className="rounded-md border px-2 py-1.5 text-xs">Раскрыть подразделы</button>
            <button type="button" onMouseDown={event=>event.preventDefault()}
              aria-label="Свернуть вложенные подразделы выбранного раздела"
              onClick={()=>{if(!setSelectedFoldSubsections(editor,true))toast("Нет раскрытых подразделов");}}
              className="rounded-md border px-2 py-1.5 text-xs">Свернуть подразделы</button>
            <button type="button" onMouseDown={event=>event.preventDefault()}
              aria-label="Раскрыть выбранный раздел и все подразделы"
              onClick={()=>{if(!setSelectedFoldBranch(editor,false))toast("Выберите свёрнутый раздел");}}
              className="rounded-md border px-2 py-1.5 text-xs">Раскрыть ветку</button>
            <button type="button" onMouseDown={event=>event.preventDefault()}
              aria-label="Свернуть выбранный раздел и все подразделы"
              onClick={()=>{if(!setSelectedFoldBranch(editor,true))toast("Выберите раскрытый раздел");}}
              className="rounded-md border px-2 py-1.5 text-xs">Свернуть ветку</button>
            <button type="button" onMouseDown={event=>event.preventDefault()}
              onClick={()=>setCurrentPageFoldSections(editor,false)}
              className="rounded-md border px-2 py-1.5 text-xs">Раскрыть страницу</button>
            <button type="button" onMouseDown={event=>event.preventDefault()}
              onClick={()=>setCurrentPageFoldSections(editor,true)}
              className="rounded-md border px-2 py-1.5 text-xs">Свернуть страницу</button>
          </div>}
          <div className="mb-2 flex gap-2 px-2">
            <input type="search" aria-label="Поиск по оглавлению" placeholder="Найти раздел…"
              value={outlineQuery} onChange={e=>setOutlineQuery(e.target.value)} maxLength={100}
              className="min-w-0 flex-1 rounded-md border border-border bg-background px-2 py-1.5 text-xs"/>
            <select aria-label="Тип элемента оглавления" value={outlineFilter}
              onChange={e=>setOutlineFilter(e.target.value as OutlineFilter)}
              className="max-w-28 rounded-md border border-border bg-background px-1 text-xs">
              <option value="all">Все</option><option value="heading">Заголовки</option>
              <option value="fold">Разделы</option><option value="page">Страницы</option>
            </select>
          </div>
          <div className="flex items-center justify-between gap-2 px-2 pb-1 text-xs text-muted-foreground">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={outlineCurrentPage} onChange={event=>setOutlineCurrentPage(event.target.checked)}/>
              Только текущая страница
            </label>
            <span aria-live="polite">Найдено: {outline.length}</span>
          </div>
          {outline.length===0?<p className="px-2 py-3 text-xs text-muted-foreground">{outlineQuery||outlineCurrentPage||outlineFilter!=="all"?"Нет совпадений":"Добавьте заголовок или сворачиваемый раздел."}</p>:
            outline.map(item=><button key={item.pos} type="button"
              aria-current={item.pos===activeOutlinePos?"location":undefined}
              className={"block w-full truncate rounded-lg px-3 py-2 text-left text-xs hover:bg-secondary "+(item.pos===activeOutlinePos?"bg-secondary font-semibold":"")}
              style={{paddingLeft:Math.min(item.depth,5)*8+8}}
              onClick={()=>{
                if(!editor)return;
                if(!revealOutlinePosition(editor,Math.min(editor.state.doc.content.size,item.pos+(item.type==="page"?0:1)),item.type==="fold"))return;
                const targetPos=item.type==="fold"?item.pos:Math.min(editor.state.doc.content.size,item.pos+(item.type==="page"?0:1));
                try{const dom=editor.view.domAtPos(targetPos).node;const el=dom instanceof Element?dom:dom.parentElement;el?.scrollIntoView({block:"nearest",behavior:"smooth"});}catch{/* the editor still moved the selection */}
              }}>
              {item.type==="page"?"▤ ":item.type==="fold"?"▸ ":"§ "}{item.title}
            </button>)}
        </div>}
        {findOpen && <div role="search" aria-label="Поиск внутри заметки"
          className="mt-2 flex min-w-0 items-center gap-1 rounded-xl border border-border bg-secondary/50 px-2 py-1.5">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground"/>
          <input aria-label="Искать слово" autoFocus maxLength={100} placeholder="Найти слово…"
            value={findQuery} onChange={e=>{const q=e.target.value;setFindQuery(q);setFindActive(0);setSearchDecoration(q,0);}}
            className="min-w-0 flex-1 bg-transparent text-sm outline-none"/>
          <span aria-live="polite" className="shrink-0 text-[10px] text-muted-foreground">{findQuery?(hits.length?`${findActive+1}/${hits.length}`:"0/0"):"—"}</span>
          <button type="button" disabled={!hits.length} onClick={()=>stepFind(-1)} aria-label="Предыдущее совпадение" className="grid h-8 w-8 shrink-0 place-items-center disabled:opacity-30"><ChevronUp className="h-4 w-4"/></button>
          <button type="button" disabled={!hits.length} onClick={()=>stepFind(1)} aria-label="Следующее совпадение" className="grid h-8 w-8 shrink-0 place-items-center disabled:opacity-30"><ChevronDown className="h-4 w-4"/></button>
          <input aria-label="Заменить на" placeholder="Заменить на…" value={findReplacement}
            maxLength={500} onChange={e=>setFindReplacement(e.target.value)}
            className="w-20 min-w-0 rounded-md border border-border bg-background p-1 text-xs"/>
          <button type="button" disabled={!hits.length} onClick={()=>{
            if(!editor)return;
            if(replaceOneInNote(editor,findQuery,findReplacement,findActive,prefs.caseSensitive))
              setFindActive(0);
          }} aria-label="Заменить совпадение" className="rounded-md border border-border px-2 py-1 text-xs disabled:opacity-30">Заменить</button>
          <button type="button" disabled={!hits.length} onClick={()=>{
            if(!editor)return;
            const changed=replaceAllInNote(editor,findQuery,findReplacement,prefs.caseSensitive);
            if(changed){setFindActive(0);toast.success(`Заменено: ${changed}`);}
          }} aria-label="Заменить все совпадения" className="rounded-md border border-border px-2 py-1 text-xs disabled:opacity-30">Все</button>
          <button type="button" onClick={dismissFind} aria-label="Закрыть поиск" className="grid h-8 w-8 shrink-0 place-items-center"><X className="h-4 w-4"/></button>
        </div>}
      </div>

      {/* ROW 3: Style bar — font / size / color / bg (always visible) */}
      {editor && (
        <div className="mt-2">
          <div className="mx-3">
            <div className="glass grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] items-center gap-1.5 rounded-xl p-1.5">
              <ToolbarPopover
                label={
                  currentFontFamily?(FONTS.find((f)=>f.value===currentFontFamily)?.label??fontNameFromCss(currentFontFamily)??"Шрифт"):"Шрифт"
                }
                icon={<Type className="h-4 w-4" />}
              >
                <div className="no-scrollbar flex max-h-72 flex-col overflow-y-auto p-1">
                  {FONTS.map((f) => (
                    <button
                      key={f.value}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        scoped()?.setFontFamily(f.value).run();
                      }}
                      style={{ fontFamily: f.value }}
                      className={`rounded-lg px-3 py-2 text-left text-base hover:bg-secondary ${
                        currentFontFamily === f.value ? "text-primary" : ""
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </ToolbarPopover>

              <ToolbarPopover
                label={currentFontSize===null?"Размер":`${currentFontSize}px`}
                icon={<CaseUpper className="h-4 w-4" />}
              >
                <div className="no-scrollbar flex max-h-72 flex-col overflow-y-auto p-1">
                  {SIZES.map((s) => (
                    <button
                      key={s}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyFontSize(s)}
                      className={`rounded-lg px-3 py-2 text-left text-sm hover:bg-secondary ${
                        currentFontSize === s ? "bg-secondary text-primary" : ""
                      }`}
                    >
                      {s}px
                    </button>
                  ))}
                </div>
              </ToolbarPopover>

              <button type="button" className="col-span-full rounded-lg border px-2 py-1.5 text-xs"
                onMouseDown={event=>event.preventDefault()}
                onClick={()=>{if(!editor)return;const target=captureNoteLinkSelection(editor);if(!target){toast("Выделите обычный текст или поставьте курсор внутри ссылки");return;}setLinkDraft(target.href);setLinkTarget(target);}}>Добавить / изменить ссылку</button>
              <ToolbarPopover
                label="Цвет"
                icon={
                  <Palette className="h-4 w-4" style={{ color: currentColor||"currentColor" }} />
                }
              >
                <ColorGrid
                  colors={PALETTE}
                  value={currentColor}
                  onChange={(c) => {
                    scoped()?.setColor(c).run();
                  }}
                />
              </ToolbarPopover>

              <ToolbarPopover
                label="Фон"
                icon={
                  <Highlighter className="h-4 w-4" style={{ color: canvasBg }} />
                }
              >
                <ColorGrid
                  colors={PALETTE}
                  value={canvasBg}
                  onChange={handleCanvasBg}
                />
              </ToolbarPopover>
            </div>
          </div>
        </div>
      )}
      </div>

      <Dialog open={linkTarget!==null} onOpenChange={open=>{if(!open)setLinkTarget(null);}}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader><DialogTitle>Ссылка выделенного текста</DialogTitle></DialogHeader>
          <Input aria-label="Адрес ссылки" value={linkDraft} maxLength={2048}
            onChange={event=>setLinkDraft(event.target.value)} placeholder="https://…"/>
          <p className="text-xs text-muted-foreground">Текст и оформление сохраняются. Разрешены http, https, mailto и tel.</p>
          {linkTarget?.href&&<Button variant="outline" onClick={()=>{
            const href=editor&&linkTarget?savedNoteLinkForOpen(editor,linkTarget):"";
            if(!href){toast.error("Ссылка изменилась или недоступна");return;}
            void openExternalUrl(href).catch(error=>toast.error(error instanceof Error?error.message:"Не удалось открыть ссылку"));
          }}>Открыть сохранённую ссылку</Button>}
          <DialogFooter>
            <Button variant="outline" onClick={()=>{if(editor&&linkTarget&&editSelectedNoteLink(editor,linkTarget,"")){setLinkTarget(null);}else toast.error("Не удалось убрать ссылку");}}>Убрать ссылку</Button>
            <Button disabled={!normalizedSafeNoteLink(linkDraft.trim())} onClick={()=>{if(editor&&linkTarget&&editSelectedNoteLink(editor,linkTarget,linkDraft)){setLinkTarget(null);}else toast.error("Выделение изменилось или ссылка уже задана");}}>Применить</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={pageRange!==null} onOpenChange={open=>{if(!open)setPageRange(null);}}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader><DialogTitle>Управление диапазоном страниц</DialogTitle></DialogHeader>
          {pageRange&&<>
            <label className="grid gap-1 text-xs">Действие
              <select value={pageRange.action} aria-label="Действие с диапазоном страниц"
                className="rounded-lg border border-border bg-background p-2 text-sm"
                onChange={event=>{const value=event.target.value;setPageRange(current=>current?{...current,action:value==="copy"?"copy":value==="move"?"move":value==="removeEmpty"?"removeEmpty":"merge"}:null);}}>
                <option value="merge">Объединить</option><option value="copy">Копировать после диапазона</option><option value="move">Переместить</option><option value="removeEmpty">Удалить только пустые</option>
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="grid gap-1 text-xs">С первой страницы
                <Input type="number" min={1} max={pageDisplayNames(pageRange.doc).length} step={1}
                  aria-label="Первая страница диапазона" value={pageRange.first}
                  onChange={event=>{const value=Number(event.target.value);setPageRange(current=>current?{...current,first:value}:null);}}/>
              </label>
              <label className="grid gap-1 text-xs">По последнюю
                <Input type="number" min={1} max={pageDisplayNames(pageRange.doc).length} step={1}
                  aria-label="Последняя страница диапазона" value={pageRange.last}
                  onChange={event=>{const value=Number(event.target.value);setPageRange(current=>current?{...current,last:value}:null);}}/>
              </label>
            </div>
            {pageRange.action==="move"&&<label className="grid gap-1 text-xs">Новый номер первой страницы группы
              <Input type="number" min={2} max={Math.max(2,pageDisplayNames(pageRange.doc).length-pageRange.last+pageRange.first)}
                step={1} aria-label="Новая позиция диапазона" value={pageRange.target}
                onChange={event=>{const value=Number(event.target.value);setPageRange(current=>current?{...current,target:value}:null);}}/>
              <span className="text-muted-foreground">Первая страница заметки остаётся на месте.</span>
            </label>}
            <p className="text-xs text-muted-foreground">
              {pageRange.action==="merge"?"Удаляются только границы между выбранными страницами. Название первой сохраняется.":pageRange.action==="copy"?"Копии сохраняют текст, оформление и вложения той же заметки.":pageRange.action==="removeEmpty"?"Удаляются только действительно пустые страницы внутри диапазона, первая страница и всё содержимое защищены.":"Содержимое, названия и порядок страниц внутри группы сохраняются."} Одно действие отмены.
            </p>
            {Number.isSafeInteger(pageRange.first)&&Number.isSafeInteger(pageRange.last)&&pageRange.first>=1&&pageRange.last>=pageRange.first&&pageRange.last<=pageDisplayNames(pageRange.doc).length&&
              <div className="max-h-28 overflow-y-auto rounded-lg border border-border p-2 text-xs">
                {pageDisplayNames(pageRange.doc).slice(pageRange.first-1,pageRange.last).map((name,index)=><div key={index} className="break-words">{pageRange.first+index}. {name}</div>)}
              </div>}
            <DialogFooter>
              <Button variant="outline" onClick={()=>setPageRange(null)}>Отмена</Button>
              <Button disabled={!validWavePageRange(pageDisplayNames(pageRange.doc).length,pageRange.first-1,pageRange.last-1,pageRange.action,pageRange.target-1)}
                onClick={()=>{
                  if(!editor||editor.isDestroyed||!editor.isEditable||editor.state.doc!==pageRange.doc){toast.error("Страницы изменились. Откройте диапазон заново.");setPageRange(null);return;}
                  const first=pageRange.first-1,last=pageRange.last-1;
                  const changed=pageRange.action==="merge"?mergeWavePageRange(editor,first,last):pageRange.action==="copy"?duplicateWavePageRange(editor,first,last):pageRange.action==="removeEmpty"?removeEmptyWavePageRange(editor,first,last):moveWavePageRange(editor,first,last,pageRange.target-1);
                  if(!changed){toast(pageRange.action==="removeEmpty"?"В диапазоне нет пустых страниц":"Не удалось изменить диапазон");return;}
                  if(typeof changed==="number")toast.success("Удалено пустых страниц: "+changed);
                  setPageRange(null);
                }}>Применить</Button>
            </DialogFooter>
          </>}
        </DialogContent>
      </Dialog>
      <Dialog open={pageRename!==null} onOpenChange={open=>{if(!open)setPageRename(null);}}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader><DialogTitle>Название страницы</DialogTitle></DialogHeader>
          <Input autoFocus aria-label="Название страницы" value={pageRename?.label??""} maxLength={80}
            onChange={event=>setPageRename(current=>current?{...current,label:event.target.value}:null)}
            onKeyDown={event=>{if(event.key==="Enter"&&!event.nativeEvent.isComposing&&event.keyCode!==229){event.preventDefault();document.getElementById("wave-page-rename-save")?.click();}}}/>
          <DialogFooter>
            <Button variant="outline" onClick={()=>setPageRename(null)}>Отмена</Button>
            <Button id="wave-page-rename-save" onClick={()=>{
              if(!editor||!pageRename)return;
              const node=editor.state.doc.nodeAt(pageRename.pos);
              if(editor.isDestroyed||!editor.isEditable||editor.state.doc!==pageRename.doc||node?.type.name!=="wavePageBreak"){toast.error("Страница была изменена");setPageRename(null);return;}
              const label=normalizePageLabel(pageRename.label);
              if(label!==node.attrs.label)editor.view.dispatch(editor.state.tr.setNodeMarkup(pageRename.pos,undefined,{...node.attrs,label,autoLayout:false}));
              setPageRename(null);
            }}>Сохранить</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Editor — flexes to fill remaining height, shrinks when toolbar expands */}
      <main className="mx-auto flex w-full min-h-0 max-w-xl flex-1 flex-col px-3 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-3">
        <div
          className="min-h-0 flex-1 overflow-y-auto rounded-2xl border border-border p-3 shadow-inner transition-colors [-webkit-overflow-scrolling:touch]"
          style={{ backgroundColor: canvasBg, ...paperEditorAppearance(paperMood,paperRule,canvasBg,paperBackdrop) }}
          onKeyDownCapture={event=>{
            if(slashText===null||event.nativeEvent.isComposing||event.keyCode===229||!editor||editor.isDestroyed||!editor.isEditable||editor.view.composing)return;
            if(slashAtSelection(editor.state.selection)?.query!==slashText){setSlashText(null);return;}
            if(!(event.target instanceof window.Node)||!editor.view.dom.contains(event.target))return;
            if(event.key==="Escape"){
              event.preventDefault();event.stopPropagation();setSlashText(null);return;
            }
            if(!visibleSlashChoices.length||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
            if(event.key==="Home"||event.key==="End"){
              event.preventDefault();event.stopPropagation();
              setSlashActive(event.key==="Home"?0:visibleSlashChoices.length-1);
            }else if(event.key==="ArrowDown"||event.key==="ArrowUp"){
              event.preventDefault();event.stopPropagation();
              setSlashActive(current=>nextSlashIndex(visibleSlashChoices.length,current,event.key==="ArrowDown"?1:-1));
            }else if(event.key==="PageUp"||event.key==="PageDown"){
              event.preventDefault();event.stopPropagation();
              setSlashActive(current=>jumpSlashIndex(visibleSlashChoices.length,current,event.key==="PageUp"?"previous":"next"));
            }else if(event.key==="Enter"){
              event.preventDefault();event.stopPropagation();
              chooseBlock(visibleSlashChoices[Math.min(slashActive,visibleSlashChoices.length-1)].id,true);
            }
          }}
        >
          <EditorContent editor={editor} style={{
            "--wave-note-caret": paperCaretColor(paperMood,paperRule,canvasBg,paperBackdrop),
            "--wave-find-contrast": paperCaretColor(paperMood,paperRule,canvasBg,paperBackdrop),
            "--wave-note-ink": editorInk(isNew,note?.style?.color),
          } as React.CSSProperties} />
        </div>
        <p className="mt-2 shrink-0 text-center font-mono text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
          {t("save")}
        </p>
      </main>

    </div>
  );
}

function FormatButton({
  onClick,
  label,
  active,
  children,
}: {
  onClick: () => void;
  label: string;
  active?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      aria-label={label}
      className={`grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors ${
        active
          ? "bg-primary text-primary-foreground"
          : "bg-secondary/60 hover:bg-secondary"
      }`}
    >
      {children}
    </button>
  );
}

function ToolbarPopover({
  label,
  icon,
  children,
}: {
  label: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          ref={triggerRef}
          type="button"
          aria-expanded={open}
          onMouseDown={(e) => e.preventDefault()}
          className="flex h-8 w-full min-w-0 items-center gap-1.5 overflow-hidden rounded-full bg-secondary/60 px-2.5 text-xs font-medium hover:bg-secondary"
        >
          <span className="shrink-0">{icon}</span>
          <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-left">
            {label}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="center"
        sideOffset={6}
        collisionPadding={12}
        avoidCollisions
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => {
          // A tap on the trigger itself is handled by its own toggle; ignoring
          // it here prevents the close-then-reopen flicker.
          if (triggerRef.current?.contains(e.target as Node)) e.preventDefault();
        }}
        className="max-h-[min(24rem,calc(100dvh-6rem))] w-[min(15rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl p-2"
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

// silence unused editor type import if TS strips
export type __Editor = Editor;
