/** Clamp playback controls to known, finite media duration. Never seek an
 * unloaded recording or turn malformed metadata into a media exception. */
export function boundedAudioPosition(requested:number,duration:number):number|null{
 if(!Number.isFinite(requested)||!Number.isFinite(duration)||duration<=0)return null;
 return Math.max(0,Math.min(duration,requested));
}
