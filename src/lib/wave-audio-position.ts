/** Clamp playback controls to known, finite media duration. Never seek an
 * unloaded recording or turn malformed metadata into a media exception. */
export function boundedAudioPosition(requested:number,duration:number):number|null{
 if(!Number.isFinite(requested)||!Number.isFinite(duration)||duration<=0)return null;
 return Math.max(0,Math.min(duration,requested));
}

/** One active player per app. Set the owner before pausing the previous
 * player: its asynchronous pause event must not release the new owner. */
type AudioPlayer={pause():void};
let activePlayer:AudioPlayer|null=null;
export function claimAudioPlayback(player:AudioPlayer):void{
 if(activePlayer===player)return;
 const previous=activePlayer;activePlayer=player;
 previous?.pause();
}
export function ownsAudioPlayback(player:AudioPlayer):boolean{return activePlayer===player;}
export function releaseAudioPlayback(player:AudioPlayer):void{
 if(activePlayer===player)activePlayer=null;
}
export function validAudioRate(rate:unknown):rate is number{
 return typeof rate==="number"&&[0.75,1,1.25,1.5,2].includes(rate);
}

/** Media can report Infinity or NaN until metadata is available. Show an
 * unambiguous time for long recordings and never render negative time. */
export function formatAudioTime(seconds:number):string{
 if(!Number.isFinite(seconds)||seconds<0)return "0:00";
 const whole=Math.floor(seconds),hours=Math.floor(whole/3600),minutes=Math.floor(whole/60)%60,remainder=whole%60;
 const two=(n:number)=>String(n).padStart(2,"0");
 return hours?hours+":"+two(minutes)+":"+two(remainder):minutes+":"+two(remainder);
}

/** Monotonic clock for the live recording indicator; not file metadata. */
export function elapsedRecordingSeconds(start:number,now:number):number{
 if(!Number.isFinite(start)||!Number.isFinite(now)||now<start)return 0;
 const elapsed=now-start;
 return Number.isFinite(elapsed)&&elapsed>=0?Math.floor(elapsed/1000):0;
}

/** Resume a retried attachment only when its identity still matches.
 * A retry must never seek into a newly selected or replaced recording. */
export function retryAudioPosition(retry:{src:string;position:number}|null,src:string,duration:number):number|null{
 if(!retry||retry.src!==src||retry.position<=0)return null;
 return boundedAudioPosition(retry.position,duration);
}

/** A failed reload resets the visible progress to zero. Preserve the pending
 * position for the same attachment, not a newly opened recording. */
export function rememberAudioRetry(previous:{src:string;position:number}|null,src:string,position:number):{src:string;position:number}{
 if(Number.isFinite(position)&&position>0)return {src,position};
 if(previous?.src===src&&Number.isFinite(previous.position)&&previous.position>0)return previous;
 return {src,position:0};
}

/** Snapshot the real media position when a failure arrives before timeupdate.
 * Preserve an already pending retry if the replacement media has reset to 0. */
export function audioFailurePosition(previous:{src:string;position:number}|null,src:string,media:Pick<HTMLMediaElement,"currentTime"|"duration">,displayed:number):{src:string;position:number}{
 const actual=boundedAudioPosition(media.currentTime,media.duration);
 if(actual!==null){
  if(actual>0)return {src,position:actual};
  // An explicit seek to zero is authoritative, even if the React label
  // still contains the previous position. Preserve only a real pending
  // retry for this same attachment while replacement media initializes.
  return rememberAudioRetry(previous,src,0);
 }
 return rememberAudioRetry(previous,src,displayed);
}

/** Media elements may retain the previous currentSrc during a replacement.
 * A late event from that old source must not reset the new recording. */
export function audioEventMatchesSource(media:Pick<HTMLMediaElement,"getAttribute"|"currentSrc"|"src">,expected:string,allowUnresolved=false):boolean{
 return Boolean(expected)&&media.getAttribute("src")===expected&&
  (media.currentSrc===media.src||(allowUnresolved&&!media.currentSrc));
}

/** Explicit replay from the end; ordinary pause/resume preserves position. */
export function audioRestartPosition(position:number,duration:number,ended:boolean):number|null{
 if(!Number.isFinite(position)||!Number.isFinite(duration)||duration<=0||position<0)return null;
 return ended||position>=duration?0:null;
}

/** Remaining media time is independent of playback speed and never negative. */
export function remainingAudioSeconds(position:number,duration:number):number|null{
 const at=boundedAudioPosition(position,duration);
 return at===null?null:duration-at;
}
/** Only preparation is cancellable. After handoff the receiver owns the file. */
export class AudioSharePreparation{
 private stopped=false;
 private handedOff=false;
 get cancelled(){return this.stopped;}
 cancel():boolean{
  if(this.handedOff||this.stopped)return false;
  this.stopped=true;return true;
 }
 checkpoint():void{if(this.stopped)throw Error("Отправка аудио отменена");}
 handoff():void{this.checkpoint();this.handedOff=true;}
}

/** Estimated wall-clock time at the selected playback speed. Keep the
 * original media duration independent of the speed setting. */
export function remainingAudioPlaybackSeconds(position:number,duration:number,rate:number):number|null{
 if(!validAudioRate(rate))return null;
 const remaining=remainingAudioSeconds(position,duration);
 if(remaining===null)return null;
 const estimate=remaining/rate;
 return Number.isFinite(estimate)?estimate:null;
}

/** Screen readers announce elapsed and total time, not a decimal number. */
export function audioPositionLabel(position:number,duration:number):string{
 const at=boundedAudioPosition(position,duration);
 return at===null?"Длительность неизвестна":formatAudioTime(at)+" из "+formatAudioTime(duration);
}

 /** Positive fractional remaining time must not look like playback ended. */
 export function remainingAudioLabel(position:number,duration:number,rate=1):string|null{
  const remaining=remainingAudioPlaybackSeconds(position,duration,rate);
  return remaining===null?null:formatAudioTime(Math.ceil(remaining));
 }

 /** A buffering player still owns the playback slot, but should not run
  * the visualizer until sound can actually advance. */
 export function audioCanAnimate(media:Pick<HTMLMediaElement,"paused"|"ended"|"readyState"|"seeking">):boolean{
  return !media.paused&&!media.ended&&!media.seeking&&media.readyState>=3;
 }
