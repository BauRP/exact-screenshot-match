package app.lovable.supernotes;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.util.Calendar;
import java.util.HashSet;
import java.util.List;
import java.util.HashMap;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONArray;
import org.json.JSONObject;

/** All notifications are generic; private note contents never leave the app. */
@CapacitorPlugin(name="NativeReminders",permissions={
 @Permission(alias="notifications",strings={Manifest.permission.POST_NOTIFICATIONS})
})
public class NativeReminderPlugin extends Plugin {
 static final String PREF="wave.reminders.v1",KEY="entries";
 static final int BASE=47000,MAX=64;
 static boolean allowed(Context c){
  return Build.VERSION.SDK_INT<33 ||
   ContextCompat.checkSelfPermission(c,Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED;
 }
 @PluginMethod public void requestNotifications(PluginCall call){
  if(Build.VERSION.SDK_INT<33||allowed(getContext())){JSObject r=new JSObject();r.put("granted",true);call.resolve(r);return;}
  requestPermissionForAlias("notifications",call,"permissionDone");
 }
 @PermissionCallback private void permissionDone(PluginCall call){
  boolean granted=allowed(getContext());
  if(granted)restore(getContext());
  JSObject r=new JSObject();r.put("granted",granted);call.resolve(r);
 }
 @PluginMethod public void sync(PluginCall call){
  JSArray incoming=call.getArray("entries");
  if(incoming==null){call.reject("Нет расписания напоминаний");return;}
  synchronized(NativeReminderPlugin.class){
  try{
   JSONArray next=new JSONArray();
   HashSet<String> seenIds=new HashSet<>();
   for(int i=0;i<incoming.length();i++){
    JSONObject e=incoming.optJSONObject(i);
    if(e==null)continue;
    String id=e.optString("id","");
    long at=e.optLong("at",0);
    if(!id.matches("[a-zA-Z0-9_-]{1,128}")||seenIds.contains(id)||at<946684800000L||at>=4102444800000L)continue;
    seenIds.add(id);
    JSONObject item=new JSONObject();item.put("id",id);item.put("at",at);
    String repeat=e.optString("repeat","");
    if("daily".equals(repeat)||"weekly".equals(repeat))item.put("repeat",repeat);
    next.put(item);
   }
   SharedPreferences prefs=getContext().getSharedPreferences(PREF,Context.MODE_PRIVATE);
   JSONArray old=new JSONArray(prefs.getString(KEY,"[]"));
   // Retain only pending one-shots whose exact saved date still matches.
   // Consumed entries have at=0 and cannot be reactivated by this path.
   JSArray overdue=call.getArray("overdueOneShots");
   HashMap<String,Long> overdueDates=new HashMap<>();
   if(overdue!=null)for(int i=0;i<overdue.length();i++){
    JSONObject item=overdue.optJSONObject(i);if(item==null)continue;
    String id=item.optString("id","");long at=item.optLong("at",0);
    if(id.matches("[a-zA-Z0-9_-]{1,128}")&&at>=946684800000L&&at<4102444800000L)
     overdueDates.put(id,at);
   }
   for(int i=0;i<old.length();i++){
    JSONObject item=old.optJSONObject(i);if(item==null)continue;
    String id=item.optString("id","");long at=item.optLong("at",0);
    Long expected=overdueDates.get(id);
    if(at>0&&expected!=null&&at==expected.longValue()&&item.optString("repeat","").isEmpty()&&!seenIds.contains(id)){
     next.put(item);seenIds.add(id);
    }
   }
   if(!prefs.edit().putString(KEY,next.toString()).commit()){call.reject("Расписание не сохранилось");return;}
   for(int i:activeSlots(old))cancel(getContext(),BASE+i);
   schedule(getContext(),next);
   JSObject result=new JSObject();result.put("count",next.length());
   result.put("granted",allowed(getContext()));call.resolve(result);
  }catch(Exception e){call.reject("Ошибка расписания",e);}
  }
 }
 /** Advance by CALENDAR days in local time so a 9:00 reminder stays at
  * 9:00 across daylight-saving changes, including when the phone was off. */
 static long futureOccurrence(long previous,String repeat,long now){
  int step="daily".equals(repeat)?1:"weekly".equals(repeat)?7:0;
  if(step==0||previous<=0||previous>=4102444800000L)return -1L;
  if(previous>now)return previous;
  long passed=Math.max(0,(now-previous)/(86400000L*step)-2L);
  int advance=(int)Math.min(passed,40000L);
  for(int i=0;i<9;i++){
   Calendar cal=Calendar.getInstance();
   cal.setTimeInMillis(previous);
   cal.add(Calendar.DAY_OF_YEAR,(advance+i)*step);
   long result=cal.getTimeInMillis();
   if(result>now&&result<4102444800000L)return result;
  }
  return -1L;
 }
 static synchronized void restore(Context c){
  try{
   SharedPreferences prefs=c.getSharedPreferences(PREF,Context.MODE_PRIVATE);
   JSONArray items=new JSONArray(prefs.getString(KEY,"[]"));
   List<Integer> before=activeSlots(items);
   long now=System.currentTimeMillis();
   boolean changed=false;
   for(int i=0;i<items.length();i++){
    JSONObject item=items.optJSONObject(i);
    if(item==null)continue;
    long at=item.optLong("at",0);
    if(at>now)continue;
    long next=futureOccurrence(at,item.optString("repeat",""),now);
    if(next>now){item.put("at",next);changed=true;}
   }
   if(changed&&!prefs.edit().putString(KEY,items.toString()).commit())return;
   for(int i:before)cancel(c,BASE+i);
   schedule(c,items);
  }catch(Exception ignored){}
 }
 static PendingIntent alarm(Context c,int id){
  Intent intent=new Intent(c,AlarmReceiver.class);intent.putExtra("id",id);
  return PendingIntent.getBroadcast(c,id,intent,PendingIntent.FLAG_NO_CREATE|PendingIntent.FLAG_IMMUTABLE);
 }
 static void cancel(Context c,int id){
  AlarmManager manager=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE);
  PendingIntent pending=alarm(c,id);
  if(pending!=null){if(manager!=null)manager.cancel(pending);pending.cancel();}
 }
 /** Keep stable persisted slot indices while only the earliest MAX
  * entries have live AlarmManager requests. Consumed entries have at=0. */
 static List<Integer> activeSlots(JSONArray entries){
  long[] times=new long[entries.length()];
  for(int i=0;i<times.length;i++){
   JSONObject item=entries.optJSONObject(i);times[i]=item==null?0:item.optLong("at",0);
  }
  return ReminderQueue.earliestSlots(times,MAX);
 }
 static void scheduleSlot(Context c,JSONArray entries,int i){
  if(!allowed(c))return;
  AlarmManager manager=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE);
  if(manager==null)return;
  JSONObject e=entries.optJSONObject(i);if(e==null)return;
  long at=e.optLong("at",0);if(at<=0)return;
  Intent intent=new Intent(c,AlarmReceiver.class);
  intent.putExtra("id",BASE+i);
  intent.putExtra("noteId",e.optString("id",""));
  intent.putExtra("at",at);
  PendingIntent p=PendingIntent.getBroadcast(c,BASE+i,intent,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  long trigger=Math.max(at,System.currentTimeMillis());
  if(Build.VERSION.SDK_INT>=23)manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,trigger,p);
  else manager.set(AlarmManager.RTC_WAKEUP,trigger,p);
 }
 static void schedule(Context c,JSONArray entries){
  for(int i:activeSlots(entries))scheduleSlot(c,entries,i);
 }
 /** Refill the window after a one-shot or recurrence without resetting
  * unrelated existing alarms (which may already be waiting for delivery). */
 static void refill(Context c,JSONArray entries,List<Integer> before,int fired){
  List<Integer> after=activeSlots(entries);
  HashSet<Integer> oldSlots=new HashSet<>(before),nextSlots=new HashSet<>(after);
  for(int i:before)if(!nextSlots.contains(i))cancel(c,BASE+i);
  for(int i:after)if(i==fired||!oldSlots.contains(i))scheduleSlot(c,entries,i);
 }
 public static class BootReceiver extends BroadcastReceiver{
  @Override public void onReceive(Context c,Intent intent){
   String action=intent==null?null:intent.getAction();
   if(!Intent.ACTION_BOOT_COMPLETED.equals(action)&&!Intent.ACTION_TIME_CHANGED.equals(action)&&
      !Intent.ACTION_TIMEZONE_CHANGED.equals(action))return;
   try{
    restore(c);
   }catch(Exception ignored){}
  }
 }
 public static class AlarmReceiver extends BroadcastReceiver{
  @Override public void onReceive(Context c,Intent intent){
   if(!allowed(c))return;
   NotificationManager manager=(NotificationManager)c.getSystemService(Context.NOTIFICATION_SERVICE);
   if(manager==null)return;
   String channel="wave_notes_reminders";
   if(Build.VERSION.SDK_INT>=26)manager.createNotificationChannel(
    new NotificationChannel(channel,"Напоминания Wave Notes",NotificationManager.IMPORTANCE_DEFAULT));
   Intent open=c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
   if(open==null)return;
   PendingIntent click=PendingIntent.getActivity(c,0,open,
    PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
   Notification.Builder builder=Build.VERSION.SDK_INT>=26?new Notification.Builder(c,channel):new Notification.Builder(c);
   builder.setSmallIcon(R.drawable.ic_notification).setContentTitle("Напоминание Wave Notes")
    .setContentText("Откройте приложение, чтобы посмотреть напоминания")
    .setContentIntent(click).setAutoCancel(true);
   int slot=intent==null?-1:intent.getIntExtra("id",-1)-BASE;
   if(slot<0)return;
   // An already queued broadcast may outlive a schedule change. Validate
   // its exact identity and time against the persisted schedule, then consume
   // it once before notifying. The same lock serializes sync and restore.
   synchronized(NativeReminderPlugin.class){
    try{
     SharedPreferences prefs=c.getSharedPreferences(PREF,Context.MODE_PRIVATE);
     JSONArray list=new JSONArray(prefs.getString(KEY,"[]"));
     if(slot>=list.length())return;
     JSONObject item=list.optJSONObject(slot);
     long now=System.currentTimeMillis();
     if(item==null)return;
     long at=item.optLong("at",0);
     if(at<=0||at>now||at!=intent.getLongExtra("at",-1L)||
        !item.optString("id","").equals(intent.getStringExtra("noteId")))return;
     List<Integer> before=activeSlots(list);
     long next=futureOccurrence(at,item.optString("repeat",""),now);
     item.put("at",next>now?next:0L);
     if(!prefs.edit().putString(KEY,list.toString()).commit())return;
     try{manager.notify(BASE+slot,builder.build());}
     finally{refill(c,list,before,slot);}
    }catch(Exception e){android.util.Log.w("WaveNotes","Unable to advance reminder",e);}
   }
  }
 }
}
