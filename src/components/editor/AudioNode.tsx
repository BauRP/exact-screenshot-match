import { Node, mergeAttributes } from "@tiptap/core";
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from "@tiptap/react";
import { useEffect, useRef, useState } from "react";
import { Pause, Play, Trash2 } from "lucide-react";
import { audioEventMatchesSource,boundedAudioPosition,claimAudioPlayback,ownsAudioPlayback,releaseAudioPlayback,validAudioRate,formatAudioTime,retryAudioPosition,rememberAudioRetry,audioFailurePosition } from "@/lib/wave-audio-position";
import { loadAudioFile } from "@/lib/audio-files";
import {shareStoredWaveAudio,storedWaveAudioId} from "@/lib/note-transfer";
import {audioRestartPosition,remainingAudioSeconds,remainingAudioPlaybackSeconds,AudioSharePreparation,audioPositionLabel,remainingAudioLabel,audioCanAnimate} from "@/lib/wave-audio-position";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    audioNote: {
      insertAudioNote: (src: string) => ReturnType;
    };
  }
}

export const AudioNote = Node.create({
  name: "audioNote",
  group: "block",
  atom: true,
  draggable: false,
  selectable: true,
  isolating: true,

  addAttributes() {
    return {
      src: { default: "" as string },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-audio-note]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, { "data-audio-note": "true" }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(AudioNoteView);
  },

  addCommands() {
    return {
      insertAudioNote:
        (src: string) =>
        ({ chain }) =>
          chain()
            .insertContent([
              { type: this.name, attrs: { src } },
              { type: "paragraph" },
            ])
            .focus()
            .run(),
    };
  },
});

function AudioNoteView({ node, deleteNode, editor }: NodeViewProps) {
  const src = node.attrs.src as string;
  const [loadedAudio,setLoadedAudio]=useState<{src:string;reload:number;url:string}|null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const playAttempt=useRef(0);
  const retryPosition=useRef<{src:string;position:number}|null>(null);
  const [playing, setPlaying] = useState(false);
  const [audioError,setAudioError]=useState("");
  const [reloadToken,setReloadToken]=useState(0);
  // Never present a previously loaded attachment after the node identity
  // or retry generation changes, even before the loading effect runs.
  const playbackSrc=src.startsWith("audiodb:")
    ?loadedAudio?.src===src&&loadedAudio.reload===reloadToken?loadedAudio.url:""
    :src;
  const [duration, setDuration] = useState(0);
  const [speed,setSpeed]=useState(1);
  const [progress, setProgress] = useState(0);
  const [sharing,setSharing]=useState(false);
  const [shareError,setShareError]=useState("");
  const shareLock=useRef(false);
  const sharePreparation=useRef<AudioSharePreparation|null>(null);
  const [shareStage,setShareStage]=useState<"preparing"|"ready"|"handoff">("preparing");
  const currentAudio=useRef(src);currentAudio.current=src;
  const audioMounted=useRef(false);
  useEffect(()=>{audioMounted.current=true;return ()=>{audioMounted.current=false;};},[]);
  useEffect(()=>{setShareError("");},[src]);
  const shareRecording=async()=>{
    const player=audioRef.current;
    if(shareLock.current||!storedWaveAudioId(src)||!playbackSrc||!player||document.hidden||player.closest('[data-collapsed="true"]'))return;
    const preparation=new AudioSharePreparation();
    sharePreparation.current=preparation;
    const checkpoint=()=>{
      preparation.checkpoint();
      if(!audioMounted.current||editor.isDestroyed||currentAudio.current!==src||audioRef.current!==player||document.hidden||player.closest('[data-collapsed="true"]'))throw Error("Отправка аудио отменена");
    };
    shareLock.current=true;setSharing(true);setShareStage("preparing");setShareError("");
    try{await shareStoredWaveAudio(src,{checkpoint,onProgress:()=>{if(audioMounted.current&&currentAudio.current===src)setShareStage("ready");},onHandoff:()=>{preparation.handoff();if(audioMounted.current&&currentAudio.current===src)setShareStage("handoff");}});}
    catch(error){if(audioMounted.current&&currentAudio.current===src&&!preparation.cancelled)setShareError(error instanceof Error?error.message:"Не удалось отправить аудио");}
    finally{sharePreparation.current=null;shareLock.current=false;if(audioMounted.current)setSharing(false);}
  };

  useEffect(() => {
    const player=audioRef.current;
    playAttempt.current++;
    if(retryPosition.current?.src!==src)retryPosition.current=null;
    if(player){releaseAudioPlayback(player);player.pause();}
    setPlaying(false);setDuration(0);setProgress(0);setAudioError("");
    if (!src.startsWith("audiodb:")) {
      setLoadedAudio(null);
      if(reloadToken>0&&player)player.load();
      return;
    }
    let disposed = false;
    let objectUrl: string | null = null;
    setLoadedAudio(null);
    setAudioError("");
    void loadAudioFile(src.slice("audiodb:".length)).then((blob) => {
      if (disposed) return;
      if(!blob){setAudioError("Аудиофайл не найден");return;}
      if(!blob.size){setAudioError("Аудиофайл пуст");return;}
      objectUrl = URL.createObjectURL(blob);
      setLoadedAudio({src,reload:reloadToken,url:objectUrl});
    }).catch((error) => {console.error("Unable to load audio attachment", error);if(!disposed)setAudioError("Не удалось загрузить аудио");});
    return () => {
      disposed = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src,reloadToken]);

  useEffect(() => {
    const player=audioRef.current;
    let pendingVisibilityFrame:number|null=null;
    const pauseHidden=()=>{
      if(player&&(document.hidden||player.closest('[data-collapsed="true"]'))){
        playAttempt.current++;
        releaseAudioPlayback(player);player.pause();
      }
    };
    document.addEventListener("visibilitychange",pauseHidden);
    // Folding a section hides its content without necessarily unmounting
    // audio nodes. Stop hidden playback after the editor updates the DOM.
    const afterTransaction=({transaction}:{transaction:{docChanged:boolean}})=>{
      // Cursor moves and toolbar-only transactions cannot hide an audio
      // node. Inactive players do not need an animation-frame callback.
      if(!transaction.docChanged||!player||(player.paused&&!ownsAudioPlayback(player)))return;
      pauseHidden();
      if(pendingVisibilityFrame!==null)cancelAnimationFrame(pendingVisibilityFrame);
      pendingVisibilityFrame=requestAnimationFrame(()=>{pendingVisibilityFrame=null;pauseHidden();});
    };
    editor.on("transaction",afterTransaction);
    return () => {
      playAttempt.current++;
      editor.off("transaction",afterTransaction);
      if(pendingVisibilityFrame!==null)cancelAnimationFrame(pendingVisibilityFrame);
      document.removeEventListener("visibilitychange",pauseHidden);
      if (rafRef.current!==null) cancelAnimationFrame(rafRef.current);
      rafRef.current=null;
      if(player){releaseAudioPlayback(player);player.pause();}
      try {void ctxRef.current?.close().catch(()=>undefined);} catch {}
      ctxRef.current=null;sourceRef.current=null;analyserRef.current=null;
    };
  }, [editor]);

  const drawIdle = () => {
    const cvs = canvasRef.current;
    if (!cvs) return;
    const ctx = cvs.getContext("2d");
    if (!ctx) return;
    const { width, height } = cvs;
    ctx.clearRect(0, 0, width, height);
    const bars = 48;
    const barW = width / bars;
    ctx.fillStyle = getComputedStyle(cvs).color;
    ctx.globalAlpha=.35;
    for (let i = 0; i < bars; i++) {
      const h = 4 + Math.abs(Math.sin(i * 0.6)) * (height * 0.4);
      ctx.fillRect(i * barW + 1, (height - h) / 2, barW - 2, h);
    }
    ctx.globalAlpha=1;
  };

  useEffect(() => {
    drawIdle();
  }, []);

  const startVisualizer = () => {
    const audio = audioRef.current;
    const cvs = canvasRef.current;
    if (!audio || !cvs) return;

    const context=ctxRef.current;
    // Creating a MediaElementSource reroutes the actual sound. Do not
    // connect it to a suspended context: plain HTML playback must work
    // even when the WebView refuses Web Audio.
    if(!context||context.state!=="running")return;
    if(!sourceRef.current){
      try{
        const analyser=context.createAnalyser();
        analyser.fftSize=128;
        analyser.connect(context.destination);
        const source=context.createMediaElementSource(audio);
        source.connect(analyser);
        sourceRef.current=source;
        analyserRef.current=analyser;
      }catch(error){
        console.warn("Audio visualization is unavailable on this WebView",error);
        return;
      }
    }
    const analyser = analyserRef.current;
    if(!analyser)return;
    const data = new Uint8Array(analyser.frequencyBinCount);
    const ctx2d = cvs.getContext("2d");
    if(!ctx2d)return;
    if(rafRef.current!==null)cancelAnimationFrame(rafRef.current);
    const tick = () => {
      if(!audioCanAnimate(audio)){rafRef.current=null;return;}
      analyser.getByteFrequencyData(data);
      const { width, height } = cvs;
      ctx2d.clearRect(0, 0, width, height);
      const bars = data.length;
      const barW = width / bars;
      ctx2d.fillStyle = getComputedStyle(cvs).color;
      for (let i = 0; i < bars; i++) {
        const v = data[i] / 255;
        const h = Math.max(3, v * height);
        ctx2d.globalAlpha=.35+.6*v;
        ctx2d.fillRect(i * barW + 1, (height - h) / 2, barW - 2, h);
      }
      ctx2d.globalAlpha=1;
      rafRef.current = requestAnimationFrame(tick);
    };
    tick();
  };

  const stopVisualizer = () => {
    if (rafRef.current!==null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    drawIdle();
  };

  const toggle = async () => {
    const audio = audioRef.current;
    if (!audio||!playbackSrc||document.hidden||audio.closest('[data-collapsed="true"]')||!audioEventMatchesSource(audio,playbackSrc,true)) return;
    const attempt=++playAttempt.current;
    if (!audio.paused||ownsAudioPlayback(audio)) {
      releaseAudioPlayback(audio);audio.pause();setPlaying(false);stopVisualizer();
    } else {
      claimAudioPlayback(audio);
      // Request Web Audio unlock in the real click gesture, without
      // delaying normal media playback. Only connect after it is running.
      try{
        const AC=window.AudioContext||(window as unknown as {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
        if(!ctxRef.current&&AC)ctxRef.current=new AC();
        const context=ctxRef.current;
        if(context&&context.state!=="running")void context.resume().then(()=>{
          if(playAttempt.current===attempt&&ownsAudioPlayback(audio)&&!audio.paused&&!audio.ended)startVisualizer();
        }).catch(()=>undefined);
      }catch{}
      try{
        const restart=audioRestartPosition(audio.currentTime,audio.duration,audio.ended);
        if(restart!==null){audio.currentTime=restart;retryPosition.current=null;setProgress(restart);}
        await audio.play();
        if(playAttempt.current!==attempt)return;
        if(!ownsAudioPlayback(audio)||audioRef.current!==audio||document.hidden||audio.closest('[data-collapsed="true"]')){releaseAudioPlayback(audio);audio.pause();return;}
        setAudioError("");
        if(ctxRef.current?.state==="running")startVisualizer();
      }catch(error){
        if(playAttempt.current!==attempt||!ownsAudioPlayback(audio)||audioRef.current!==audio)return;
        // A rejected play() promise may arrive before a media error or
        // timeupdate. Keep the actual position available for Retry.
        retryPosition.current=audioFailurePosition(retryPosition.current,src,audio,progress);
        setProgress(retryPosition.current.position);
        releaseAudioPlayback(audio);setPlaying(false);stopVisualizer();
        console.error("Audio playback failed",error);setAudioError("Не удалось воспроизвести аудио");
      }
    }
  };

  const seekTo=(requested:number)=>{
    const player=audioRef.current;
    if(!player||!playbackSrc||document.hidden||player.closest('[data-collapsed="true"]')||!audioEventMatchesSource(player,playbackSrc))return;
    const at=boundedAudioPosition(requested,player.duration);
    if(at===null)return;
    try{player.currentTime=at;retryPosition.current=null;setProgress(at);setAudioError("");}catch{setAudioError("Не удалось изменить позицию записи");}
  };
  const skipBy=(seconds:number)=>{const player=audioRef.current;if(player)seekTo(player.currentTime+seconds);};
  const fmt=formatAudioTime;
  const updateMetadata=(media:HTMLAudioElement)=>{
    // Ignore events from a source that was detached or superseded.
    if(!playbackSrc||media.getAttribute("src")!==playbackSrc||media.currentSrc!==media.src||media.readyState<1)return;
    const next=media.duration;
    setDuration(Number.isFinite(next)&&next>0?next:0);
    if(!Number.isFinite(next)||next<=0)return; // Keep the pending retry for durationchange.
    const resume=retryAudioPosition(retryPosition.current,src,next);
    if(resume===null){
      retryPosition.current=null;
      // A late duration change may shorten the valid playback interval.
      // Synchronise the visible position with the actual current source.
      const at=boundedAudioPosition(media.currentTime,next);
      if(at!==null)setProgress(at);
      return;
    }
    try{media.currentTime=resume;retryPosition.current=null;setProgress(resume);setAudioError("");}
    catch{setAudioError("Не удалось восстановить позицию записи");}
  };

  return (
    <NodeViewWrapper
      className="my-3"
      style={{color:"var(--wave-note-caret,#000000)"}}
      contentEditable={false}
      data-drag-handle={false}
    >
      <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/5 p-3 backdrop-blur">
        <button
          type="button"
          onClick={toggle}
          disabled={!playbackSrc}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-black hover:opacity-90"
          aria-label={playing ? "Пауза" : "Воспроизвести"}
        >
          {playing ? (
            <Pause className="h-5 w-5" />
          ) : (
            <Play className="h-5 w-5 translate-x-0.5" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <canvas
            ref={canvasRef}
            width={320}
            height={40}
            className="h-10 w-full"
          />
          <div className="flex items-center gap-2 text-xs">
            <label className="min-w-0 flex-1">Позиция записи
              <input aria-label="Перемотка аудио" type="range" min={0} max={Number.isFinite(duration)&&duration>0?duration:0}
                step="0.1" value={boundedAudioPosition(progress,duration)??0}
                aria-valuetext={audioPositionLabel(progress,duration)}
                disabled={!playbackSrc||!Number.isFinite(duration)||duration<=0}
                onChange={event=>seekTo(Number(event.target.value))}
                className="block w-full"/>
            </label>
            <select aria-label="Скорость воспроизведения" className="rounded-md bg-secondary p-1"
              value={speed} onChange={event=>{const rate=Number(event.target.value);if(!validAudioRate(rate))return;setSpeed(rate);if(audioRef.current)audioRef.current.playbackRate=rate;}}>
              {[0.75,1,1.25,1.5,2].map(rate=><option key={rate} value={rate}>{rate}×</option>)}
            </select>
          </div>
          <div className="mt-1 flex flex-wrap gap-1 text-xs">
            <button type="button" disabled={!playbackSrc||!Number.isFinite(duration)||duration<=0} aria-label="К началу аудиозаписи"
              className="rounded-md border px-2 py-1 disabled:opacity-40" onClick={()=>seekTo(0)}>В начало</button>
            <button type="button" disabled={!playbackSrc||!Number.isFinite(duration)||duration<=0} aria-label="Назад на 10 секунд"
              className="rounded-md border px-2 py-1 disabled:opacity-40" onClick={()=>skipBy(-10)}>−10 сек.</button>
            <button type="button" disabled={!playbackSrc||!Number.isFinite(duration)||duration<=0} aria-label="Вперёд на 10 секунд"
              className="rounded-md border px-2 py-1 disabled:opacity-40" onClick={()=>skipBy(10)}>+10 сек.</button>
            <button type="button" disabled={!playbackSrc||!Number.isFinite(duration)||duration<=0} aria-label="К концу аудиозаписи"
              className="rounded-md border px-2 py-1 disabled:opacity-40" onClick={()=>seekTo(duration)}>В конец</button>
          </div>
          {storedWaveAudioId(src)&&<button type="button" disabled={sharing||!playbackSrc}
            aria-label="Поделиться отдельной аудиозаписью" className="mt-1 rounded-md border px-2 py-1 text-xs disabled:opacity-40"
            onClick={()=>void shareRecording()}>{sharing?(shareStage==="handoff"?"Открытие меню отправки…":shareStage==="ready"?"Подготовка файла…":"Подготовка аудио…"):"Поделиться аудио"}</button>}
          {sharing&&shareStage!=="handoff"&&<button type="button" className="ml-1 mt-1 rounded-md border px-2 py-1 text-xs" aria-label="Отменить подготовку аудио" onClick={()=>{if(sharePreparation.current?.cancel()){setShareError("Подготовка отменена. Запись сохранена.");}}}>Отменить</button>}
          {shareError&&<p role="alert" className="mt-1 text-xs">{shareError}</p>}
          {audioError&&<div role="alert" className="mt-1 flex items-center gap-2 text-xs text-amber-300">
            <span>{audioError}</span>
            <button type="button" onClick={()=>{
              retryPosition.current=rememberAudioRetry(retryPosition.current,src,progress);
              setReloadToken(v=>v+1);
            }} className="underline">Повторить</button>
          </div>}
          <div className="mt-1 flex items-center justify-between font-mono text-[10px] uppercase tracking-widest opacity-70">
            <span>Аудио</span>
            <span>
              {fmt(progress)} / {fmt(duration)}
            </span>
          </div>
          {remainingAudioSeconds(progress,duration)!==null&&<p className="mt-1 text-[10px] opacity-70" aria-label="Оставшееся время записи">Осталось {remainingAudioLabel(progress,duration)}</p>}
          {speed!==1&&remainingAudioPlaybackSeconds(progress,duration,speed)!==null&&<p className="mt-1 text-[10px] opacity-70" aria-label="Оставшееся время воспроизведения">При {speed}×: {remainingAudioLabel(progress,duration,speed)}</p>}
        </div>

        <button
          type="button"
          onClick={() => {
            if(!editor.isEditable||editor.isDestroyed)return;
            playAttempt.current++;
            if(audioRef.current){releaseAudioPlayback(audioRef.current);audioRef.current.pause();}
            deleteNode();
          }}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/20"
          disabled={!editor.isEditable}
          aria-label="Удалить аудио"
        >
          <Trash2 className="h-4 w-4" />
        </button>

        <audio
          ref={audioRef}
          src={playbackSrc||undefined}
          preload="metadata"
          onLoadedMetadata={e=>{
            const media=e.currentTarget;
            if(!playbackSrc||media.getAttribute("src")!==playbackSrc||media.currentSrc!==media.src)return;
            media.playbackRate=speed;setAudioError("");
            updateMetadata(media);
          }}
          onDurationChange={e=>updateMetadata(e.currentTarget)}
          onError={event=>{
            if(!audioEventMatchesSource(event.currentTarget,playbackSrc,true))return;
            retryPosition.current=audioFailurePosition(retryPosition.current,src,event.currentTarget,progress);
            setProgress(retryPosition.current.position);
            playAttempt.current++;releaseAudioPlayback(event.currentTarget);event.currentTarget.pause();
            setPlaying(false);stopVisualizer();setAudioError(playbackSrc?"Не удалось прочитать аудиофайл":"");
          }}
          onTimeUpdate={e=>{
            const media=e.currentTarget;
            if(!playbackSrc||media.getAttribute("src")!==playbackSrc||media.currentSrc!==media.src||retryPosition.current?.src===src)return;
            const time=boundedAudioPosition(media.currentTime,media.duration);
            if(time!==null)setProgress(time);
          }}
          onSeeked={event=>{
            const media=event.currentTarget;
            if(!audioEventMatchesSource(media,playbackSrc)||retryPosition.current?.src===src)return;
            const at=boundedAudioPosition(media.currentTime,media.duration);
            if(at!==null)setProgress(at);
            // Some WebViews resume immediately after seeked without a
            // separate playing event. Restore only the active visible player.
            if(ownsAudioPlayback(media)&&!document.hidden&&!media.closest('[data-collapsed="true"]')&&audioCanAnimate(media))startVisualizer();
          }}
          onPlay={event => {
            if(!audioEventMatchesSource(event.currentTarget,playbackSrc))return;
            if(!ownsAudioPlayback(event.currentTarget)||document.hidden||event.currentTarget.closest('[data-collapsed="true"]')){releaseAudioPlayback(event.currentTarget);event.currentTarget.pause();return;}
            setPlaying(true);
            startVisualizer();
          }}
          onWaiting={event=>{
            if(audioEventMatchesSource(event.currentTarget,playbackSrc)&&ownsAudioPlayback(event.currentTarget))stopVisualizer();
          }}
          onSeeking={event=>{
            if(audioEventMatchesSource(event.currentTarget,playbackSrc))stopVisualizer();
          }}
          onPlaying={event=>{
            const media=event.currentTarget;
            if(!audioEventMatchesSource(media,playbackSrc)||!ownsAudioPlayback(media)||document.hidden||media.closest('[data-collapsed="true"]'))return;
            if(audioCanAnimate(media))startVisualizer();
          }}
          onPause={event => {
            if(!event.currentTarget.paused||!audioEventMatchesSource(event.currentTarget,playbackSrc,true))return;
            releaseAudioPlayback(event.currentTarget);
            setPlaying(false);
            stopVisualizer();
          }}
          onEnded={event => {
            if(!audioEventMatchesSource(event.currentTarget,playbackSrc)||!event.currentTarget.ended)return;
            const end=boundedAudioPosition(event.currentTarget.duration,event.currentTarget.duration);
            if(end!==null){retryPosition.current=null;setProgress(end);}
            releaseAudioPlayback(event.currentTarget);
            setPlaying(false);
            stopVisualizer();
          }}
        />
      </div>
    </NodeViewWrapper>
  );
}
