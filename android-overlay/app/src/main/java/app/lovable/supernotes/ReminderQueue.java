package app.lovable.supernotes;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/** Pure selection of alarm slots. Persisted indices are never renumbered
 * during delivery, so queued broadcasts cannot point to a different note. */
final class ReminderQueue {
 private ReminderQueue(){}
 static List<Integer> earliestSlots(long[] times,int capacity){
  List<Integer> slots=new ArrayList<>();
  if(capacity<=0)return slots;
  for(int i=0;i<times.length;i++)if(times[i]>0)slots.add(i);
  slots.sort(Comparator.<Integer>comparingLong(i->times[i]).thenComparingInt(i->i));
  return new ArrayList<>(slots.subList(0,Math.min(capacity,slots.size())));
 }
}
