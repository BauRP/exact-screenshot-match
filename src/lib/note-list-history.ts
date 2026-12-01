/** Screen-session history. Entries hold only reversible field/order snapshots,
 * never saved note bodies or binary attachments. A failed write or stale
 * snapshot does not consume an action. No persistent personal history. */
export type NoteListAction={label:string;undo:()=>boolean|number;redo:()=>boolean|number};
export class NoteListHistory {
 private past:NoteListAction[]=[];
 private future:NoteListAction[]=[];
 private generation=0;
 private running=false;
 get revision(){return this.generation;}
 get undoLabel(){return this.past[this.past.length-1]?.label;}
 get redoLabel(){return this.future[this.future.length-1]?.label;}
 record(action:NoteListAction):void{
  if(this.running)throw Error("Действие уже выполняется");
  this.past=[...this.past.slice(-19),action];
  this.future=[];
  this.generation++;
 }
 step(redo:boolean,expectedRevision?:number):boolean{
  if(this.running||(expectedRevision!==undefined&&expectedRevision!==this.generation))return false;
  const source=redo?this.future:this.past,target=redo?this.past:this.future;
  const action=source[source.length-1];
  if(!action)return false;
  this.running=true;
  try{
   if(!(redo?action.redo():action.undo()))return false;
   source.pop();target.push(action);this.generation++;
   return true;
  }finally{this.running=false;}
 }
 clear():void{
  if(this.running)return;
  this.past=[];this.future=[];this.generation++;
 }
}
