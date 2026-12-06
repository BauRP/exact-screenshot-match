import {openingNoteTags} from "./note-html-scan";
/** Read-only summary of saved checklist blocks; does not alter the note HTML. */
export type ChecklistSummary={total:number;done:number;pending:number};
export function checklistSummary(html:string):ChecklistSummary{
 let total=0,done=0;
 // Read actual opening tags, not fake markup inside comments or attributes.
 for(const {name,attrs} of openingNoteTags(html)){
  if(name!=="div"&&name!=="li")continue;
  if(!["wave-check-item","taskitem"].includes((attrs.get("data-type")||"").toLowerCase()))continue;
  total++;
  if(attrs.get("data-done")==="true"||attrs.get("data-checked")==="true")done++;
  if(total>=10000)break;
 }
 return {total,done,pending:total-done};
}
