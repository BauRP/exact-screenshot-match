package app.lovable.supernotes;

import java.util.Arrays;
import java.util.HashSet;
import java.util.List;

public class ReminderQueueTest {
 private static void require(boolean condition,String message){
  if(!condition)throw new AssertionError(message);
 }
 public static void main(String[] args){
  long[] times=new long[130];
  for(int i=0;i<times.length;i++)times[i]=1000+i;
  List<Integer> first=ReminderQueue.earliestSlots(times,64);
  require(first.size()==64&&first.get(0)==0&&first.get(63)==63,"First window");
  times[0]=0;
  List<Integer> refill=ReminderQueue.earliestSlots(times,64);
  require(refill.get(0)==1&&refill.get(63)==64,"One-shot refill");
  times[1]=9999;
  List<Integer> recurring=ReminderQueue.earliestSlots(times,64);
  require(!recurring.contains(1)&&recurring.contains(65),"Later recurrence releases a slot");
  require(ReminderQueue.earliestSlots(new long[]{10,0,5,5,-1},64).equals(Arrays.asList(2,3,0)),"Stable ties, consumed and invalid entries");
  require(ReminderQueue.earliestSlots(times,0).isEmpty(),"Zero capacity");
  HashSet<Integer> delivered=new HashSet<>();
  for(int i=0;i<129;i++){
   List<Integer> window=ReminderQueue.earliestSlots(times,64);
   require(!window.isEmpty()&&window.size()<=64,"Bounded rolling window");
   int slot=window.get(0);
   require(delivered.add(slot),"No duplicate slot delivery");
   times[slot]=0;
  }
  require(ReminderQueue.earliestSlots(times,64).isEmpty(),"All 130 entries accounted for, including the initially consumed one");
  System.out.println("Rolling reminder queue: 130 entries, bounded alarms, refill, recurrence and stable slots OK");
 }
}
