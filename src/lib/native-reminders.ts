import {Capacitor,registerPlugin} from "@capacitor/core";
import type {Note} from "./notes-store";
import {nextRecurringReminder} from "./note-reminders";

type Entry={id:string;at:number;repeat?:"daily"|"weekly"};
const plugin=registerPlugin<{
 sync(args:{entries:Entry[];overdueOneShots:Entry[]}):Promise<{count:number;granted:boolean}>;
 requestNotifications():Promise<{granted:boolean}>;
}>("NativeReminders");
const android=()=>Capacitor.isNativePlatform()&&Capacitor.getPlatform()==="android";
let pending:Promise<void>=Promise.resolve();

export const ACTIVE_REMINDER_ALARM_LIMIT=64;
export function reminderScheduleSummary(notes:readonly Note[],now=Date.now()):{entries:Entry[];total:number;activeCount:number}{
 if(!Number.isFinite(now)||!Number.isSafeInteger(now))return {entries:[],total:0,activeCount:0};
 // One alarm per note. Imported or corrupt duplicate IDs must not create
 // two notifications for the same item, and native code requires safe IDs.
 const unique=new Map<string,Entry>();
 for(const n of notes){
  if(typeof n.id!=="string"||!/^[A-Za-z0-9_-]{1,128}$/.test(n.id))continue;
  const at=n.reminderAt;
  if(typeof at!=="number"||!Number.isSafeInteger(at)||at<946684800000||at>=4102444800000)continue;
  const repeat=n.reminderRepeat==="daily"||n.reminderRepeat==="weekly"?n.reminderRepeat:undefined;
  const next=at>now?at:repeat?nextRecurringReminder(at,repeat,now):undefined;
  if(next===undefined||next<=now)continue;
  const old=unique.get(n.id);
  if(!old||next<old.at)unique.set(n.id,{id:n.id,at:next,repeat});
 }
 const entries=[...unique.values()].sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id));
 return {entries,total:unique.size,activeCount:Math.min(ACTIVE_REMINDER_ALARM_LIMIT,entries.length)};
}
export function reminderSchedule(notes:readonly Note[],now=Date.now()):Entry[]{
 return reminderScheduleSummary(notes,now).entries;
}
/** An already scheduled one-shot may become due while Android is delaying
 * its broadcast. Preserve that exact pending identity across a sync, but
 * never turn an old imported or already delivered reminder into a new alarm. */
export function pendingOverdueOneShots(notes:readonly Note[],now=Date.now()):Entry[]{
 if(!Number.isSafeInteger(now))return [];
 const result=new Map<string,Entry>();
 for(const n of notes){
  const at=n.reminderAt;
  if(typeof n.id!=="string"||!/^[A-Za-z0-9_-]{1,128}$/.test(n.id)||
    n.reminderRepeat==="daily"||n.reminderRepeat==="weekly"||
    typeof at!=="number"||!Number.isSafeInteger(at)||at<946684800000||at>=4102444800000||at>now)continue;
  if(!result.has(n.id))result.set(n.id,{id:n.id,at});
 }
 return [...result.values()];
}
/** Serialize bridge calls to avoid older schedules racing with newer saves. */
export function queueNativeReminderSync(notes:readonly Note[]):void{
 if(!android())return;
 const now=Date.now(),entries=reminderSchedule(notes,now),overdueOneShots=pendingOverdueOneShots(notes,now);
 pending=pending.catch(()=>undefined).then(async()=>{
  try{await plugin.sync({entries,overdueOneShots});}
  catch(error){console.warn("[Wave Notes] Android reminder sync failed",error);}
 });
}
export async function requestNativeReminderPermission():Promise<boolean>{
 if(!android())return true;
 try{return (await plugin.requestNotifications()).granted;}
 catch(error){console.warn("[Wave Notes] Notification permission unavailable",error);return false;}
}
