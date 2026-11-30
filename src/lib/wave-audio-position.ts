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
