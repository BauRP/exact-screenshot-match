import {strict as assert} from "node:assert";import {readFileSync} from "node:fs";
const audio=readFileSync("src/components/editor/AudioNode.tsx","utf8");
for(const key of ["audioError","setReloadToken","Аудиофайл не найден","Не удалось воспроизвести аудио","onError={event=>{"])assert.ok(audio.includes(key),key);
console.log("Audio missing-file, playback error and retry UI wired");
import {boundedAudioPosition} from "../src/lib/wave-audio-position";
assert.equal(boundedAudioPosition(-10,24.6),0);
assert.equal(boundedAudioPosition(30,24.6),24.6);
assert.equal(boundedAudioPosition(12.3,24.6),12.3);
for(const value of [0,-1,Infinity,NaN])assert.equal(boundedAudioPosition(5,value),null);
assert.equal(boundedAudioPosition(Infinity,24),null);
assert.ok(audio.includes("skipBy(-10)"));
assert.ok(audio.includes("skipBy(10)"));
assert.ok(audio.includes("if(rafRef.current!==null)cancelAnimationFrame(rafRef.current)"));

import {claimAudioPlayback,ownsAudioPlayback,releaseAudioPlayback,validAudioRate} from "../src/lib/wave-audio-position";
let pauses=0;
const first={pause(){pauses++;releaseAudioPlayback(first);}},second={pause(){pauses++;releaseAudioPlayback(second);}};
claimAudioPlayback(first);
assert.ok(ownsAudioPlayback(first));
claimAudioPlayback(first);
assert.equal(pauses,0);
claimAudioPlayback(second);
assert.equal(pauses,1);
assert.ok(!ownsAudioPlayback(first));
assert.ok(ownsAudioPlayback(second),"Late pause of first cannot release second");
releaseAudioPlayback(first);
assert.ok(ownsAudioPlayback(second));
releaseAudioPlayback(second);
assert.ok(!ownsAudioPlayback(second));
for(const rate of [.75,1,1.25,1.5,2])assert.ok(validAudioRate(rate));
for(const rate of [0,3,NaN,Infinity,"1",null])assert.ok(!validAudioRate(rate));
assert.ok(audio.includes("claimAudioPlayback(audio)"));
assert.ok(audio.includes('document.addEventListener("visibilitychange",pauseHidden)'));
assert.ok(audio.includes("if(!blob.size)"));
assert.ok(audio.includes("onDurationChange="));

import {formatAudioTime} from "../src/lib/wave-audio-position";
for(const invalid of [-1,NaN,Infinity])assert.equal(formatAudioTime(invalid),"0:00");
assert.equal(formatAudioTime(0),"0:00");
assert.equal(formatAudioTime(65.9),"1:05");
assert.equal(formatAudioTime(3661),"1:01:01");
assert.ok(audio.includes('if(!context||context.state!=="running")return;'));
assert.ok(audio.indexOf('if(!context||context.state!=="running")return;')<audio.indexOf("context.createMediaElementSource(audio)"));
assert.ok(audio.includes('editor.on("transaction",afterTransaction)'));
const visibilityHandler=audio.slice(audio.indexOf("const afterTransaction="),audio.indexOf('editor.on("transaction",afterTransaction)'));
assert.ok(visibilityHandler.includes("pauseHidden();"));
assert.ok(visibilityHandler.includes("requestAnimationFrame"));
assert.ok(visibilityHandler.includes("pendingVisibilityFrame=null;pauseHidden();"));
assert.ok(audio.includes('player.closest(\'[data-collapsed="true"]\')'));
assert.ok(audio.includes("playAttempt.current!==attempt"));
assert.ok(audio.includes("releaseAudioPlayback(event.currentTarget);event.currentTarget.pause()"));

assert.ok(audio.includes("aria-label=\"К концу аудиозаписи\""));
assert.ok(audio.includes("onClick={()=>seekTo(duration)}"));
assert.ok(audio.includes("pendingVisibilityFrame=requestAnimationFrame"));
assert.ok(audio.includes("editor.off(\"transaction\",afterTransaction)"));
assert.ok(audio.includes("setDuration(Number.isFinite(next)&&next>0?next:0)"));

import {retryAudioPosition} from "../src/lib/wave-audio-position";
assert.equal(retryAudioPosition({src:"audiodb:one",position:22},"audiodb:one",100),22);
assert.equal(retryAudioPosition({src:"audiodb:one",position:120},"audiodb:one",100),100);
assert.equal(retryAudioPosition({src:"audiodb:one",position:22},"audiodb:two",100),null);
assert.equal(retryAudioPosition({src:"audiodb:one",position:22},"audiodb:one",NaN),null);
assert.equal(retryAudioPosition({src:"audiodb:one",position:0},"audiodb:one",100),null);
assert.equal(retryAudioPosition(null,"audiodb:one",100),null);
assert.ok(audio.includes("retryPosition.current=rememberAudioRetry(retryPosition.current,src,progress)"));
assert.ok(audio.includes("retryAudioPosition(retryPosition.current,src,next)"));

import {rememberAudioRetry} from "../src/lib/wave-audio-position";
{
 const pending=rememberAudioRetry(null,"audiodb:one",22);
 assert.deepEqual(pending,{src:"audiodb:one",position:22});
 for(const invalid of [NaN,Infinity,0,-1])assert.equal(retryAudioPosition(pending,"audiodb:one",invalid),null);
 assert.deepEqual(rememberAudioRetry(pending,"audiodb:one",0),pending);
 assert.equal(retryAudioPosition(pending,"audiodb:one",100),22);
 assert.deepEqual(rememberAudioRetry(pending,"audiodb:two",0),{src:"audiodb:two",position:0});
 assert.deepEqual(rememberAudioRetry(null,"audiodb:two",Infinity),{src:"audiodb:two",position:0});
}
assert.ok(audio.includes("onDurationChange={e=>updateMetadata(e.currentTarget)}"));
assert.ok(audio.includes("updateMetadata(media);"));
assert.ok(audio.includes("loadedAudio.reload===reloadToken"));
assert.ok(audio.includes("media.currentSrc!==media.src"));
assert.ok(audio.includes("media.currentTime=resume;retryPosition.current=null;"));

import {audioEventMatchesSource} from "../src/lib/wave-audio-position";
assert.deepEqual(rememberAudioRetry({src:"audiodb:one",position:22},"audiodb:one",31),{src:"audiodb:one",position:31});
{
 const media={getAttribute:()=> "blob:new",src:"blob:new",currentSrc:"blob:old"};
 assert.equal(audioEventMatchesSource(media,"blob:new",true),false);
 assert.equal(audioEventMatchesSource({...media,currentSrc:""},"blob:new",true),true);
 assert.equal(audioEventMatchesSource({...media,currentSrc:""},"blob:new"),false);
 assert.equal(audioEventMatchesSource({...media,currentSrc:"blob:new"},"blob:new"),true);
 assert.equal(audioEventMatchesSource({...media,currentSrc:"blob:new"},""),false);
}

import {audioRestartPosition} from "../src/lib/wave-audio-position";
assert.equal(audioRestartPosition(24,24,true),0);
assert.equal(audioRestartPosition(24,24,false),0);
assert.equal(audioRestartPosition(12,24,false),null);
assert.equal(audioRestartPosition(24,Infinity,true),null);
assert.equal(audioRestartPosition(NaN,24,true),null);
assert.ok(audio.includes("audioRestartPosition(audio.currentTime,audio.duration,audio.ended)"));
assert.ok(audio.includes('aria-label="Поделиться отдельной аудиозаписью"'));
assert.ok(audio.includes("currentAudio.current!==src"));
assert.ok(audio.includes("await shareStoredWaveAudio(src,{checkpoint,onProgress:"));

import {remainingAudioSeconds,AudioSharePreparation} from "../src/lib/wave-audio-position";
assert.equal(remainingAudioSeconds(12,24),12);
assert.equal(remainingAudioSeconds(25,24),0);
assert.equal(remainingAudioSeconds(-1,24),24);
assert.equal(remainingAudioSeconds(2,Infinity),null);
assert.equal(remainingAudioSeconds(NaN,24),null);
{
 const preparation=new AudioSharePreparation();
 preparation.checkpoint();assert.equal(preparation.cancel(),true);
 assert.equal(preparation.cancel(),false);assert.throws(()=>preparation.checkpoint(),/отменена/);
 assert.throws(()=>preparation.handoff(),/отменена/);
 const handedOff=new AudioSharePreparation();handedOff.handoff();
 assert.equal(handedOff.cancel(),false);handedOff.checkpoint();
}
assert.ok(audio.includes('aria-label="Отменить подготовку аудио"'));
assert.ok(audio.includes("preparation.handoff()"));

import {remainingAudioPlaybackSeconds} from "../src/lib/wave-audio-position";
assert.equal(remainingAudioPlaybackSeconds(10,70,2),30);
assert.equal(remainingAudioPlaybackSeconds(10,70,.75),80);
assert.equal(remainingAudioPlaybackSeconds(10,70,1),60);
assert.equal(remainingAudioPlaybackSeconds(80,70,2),0);
for(const rate of [0,NaN,Infinity,3])assert.equal(remainingAudioPlaybackSeconds(10,70,rate),null);
assert.equal(remainingAudioPlaybackSeconds(10,Infinity,2),null);
assert.ok(audio.includes('aria-label="Оставшееся время воспроизведения"'));
assert.ok(audio.includes("const at=boundedAudioPosition(media.currentTime,next)"));

import {audioPositionLabel} from "../src/lib/wave-audio-position";
assert.equal(audioPositionLabel(65,120),"1:05 из 2:00");
assert.equal(audioPositionLabel(4000,3661),"1:01:01 из 1:01:01");
assert.equal(audioPositionLabel(-5,60),"0:00 из 1:00");
assert.equal(audioPositionLabel(0,Infinity),"Длительность неизвестна");
assert.ok(audio.includes("aria-valuetext={audioPositionLabel(progress,duration)}"));
assert.ok(audio.includes("onSeeked={event=>"));
assert.ok(audio.includes("!transaction.docChanged||!player||(player.paused&&!ownsAudioPlayback(player))"));

 import {remainingAudioLabel} from "../src/lib/wave-audio-position";
 assert.equal(remainingAudioLabel(9.9,10),"0:01");
 assert.equal(remainingAudioLabel(9.9,10,2),"0:01");
 assert.equal(remainingAudioLabel(10,10),"0:00");
 assert.equal(remainingAudioLabel(0,Infinity),null);
 assert.ok(audio.includes("remainingAudioLabel(progress,duration)"));
 assert.ok(audio.includes("remainingAudioLabel(progress,duration,speed)"));

 import {audioCanAnimate} from "../src/lib/wave-audio-position";
 {
  const ready={paused:false,ended:false,seeking:false,readyState:3};
  assert.equal(audioCanAnimate(ready),true);
  assert.equal(audioCanAnimate({...ready,readyState:2}),false);
  assert.equal(audioCanAnimate({...ready,seeking:true}),false);
  assert.equal(audioCanAnimate({...ready,paused:true}),false);
  assert.equal(audioCanAnimate({...ready,ended:true}),false);
  assert.equal(remainingAudioPlaybackSeconds(0,Number.MAX_VALUE,.75),null);
 }
 assert.ok(audio.includes("onWaiting={event=>"));
 assert.ok(audio.includes("onPlaying={event=>"));
 assert.ok(audio.includes("audioCanAnimate(audio)"));

 const seekedHandler=audio.slice(audio.indexOf("onSeeked={event=>"),audio.indexOf("onPlay={event =>"));
 assert.ok(seekedHandler.includes("ownsAudioPlayback(media)"));
 assert.ok(seekedHandler.includes("!document.hidden"));
 assert.ok(seekedHandler.includes("audioCanAnimate(media))startVisualizer();"));

import {audioFailurePosition} from "../src/lib/wave-audio-position";
assert.deepEqual(audioFailurePosition(null,"a",{currentTime:19.7,duration:60},18),{src:"a",position:19.7});
assert.deepEqual(audioFailurePosition({src:"a",position:19.7},"a",{currentTime:0,duration:NaN},0),{src:"a",position:19.7});
assert.deepEqual(audioFailurePosition({src:"old",position:30},"new",{currentTime:0,duration:NaN},0),{src:"new",position:0});
assert.deepEqual(audioFailurePosition(null,"a",{currentTime:75,duration:60},58),{src:"a",position:60});
assert.ok(audio.includes("audioFailurePosition(retryPosition.current,src,event.currentTarget,progress)"));
assert.ok(audio.includes("if(end!==null){retryPosition.current=null;setProgress(end);}"));

assert.ok(audio.includes("audioFailurePosition(retryPosition.current,src,audio,progress)"));

// A real seek to the beginning wins over a stale displayed position;
// an existing retry for the same attachment still survives a reload.
assert.deepEqual(audioFailurePosition(null,"a",{currentTime:0,duration:60},18),{src:"a",position:0});
assert.deepEqual(audioFailurePosition({src:"old",position:22},"a",{currentTime:0,duration:60},18),{src:"a",position:0});
assert.deepEqual(audioFailurePosition({src:"a",position:22},"a",{currentTime:0,duration:60},18),{src:"a",position:22});
assert.deepEqual(audioFailurePosition(null,"a",{currentTime:NaN,duration:60},18),{src:"a",position:18});
