import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
const native=readFileSync("android-overlay/app/src/main/java/app/lovable/supernotes/NativeAudioRecorderPlugin.java","utf8");
const bridge=readFileSync("src/lib/native-audio.ts","utf8");
const editor=readFileSync("src/routes/editor.$id.tsx","utf8");
for(const str of ["public synchronized void cancel(PluginCall call)","clean();call.resolve();"])assert.ok(native.includes(str));
assert.ok(bridge.includes("cancelNativeAudio=()=>plugin.cancel()"));
assert.ok(editor.includes("if(!imageSessionRef.current){await cancelNativeAudio();return;}"));
assert.ok(editor.includes("if(!imageSessionRef.current){stream.getTracks().forEach(track=>track.stop());return;}"));
assert.ok(editor.includes("if(nativeRecordingRef.current){"));
assert.ok(editor.includes('toast.error("Не удалось выключить микрофон")'));
assert.ok(editor.includes("if(recordingWriteRef.current)await recordingWriteRef.current;"));
console.log("Native audio discard, permission-race cleanup and save sequencing verified");

const abandon=editor.indexOf("if(nativeRecordingRef.current){");
const settle=editor.indexOf("settleRecordingRef.current?.resolve();",abandon);
const cleanup=editor.indexOf("const pending=recordingWriteRef.current;",abandon);
assert.ok(abandon>=0&&settle>abandon&&cleanup>settle,
 "Abandoned microphone promise must settle before orphan cleanup");

assert.ok(editor.includes("if(!imageSessionRef.current||!editor||editor.isDestroyed)"));
assert.ok(editor.includes("if(!imageSessionRef.current||editor.isDestroyed){"));
assert.ok(editor.includes("await deleteAudioFile(audioId);"));
assert.ok(editor.includes("createdAudioIdsRef.current.delete(audioId);"));
assert.ok(editor.includes("if(imageSessionRef.current)alert"));
const playback=readFileSync("src/components/editor/AudioNode.tsx","utf8");
const toggle=playback.slice(playback.indexOf("const toggle = async"),playback.indexOf("const seekTo="));
assert.ok(toggle.includes("if(!ctxRef.current&&AC)ctxRef.current=new AC();"),"AudioContext is optional");
assert.ok(toggle.indexOf("}catch{}")>=0&&toggle.indexOf("}catch{}")<toggle.indexOf("await audio.play();"),"HTML audio playback remains independent of optional Web Audio");
assert.ok(playback.includes('if(!context||context.state!=="running")return;'),"Do not route sound into a suspended context");
assert.ok(playback.includes("if(!analyser)return;"));
assert.ok(playback.includes("Audio visualization is unavailable on this WebView"));

assert.ok(native.includes("startRecordingWithFormat(44100,64000)"));
assert.ok(native.includes("if(pendingPermissionCall!=call)return;"),
 "Late Android permission callbacks must not restart cancelled recording");
assert.ok(native.includes("if(active||pendingPermissionCall!=null)"),
 "Only one in-flight microphone session is allowed");
assert.ok(native.includes('previous.reject("Запись отменена")'),
 "Cancel/stop must settle any pending permission request");
assert.ok(native.includes("handleOnDestroy(){"),
 "Destroy must invalidate pending microphone permission");
assert.ok(native.includes("startRecordingWithFormat(16000,32000)"));
assert.ok(native.includes("fallbackFailure.addSuppressed(standardFailure)"));
assert.ok(native.includes('file=File.createTempFile("wave-audio-"'));
assert.ok(native.includes("rec.prepare();"));
assert.ok(native.includes("rec.start();"));
assert.ok(native.includes("}catch(Exception standardFailure){\n   clean();"),
 "The failed recorder and its temporary file must be released before retry");

assert.ok(editor.includes("startingAudioRef.current=true;setStartingAudio(true);"),
 "Web microphone start must lock before asking for permission");
assert.ok(editor.includes("acquired?.getTracks().forEach(track=>track.stop())"));
assert.ok(editor.includes("}finally{startingAudioRef.current=false;setStartingAudio(false);}"));
assert.ok(editor.includes("rec.onstop=null;recorderRef.current=null"));

assert.ok(editor.includes("startingAudioRef.current&&nativeAudioAvailable()"));
assert.ok(editor.includes("imageSessionRef.current=true;discardingRef.current=false;"));
assert.equal(editor.split("else if(audioWrite)await audioWrite;").length-1,2,"Both save paths propagate synchronous recorder stop failure");
assert.ok(editor.includes("savingRef.current||discardingRef.current"));

import {elapsedRecordingSeconds} from "../src/lib/wave-audio-position";
assert.equal(elapsedRecordingSeconds(100,1099),0);
assert.equal(elapsedRecordingSeconds(100,3200),3);
assert.equal(elapsedRecordingSeconds(100,90),0);
assert.equal(elapsedRecordingSeconds(NaN,1000),0);
assert.ok(editor.includes('aria-label="Остановить аудиозапись"'));
assert.ok(editor.includes("window.clearInterval(timer)"));
assert.equal(editor.split("recordingStartedAt.current=performance.now();setRecording(true)").length-1,2);

assert.ok(native.includes("started=SystemClock.elapsedRealtime()"));
assert.ok(native.includes("SystemClock.elapsedRealtime()-started<300"));
assert.ok(native.includes("if(total>MAX_AUDIO_BYTES)"));
assert.ok(native.includes("if(total!=size)"));

{
 const webStop=editor.slice(editor.indexOf("rec.onstop=async()=>"),editor.indexOf("rec.onerror=()=>"));
 assert.ok(webStop.includes("if(imageSessionRef.current){setRecording(false);setSavingAudio(true);}"),"Unexpected recorder stop resets the visible recording state");
 assert.ok(webStop.indexOf("stream.getTracks().forEach(t=>t.stop())")<webStop.indexOf("await attachAudio(blob)"),"Release microphone before attachment storage");
 assert.ok(webStop.includes("chunks.length=0;"));
 assert.ok(webStop.includes("rec.ondataavailable=null;rec.onerror=null;rec.onstop=null"));
 assert.ok(!editor.includes("chunksRef"),"Recording buffers must not stay in the editor between recordings");
 const webError=editor.slice(editor.indexOf("rec.onerror=()=>"),editor.indexOf("rec.start();recorderRef.current=rec"));
 assert.ok(webError.includes("chunks.length=0"));
 assert.ok(webError.includes('toast.error("Запись прервана. Не удалось сохранить аудио.")'));
}

const audioStore=readFileSync("src/lib/audio-files.ts","utf8");
const newRecording=audioStore.slice(audioStore.indexOf("export async function saveAudioFile("),audioStore.indexOf("export async function saveAudioFileWithId("));
assert.ok(newRecording.includes("store.add(blob, id)"),"Recording creation cannot overwrite another audio attachment");
assert.ok(!newRecording.includes("store.put("));

assert.ok(editor.includes("disabled={startingAudio||savingAudio}"));
assert.ok(editor.includes("Сохранение аудиозаписи…"));
assert.ok(editor.includes("if(imageSessionRef.current)setSavingAudio(false)"));
