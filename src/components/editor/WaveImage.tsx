import {Node,mergeAttributes} from "@tiptap/core";
import {ReactNodeViewRenderer,NodeViewWrapper,type NodeViewProps} from "@tiptap/react";
import {useEffect,useRef,useState} from "react";
import {loadImageFile} from "@/lib/image-files";
import {WaveInkCanvas} from "@/components/editor/WaveInkCanvas";
import {moveWaveBlock} from "@/lib/wave-block-motion";
import {imageWidthForDrag,imageWidthForKey,photoWidthPreset,exactPhotoWidth,fitPhotoWidth,PHOTO_WIDTH_PRESETS} from "@/lib/wave-image-resize";
import {copyWaveInk,pasteWaveInk} from "@/lib/wave-ink-transfer";
import {storedInkEncoding} from "@/lib/wave-ink";
import {commitLiveWaveInk} from "@/lib/wave-ink-actions";
import {safeImageDescription,MAX_WAVE_IMAGE_DESCRIPTION} from "@/lib/wave-image-description";
import {commitLivePhotoAttributes,type PhotoPatch} from "@/lib/wave-photo-actions";
import type {Node as PMNode} from "@tiptap/pm/model";

declare module "@tiptap/core" {
 interface Commands<ReturnType> {
  waveImage:{insertWaveImage:(id:string)=>ReturnType};
 }
}
function ImageView({node,deleteNode,editor,getPos}:NodeViewProps){
 const [annotating,setAnnotating]=useState(false);
 const [inkMessage,setInkMessage]=useState("");
 const id=String(node.attrs.imageId||"");
 const currentDescription=safeImageDescription(node.attrs.alt)||"Фото в заметке";
 const [descriptionDraft,setDescriptionDraft]=useState(()=>currentDescription);
 const descriptionStart=useRef<PMNode|null>(null);
 const exactWidthStart=useRef<PMNode|null>(null);
 const commitPhoto=(patch:PhotoPatch,expected:PMNode=node)=>{
  const ok=commitLivePhotoAttributes(editor,getPos,expected,patch);
  if(!ok)setInkMessage("Фотография изменилась. Повторите действие.");
  return ok;
 };
 useEffect(()=>{descriptionStart.current=null;setDescriptionDraft(currentDescription);},[currentDescription,id]);
 // Historic notes can contain an out-of-range width; the preview and
 // slider must still stay inside the supported image size.
 const width=Math.max(120,Math.min(720,Number(node.attrs.width)||320));
 const align=(["left","center","right"].includes(String(node.attrs.align))?node.attrs.align:"center") as "left"|"center"|"right";
 const resizeStart=useRef<{pointerId:number;x:number;width:number;renderedWidth:number;align:typeof align;id:string;expected:PMNode}|null>(null);
 const [previewWidth,setPreviewWidth]=useState<number|null>(null);
 const [sliderPreview,setSliderPreview]=useState<number|null>(null);
 const sliderGesture=useRef<{pointerId:number;width:number;expected:PMNode}|null>(null);
 const shownWidth=sliderPreview??previewWidth??width;
 const photoBoxRef=useRef<HTMLDivElement|null>(null);
 // A saved change (Undo, another toolbar action, or a replacement photo)
 // invalidates the previous gesture instead of overwriting the new state.
 useEffect(()=>{
  resizeStart.current=null;sliderGesture.current=null;
  setPreviewWidth(null);setSliderPreview(null);
 },[id,width,align,annotating,editor.isEditable]);
 const [src,setSrc]=useState("");
 const [error,setError]=useState(false);
 const [retry,setRetry]=useState(0);
 useEffect(()=>{
  let disposed=false,url="";
  setError(false);setSrc("");setAnnotating(false);
  void loadImageFile(id).then(blob=>{
   if(disposed)return;
   if(!blob){setError(true);return;}
   url=URL.createObjectURL(blob);setSrc(url);
  }).catch(()=>{if(!disposed)setError(true);});
  return ()=>{disposed=true;if(url)URL.revokeObjectURL(url);};
 },[id,retry]);
 return <NodeViewWrapper data-image-id={id} className="wave-image-block my-3" contentEditable={false}>
   <div ref={photoBoxRef} className="w-full max-w-full" style={{width:annotating?"100%":shownWidth+"px",marginLeft:align==="right"?"auto":align==="center"?"auto":0,marginRight:align==="left"?"auto":align==="center"?"auto":0}}>
    {src?<WaveInkCanvas key={id} value={storedInkEncoding(node.attrs.ink)} editable={editor.isEditable} active={annotating}
      onChange={(ink,expected)=>commitLiveWaveInk(editor,getPos,"waveImage",expected,ink,id)}
      surfaceClassName="relative aspect-auto w-full overflow-hidden rounded-xl" surfaceStyle={{width:shownWidth+"px",maxWidth:"100%",marginLeft:align==="left"?0:"auto",marginRight:align==="right"?0:"auto"}} surface={<>
      <img src={src} alt={String(node.attrs.alt||"Фото в заметке")} draggable={false} className="block h-auto w-full"
        onError={()=>{setError(true);setSrc("");}} />
      {editor.isEditable&&!annotating&&<div role="button" tabIndex={0} aria-label="Изменить размер фото перетаскиванием" title="Стрелки: размер, Shift + стрелки: 1 пиксель, Home/End: минимум/максимум"
        className={"absolute bottom-1 z-10 h-7 w-7 touch-none rounded border-2 border-white bg-primary/80 shadow "+(align==="right"?"left-1":"right-1")}
        onPointerDown={e=>{
          if(resizeStart.current||sliderGesture.current||!editor.isEditable||editor.isDestroyed||!e.isPrimary||
             (e.pointerType==="mouse"&&e.button!==0))return;
          e.preventDefault();e.stopPropagation();
          const renderedWidth=e.currentTarget.parentElement?.getBoundingClientRect().width??width;
          try{e.currentTarget.setPointerCapture(e.pointerId);}catch{return;}
          resizeStart.current={pointerId:e.pointerId,x:e.clientX,width,renderedWidth,align,id,expected:node};
          setPreviewWidth(width);
        }}
        onPointerMove={e=>{
          const drag=resizeStart.current;
          if(!drag||drag.pointerId!==e.pointerId)return;
          e.preventDefault();
          setPreviewWidth(imageWidthForDrag(drag.width,drag.x,e.clientX,drag.align,drag.renderedWidth));
        }}
        onPointerUp={e=>{
          const drag=resizeStart.current;
          if(!drag||drag.pointerId!==e.pointerId)return;
          e.preventDefault();
          const next=imageWidthForDrag(drag.width,drag.x,e.clientX,drag.align,drag.renderedWidth);
          resizeStart.current=null;
          setPreviewWidth(null);
          if(e.currentTarget.hasPointerCapture(e.pointerId))
            e.currentTarget.releasePointerCapture(e.pointerId);
          // One document edit and one Undo entry per completed drag.
          if(editor.isEditable&&!editor.isDestroyed&&drag.id===id&&drag.width===width&&drag.align===align&&next!==width)commitPhoto({width:next},drag.expected);
        }}
        onPointerCancel={e=>{
          if(resizeStart.current?.pointerId!==e.pointerId)return;
          resizeStart.current=null;setPreviewWidth(null);
          if(e.currentTarget.hasPointerCapture(e.pointerId))
            e.currentTarget.releasePointerCapture(e.pointerId);
        }}
        onLostPointerCapture={e=>{
          if(resizeStart.current?.pointerId!==e.pointerId)return;
          // Android system gestures are not successful image resizes.
          resizeStart.current=null;setPreviewWidth(null);
        }}
        onKeyDown={e=>{
          if(!editor.isEditable||editor.isDestroyed||annotating||resizeStart.current||sliderGesture.current||e.nativeEvent.isComposing||e.keyCode===229)return;
          if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
          e.preventDefault();e.stopPropagation();
          const next=imageWidthForKey(width,e.key,align,e.currentTarget.parentElement?.getBoundingClientRect().width,e.shiftKey);
          if(next!==width)commitPhoto({width:next});
        }}/>
      }
      </>}/>:
      <div role="status" className="rounded-xl border border-border p-5 text-sm text-muted-foreground">
        {error?<div className="flex flex-col items-center gap-2"><span>Не удалось открыть фотографию из памяти телефона</span><button type="button" className="rounded-lg border border-border px-3 py-2" onClick={()=>setRetry(value=>value+1)}>Повторить загрузку</button></div>:"Загрузка фотографии…"}
      </div>}
    {editor.isEditable&&<div className="mt-2 flex flex-wrap items-center justify-between gap-2">
      <label className="flex items-center gap-2 text-xs text-muted-foreground">
        Ширина <input type="range" min={120} max={720} step={1} value={sliderPreview??width}
          aria-label="Ширина фотографии"
          disabled={annotating||previewWidth!==null}
          onPointerDown={e=>{
            if(resizeStart.current||sliderGesture.current||annotating||!editor.isEditable||editor.isDestroyed||!e.isPrimary||
               (e.pointerType==="mouse"&&e.button!==0))return;
            try{e.currentTarget.setPointerCapture(e.pointerId);}catch{return;}
            sliderGesture.current={pointerId:e.pointerId,width,expected:node};
            setSliderPreview(width);
          }}
          onChange={e=>{
            if(!editor.isEditable||editor.isDestroyed||annotating||resizeStart.current)return;
            const next=Math.max(120,Math.min(720,Number(e.target.value)||320));
            if(sliderGesture.current){
              sliderGesture.current.width=next;
              setSliderPreview(next);
            }else if(next!==width)commitPhoto({width:next});
          }}
          onPointerUp={e=>{
            const gesture=sliderGesture.current;
            if(!gesture||gesture.pointerId!==e.pointerId)return;
            sliderGesture.current=null;
            setSliderPreview(null);
            if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
            // One saved change (and one Undo entry) per completed drag.
            if(editor.isEditable&&!editor.isDestroyed&&gesture.width!==width)
              commitPhoto({width:gesture.width},gesture.expected);
          }}
          onPointerCancel={e=>{
            if(sliderGesture.current?.pointerId!==e.pointerId)return;
            sliderGesture.current=null;setSliderPreview(null);
            if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
          }}
          onLostPointerCapture={e=>{
            if(sliderGesture.current?.pointerId!==e.pointerId)return;
            sliderGesture.current=null;setSliderPreview(null);
          }}/>
        <span>{shownWidth}px</span>
      </label>
      <label className="flex items-center gap-1 text-xs text-muted-foreground">
        Точная ширина
        <input key={id+":"+width} defaultValue={String(width)} inputMode="numeric" maxLength={3}
          aria-label="Точная ширина фотографии в пикселях" title="120–720 пикселей"
          disabled={annotating||previewWidth!==null||sliderPreview!==null}
          onFocus={()=>{exactWidthStart.current=node;}}
          className="w-16 rounded-md border border-border bg-background px-1 py-1 text-center text-xs"
          onKeyDown={event=>{
            event.stopPropagation();
            if(event.nativeEvent.isComposing||event.keyCode===229)return;
            if(event.key==="Enter"){event.preventDefault();event.currentTarget.blur();}
            if(event.key==="Escape"){event.preventDefault();exactWidthStart.current=null;event.currentTarget.value=String(width);event.currentTarget.blur();}
          }}
          onBlur={event=>{
            const next=exactPhotoWidth(event.currentTarget.value),expected=exactWidthStart.current;
            exactWidthStart.current=null;
            if(!expected||next===null||!editor.isEditable||editor.isDestroyed||annotating||resizeStart.current||sliderGesture.current){
              event.currentTarget.value=String(width);return;
            }
            if(next!==width&&!commitPhoto({width:next},expected)){
              event.currentTarget.value=String(width);return;
            }
            event.currentTarget.value=String(next);
          }}/> px
      </label>
      <div className="flex flex-wrap gap-1" aria-label="Готовые размеры фотографии">
        {PHOTO_WIDTH_PRESETS.map(preset=><button key={preset.id} type="button"
          aria-pressed={width===preset.width} disabled={annotating||previewWidth!==null||sliderPreview!==null}
          className="rounded-md border border-border px-2 py-1.5 text-xs disabled:opacity-40"
          onClick={()=>{if(!editor.isEditable||editor.isDestroyed||resizeStart.current||sliderGesture.current)return;
            const next=photoWidthPreset(preset.id);
            if(next!==null&&next!==width)commitPhoto({width:next});}}>{preset.label}</button>)}
        <button type="button" aria-label="Подогнать фотографию по ширине листа" disabled={annotating||previewWidth!==null||sliderPreview!==null}
          className="rounded-md border border-border px-2 py-1.5 text-xs disabled:opacity-40"
          onClick={()=>{
            if(!editor.isEditable||editor.isDestroyed||annotating||resizeStart.current||sliderGesture.current)return;
            const next=fitPhotoWidth(photoBoxRef.current?.parentElement?.clientWidth??0);
            if(next===null){setInkMessage("Недостаточно места для изменения ширины");return;}
            if(next!==width)commitPhoto({width:next});
          }}>По ширине листа</button>
      </div>
      <label className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
        <span className="shrink-0">Описание фото</span>
        <input type="text" aria-label="Описание фотографии"
          maxLength={MAX_WAVE_IMAGE_DESCRIPTION}
          value={descriptionDraft}
          onFocus={()=>{descriptionStart.current=node;}}
          onChange={event=>setDescriptionDraft(event.target.value)}
          onKeyDown={event=>{
            event.stopPropagation();
            if(event.nativeEvent.isComposing||event.keyCode===229)return;
            if(event.key==="Enter"){event.preventDefault();event.currentTarget.blur();}
            if(event.key==="Escape"){
              event.preventDefault();
              descriptionStart.current=null;
              event.currentTarget.value=currentDescription;
              setDescriptionDraft(currentDescription);
              event.currentTarget.blur();
            }
          }}
          onBlur={event=>{
            const next=safeImageDescription(event.currentTarget.value)||"Фото в заметке";
            const expected=descriptionStart.current;
            descriptionStart.current=null;
            if(next===currentDescription){setDescriptionDraft(currentDescription);return;}
            if(expected&&commitPhoto({alt:next},expected))setDescriptionDraft(next);
            else setDescriptionDraft(currentDescription);
          }}
          className="min-w-0 w-40 max-w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs"/>
      </label>
      <select aria-label="Расположение фотографии" value={align}
        disabled={annotating||previewWidth!==null||sliderPreview!==null}
        onChange={e=>{if(editor.isEditable&&!editor.isDestroyed&&!annotating&&!resizeStart.current&&!sliderGesture.current){
          const next=e.target.value;
          if(next==="left"||next==="center"||next==="right")commitPhoto({align:next});
        }}}
        className="rounded-lg border border-border bg-background px-2 py-2 text-xs">
        <option value="left">Слева</option><option value="center">По центру</option><option value="right">Справа</option>
      </select>
      <button type="button" disabled={!annotating&&(!src||previewWidth!==null||sliderPreview!==null)} onClick={()=>{
        if(!editor.isEditable||editor.isDestroyed||resizeStart.current||sliderGesture.current)return;
        if(annotating||src)setAnnotating(v=>!v);
      }} className="rounded-lg border border-border px-3 py-2 text-xs disabled:opacity-40">
        {annotating?"Готово":"Рисовать поверх"}
      </button>
      <button type="button" aria-label="Скопировать линии с фото"
        className="rounded-lg border border-border px-3 py-2 text-xs"
        onClick={()=>{const n=copyWaveInk(node.attrs.ink);setInkMessage(n?"Линий скопировано: "+n:"Нет линий для копирования");}}>Копировать линии</button>
      <button type="button" aria-label="Добавить скопированные линии на фото"
        className="rounded-lg border border-border px-3 py-2 text-xs"
        onClick={()=>{const result=pasteWaveInk(node.attrs.ink);
          if(result&&commitLiveWaveInk(editor,getPos,"waveImage",storedInkEncoding(node.attrs.ink),result,id)){setInkMessage("Линии добавлены");}
          else setInkMessage("Нет скопированных линий или превышен предел рисунка");}}>Вставить линии</button>
      {inkMessage&&<span role="status" className="text-xs text-muted-foreground">{inkMessage}</span>}
      <button type="button" onClick={()=>moveWaveBlock(editor,getPos,"up")} aria-label="Поднять фото" className="rounded-lg border px-2 py-2 text-xs">↑</button>
      <button type="button" onClick={()=>moveWaveBlock(editor,getPos,"down")} aria-label="Опустить фото" className="rounded-lg border px-2 py-2 text-xs">↓</button>
      <button type="button" className="rounded-lg border border-border px-3 py-2 text-xs" onClick={deleteNode}>Удалить фото</button>
    </div>}
   </div>
  </NodeViewWrapper>;
}
export const WaveImage=Node.create({
 name:"waveImage",group:"block",atom:true,selectable:true,draggable:true,
 addAttributes(){return {
  imageId:{default:"",parseHTML:el=>el.getAttribute("data-image-id")||"",renderHTML:a=>({"data-image-id":a.imageId})},
  align:{default:"center",parseHTML:el=>["left","center","right"].includes(el.getAttribute("data-align")||"")?el.getAttribute("data-align"):"center",renderHTML:a=>({"data-align":a.align})},
  width:{default:320,parseHTML:el=>Math.min(720,Math.max(120,Number(el.getAttribute("data-width"))||320)),renderHTML:a=>({"data-width":a.width})},
  ink:{default:"[]",parseHTML:el=>storedInkEncoding(el.getAttribute("data-ink")),renderHTML:a=>({"data-ink":storedInkEncoding(a.ink)})},
  alt:{default:"Фото в заметке",parseHTML:el=>safeImageDescription(el.getAttribute("data-alt"))||"Фото в заметке",renderHTML:a=>({"data-alt":safeImageDescription(a.alt)||"Фото в заметке"})},
 };},
 parseHTML(){return [{tag:"div[data-wave-image]"}];},
 renderHTML({HTMLAttributes}){return ["div",mergeAttributes(HTMLAttributes,{"data-wave-image":"true"})];},
 addNodeView(){return ReactNodeViewRenderer(ImageView);},
 addCommands(){return {insertWaveImage:(id:string)=>({chain})=>chain().insertContent([{type:this.name,attrs:{imageId:id,width:320}},{type:"paragraph"}]).run()};},
});
