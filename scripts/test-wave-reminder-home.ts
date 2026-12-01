import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
import {reminderHomePreview} from "../src/lib/reminder-dashboard";
const now=new Date("2026-11-04T08:00:00Z").getTime();
const sample=[
 {id:"past",folderId:"work",reminderAt:now-60000},
 {id:"soon",folderId:"work",reminderAt:now+1000},
 {id:"next",folderId:"work",reminderAt:now+3600000},
 {id:"other",folderId:"home",reminderAt:now+2000},
 {id:"beyond",folderId:"work",reminderAt:now+8*86400000},
 {id:"broken",folderId:"work",reminderAt:Number.NaN},
] as any;
const scoped=reminderHomePreview(sample,new Set(["work"]),now);
assert.deepEqual(scoped.overdue.map(n=>n.id),["past"]);
assert.deepEqual(scoped.upcoming.map(n=>n.id),["soon","next"]);
assert.deepEqual(reminderHomePreview(sample,"all",now).upcoming.map(n=>n.id),["soon","other","next"]);
assert.equal(reminderHomePreview(sample,new Set(["work"]),now,1).upcoming.length,1);
assert.deepEqual(reminderHomePreview(sample,new Set(["work"]),now,0).upcoming,[]);
assert.deepEqual(reminderHomePreview([],new Set(["work"]),now).overdue,[]);
const source=readFileSync("src/routes/index.tsx","utf8");
for(const mark of ['reminderHomePreview(notes,activeFolder==="all"?"all":scopedFolderIds,reminderMinute*60000)',
 'aria-label="Ближайшие напоминания"',
 'aria-label="Просроченные напоминания"',
 'Android-уведомления доступны после разрешения в системе',
 'setSearchFilter("upcoming")'])assert.ok(source.includes(mark),mark);
assert.ok(!source.includes("descendantFolderIds(folders,activeFolder).has(note.folderId"));
console.log("Home reminders: real due/upcoming panels, scoped dates and no duplicate traversal");

const truncated=reminderHomePreview(sample,"all",now,1);
assert.equal(truncated.upcoming.length,1);
assert.equal(truncated.upcomingTotal,3);
assert.equal(truncated.overdueTotal,1);
assert.equal(reminderHomePreview(sample,"all",now,0).upcomingTotal,3);
assert.ok(source.includes("[...dueNotes,...upcomingNotes].find"));
assert.ok(source.includes("reminderPreview.overdueTotal"));
assert.ok(source.includes("reminderPreview.upcomingTotal"));
assert.ok(source.includes("Снять ближайшее напоминание: "));

assert.ok(source.includes('setSearchAllFolders(false);setSearchOpen(true);setSearchFilter("overdue")'));
assert.ok(source.includes('setSearchAllFolders(false);setSearchOpen(true);setSearchFilter("upcoming")'));
assert.ok(source.includes('changeSelectedReminders("hour")'));
assert.ok(source.includes('changeSelectedReminders("clear")'));

assert.ok(source.includes('changeSelectedReminders("tomorrow")'));
assert.ok(source.includes('changeSelectedReminders("week")'));
assert.ok(source.includes('changeSelectedReminders("complete")'));

for(const token of ['changeSelectedReminderRepeat("daily")','changeSelectedReminderRepeat("weekly")','changeSelectedReminderRepeat(undefined)'])assert.ok(source.includes(token),token);

for(const token of ['setSelectedReminderScheduleIfCurrent(reminderTarget,{at,repeat:reminderRepeat})','aria-label="Дата выбранных напоминаний"','requestNativeReminderPermission().then','nativeReminderSummary.total>nativeReminderSummary.entries.length'])assert.ok(source.includes(token),token);
