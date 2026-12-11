import {strict as assert} from "node:assert";import {readFileSync} from "node:fs";
import {imageWidthForDrag,photoWidthPreset,PHOTO_WIDTH_PRESETS} from "../src/lib/wave-image-resize";
const image=readFileSync("src/components/editor/WaveImage.tsx","utf8");
const canvas=readFileSync("src/components/editor/WaveInkCanvas.tsx","utf8");
for(const mark of ["[retry,setRetry]","},[id,retry]);","Повторить загрузку","setRetry(value=>value+1)"])assert.ok(image.includes(mark),mark);
for(const mark of ["inkStrokeIndicesAlong(current.current,previous??point,point,eraserRadius)","lastEraserPoint.current=point"])assert.ok(canvas.includes(mark),mark);

// Geometry and gesture state are tested offline, without a browser.
assert.equal(imageWidthForDrag(320,100,167),390);
assert.equal(imageWidthForDrag(320,100,101),320,"Tiny moves stay at original width");
assert.equal(imageWidthForDrag(320,100,-900),120,"Minimum size");
assert.equal(imageWidthForDrag(320,100,900),720,"Maximum size");
assert.equal(imageWidthForDrag(320,100,199),420,"Final pointer coordinate counts");
assert.equal(imageWidthForDrag(320,100,NaN),320,"Invalid pointer does not corrupt note");
assert.equal(imageWidthForDrag(NaN,100,100),320,"Invalid width is harmless");
// Pointer moves only update a local preview; the note is saved on release.
// Canceled gestures, lost capture and secondary fingers do not save.
const dragging=image.slice(image.indexOf("onPointerMove={e=>{"),image.indexOf("onPointerUp={e=>{"));
const finishing=image.slice(image.indexOf("onPointerUp={e=>{"),image.indexOf("onPointerCancel={e=>{"));
const stopping=image.slice(image.indexOf("onPointerCancel={e=>{"),image.indexOf("onKeyDown={e=>{"));
assert.ok(dragging.includes("setPreviewWidth(imageWidthForDrag"));
assert.ok(!dragging.includes("updateAttributes("),"Pointer moves must not flood Undo history");
assert.ok(finishing.includes("drag.id===id&&drag.width===width&&drag.align===align&&next!==width)commitPhoto({width:next},drag.expected)"));
assert.ok(!stopping.includes("updateAttributes("),"Cancel/lost capture must not persist changes");
assert.ok(image.includes("drag.pointerId!==e.pointerId"),"Only the captured pointer can resize");
assert.ok(image.includes("onLostPointerCapture={e=>{"),"Capture loss discards previews");
assert.ok(image.includes('width:shownWidth+"px"'),"Drag preview must be visible");
console.log("Offline image retry, bounded single-commit photo resize and drawing erase integration checked");
// A range slider must preview locally and commit only on pointerup. Canceled
// gestures must not write an incomplete resize; arrow-key steps remain usable.
const range=image.slice(image.indexOf('Ширина <input type="range"'),
 image.indexOf("</label>",image.indexOf('Ширина <input type="range"')));
const rangeChange=range.slice(range.indexOf("onChange={e=>{"),range.indexOf("onPointerUp={e=>{"));
assert.ok(rangeChange.includes("sliderGesture.current.width=next"));
assert.ok(rangeChange.includes("setSliderPreview(next)"));
assert.ok(range.includes("sliderGesture.current=null;"));
assert.ok(range.includes("gesture.width!==width"));
assert.ok(range.includes("onPointerCancel={e=>{"));
assert.ok(range.includes("onLostPointerCapture={e=>{"));
const cancelRange=range.slice(range.indexOf("onPointerCancel={e=>{"));
assert.ok(!cancelRange.includes("updateAttributes("),"Canceled slider never writes a photo size");
assert.ok(image.includes("sliderPreview??previewWidth??width"),
 "Image preview follows the active slider without changing saved data");
assert.ok(image.includes("Math.max(120,Math.min(720,Number(node.attrs.width)||320))"),
 "Invalid saved image size must be bounded in the editor");

assert.deepEqual(PHOTO_WIDTH_PRESETS.map(p=>photoWidthPreset(p.id)),[160,320,480,720]);
assert.equal(photoWidthPreset("unknown"),null);
assert.ok(image.includes("onError={()=>{setError(true);setSrc(\"\");}}"));
assert.ok(image.includes("photoWidthPreset(preset.id)"));

assert.equal(imageWidthForDrag(320,100,150,"center"),420);
assert.equal(imageWidthForDrag(320,100,150,"right"),270);
assert.equal(imageWidthForDrag(323,100,100,"right"),323);
assert.equal(imageWidthForDrag(320,100,-900,"right"),720);
assert.ok(image.includes('align==="right"?"left-1":"right-1"'));
assert.ok(image.includes("drag.align===align"));
assert.ok(image.includes("},[id,width,align,annotating,editor.isEditable]);"));

assert.ok(image.includes("event.nativeEvent.isComposing||event.keyCode===229"),"Confirming a composed photo description must not blur the field");

import {exactPhotoWidth} from "../src/lib/wave-image-resize";
for(const value of ["120","321","720"])assert.equal(exactPhotoWidth(value),Number(value));
for(const value of ["119","721","","3e2","320.5","0320","-200","Infinity",320])assert.equal(exactPhotoWidth(value),null);
assert.ok(image.includes('aria-label="Точная ширина фотографии в пикселях"'));
assert.ok(image.includes("exactPhotoWidth(event.currentTarget.value)"));

 // Responsive editor: the actual displayed width can be far smaller than
 // the saved width, but an inward drag should respond immediately.
assert.equal(imageWidthForDrag(720,100,90,"left",300),290);
assert.equal(imageWidthForDrag(720,100,90,"center",300),280);
assert.equal(imageWidthForDrag(720,100,110,"right",300),290);
assert.equal(imageWidthForDrag(720,100,110,"left",300),720);
assert.equal(imageWidthForDrag(720,100,100,"center",300),720);
assert.equal(imageWidthForDrag(720,100,99,"center",300),720);
// An explicitly unavailable measurement cannot be treated as an unconstrained image.
assert.equal(imageWidthForDrag(720,100,90,"left",NaN),720);
assert.equal(imageWidthForDrag(720,100,90,"left"),710);
assert.equal(imageWidthForDrag(720,100,-500,"left",300),120);
assert.ok(image.includes("drag.align,drag.renderedWidth"));
assert.ok(image.includes("parentElement?.getBoundingClientRect().width"));

{
 const pointerStart=range.slice(range.indexOf("onPointerDown={e=>{"),range.indexOf("onChange={e=>{"));
 assert.ok(pointerStart.includes("!e.isPrimary"),"Secondary fingers cannot start a slider gesture");
 assert.ok(pointerStart.includes("setPointerCapture(e.pointerId)"),"Mouse release outside the slider must reach the original control");
 assert.ok(pointerStart.includes("setSliderPreview(width)"),"Other width controls are locked from the start of a slider gesture");
 assert.ok(range.includes("releasePointerCapture(e.pointerId)"));
}

assert.ok(range.includes("commitPhoto({width:gesture.width},gesture.expected)"));
assert.ok(!dragging.includes("commitPhoto("));assert.ok(!stopping.includes("commitPhoto("));assert.ok(!cancelRange.includes("commitPhoto("));

assert.ok(image.includes("onFocus={()=>{exactWidthStart.current=node;}}"));
assert.ok(image.includes("commitPhoto({width:next},expected)"),"Exact width must use the focused node, not a later render");
assert.ok(image.includes("if(!expected||next===null"));
assert.ok(image.includes("exactWidthStart.current=null;event.currentTarget.value=String(width)"));

assert.equal(imageWidthForDrag(323,100,101),323);
assert.equal(imageWidthForDrag(327,100,97),320);
assert.equal(imageWidthForDrag(323,100,103),330);
assert.equal(imageWidthForDrag(328,100,97),328); // inward, never grow
assert.equal(imageWidthForDrag(327,100,98,"right"),327);
assert.equal(imageWidthForDrag(323.6,100,100),324);
assert.equal(imageWidthForDrag(320,-Number.MAX_VALUE,Number.MAX_VALUE),320);

 // Finite pointer coordinates can still overflow the doubled center drag.
 assert.equal(imageWidthForDrag(320,0,Number.MAX_VALUE,"center"),320);
 assert.equal(imageWidthForDrag(320,0,-Number.MAX_VALUE,"center"),320);
 assert.equal(imageWidthForDrag(320,100,150,"center"),420);

import {fitPhotoWidth} from "../src/lib/wave-image-resize";
for(const [available,expected] of [[120,120],[323.9,323],[720,720],[1500,720]])assert.equal(fitPhotoWidth(available),expected);
for(const invalid of [0,119.9,-1,Infinity,NaN])assert.equal(fitPhotoWidth(invalid),null);
assert.ok(image.includes('min={120} max={720} step={1}'),"Slider must retain exact widths such as 323px");
assert.ok(image.includes('aria-label="Подогнать фотографию по ширине листа"'));
assert.ok(image.includes("fitPhotoWidth(photoBoxRef.current?.parentElement?.clientWidth??0)"));

import {imageWidthForKey} from "../src/lib/wave-image-resize";
assert.equal(imageWidthForKey(320,"ArrowRight","left"),340);
assert.equal(imageWidthForKey(320,"ArrowRight","center"),340);
assert.equal(imageWidthForKey(320,"ArrowRight","right"),300);
assert.equal(imageWidthForKey(320,"ArrowLeft","right"),340);
assert.equal(imageWidthForKey(720,"ArrowLeft","left",300),280);
assert.equal(imageWidthForKey(720,"ArrowRight","left",300),720);
assert.equal(imageWidthForKey(320,"Home","center"),120);
assert.equal(imageWidthForKey(320,"End","center"),720);
assert.equal(imageWidthForKey(323,"Escape","right"),323);
assert.ok(image.includes("imageWidthForKey(width,e.key,align,e.currentTarget.parentElement?.getBoundingClientRect().width,e.shiftKey)"));
assert.equal(imageWidthForKey(323,"ArrowRight","left",323,true),324);
assert.equal(imageWidthForKey(323,"ArrowRight","left",323,false),340);
assert.equal(imageWidthForKey(720,"ArrowLeft","left",300,true),299);
// Drawing tools use the full editor width, while the image surface keeps
// its own width and physical alignment (including on narrow screens).
assert.ok(image.includes('surfaceClassName="relative aspect-auto w-full overflow-hidden rounded-xl"'));
assert.ok(image.includes('surfaceStyle={{width:shownWidth+"px",maxWidth:"100%",marginLeft:align==="left"?0:"auto",marginRight:align==="right"?0:"auto"}} surface={<>'));
assert.ok(image.includes('width:annotating?"100%":shownWidth+"px"'));
assert.ok(canvas.includes('<div className={surfaceClassName} style={surfaceStyle}>'));
assert.ok(image.includes('disabled={!annotating&&(!src||previewWidth!==null||sliderPreview!==null)}'));
assert.ok(image.includes('if(annotating||src)setAnnotating(v=>!v)'));
assert.ok(image.includes('setError(false);setSrc("");setAnnotating(false);'));
assert.ok(image.includes('sliderGesture.current||e.nativeEvent.isComposing||e.keyCode===229'));


 // Exact photo sizing works with the same decimal keyboards as page entry.
 for(const value of ["３２１","٣٢١","۳۲۱","3２١"])assert.equal(exactPhotoWidth(value),321);
 for(const value of ["٣٢١.٥","０３２０","７２１","١١٩","³²¹"])assert.equal(exactPhotoWidth(value),null);

 // A clipped or hidden photo cannot be resized by its physical handle.
 // Explicit Home/End and numeric widths remain usable.
 for(const visible of [0,80,119.9]){
  for(const align of ["left","center","right"] as const){
   assert.equal(imageWidthForDrag(480,100,40,align,visible),480);
   assert.equal(imageWidthForDrag(480,100,160,align,visible),480);
   for(const fine of [false,true])for(const key of ["ArrowLeft","ArrowRight"])
    assert.equal(imageWidthForKey(480,key,align,visible,fine),480);
   assert.equal(imageWidthForKey(480,"Home",align,visible),120);
  }
 }

 // A constrained photo already at its minimum visible width cannot
 // shrink further. A handle gesture must not discard its desktop size.
 for(const align of ["left","center","right"] as const){
  const inward=align==="right"?30:-30;
  assert.equal(imageWidthForDrag(720,100,100+inward,align,120),720);
  assert.equal(imageWidthForKey(720,align==="right"?"ArrowRight":"ArrowLeft",align,120),720);
  assert.equal(imageWidthForKey(720,align==="right"?"ArrowRight":"ArrowLeft",align,120,true),720);
  assert.equal(imageWidthForKey(720,"Home",align,120),120);
 }
 assert.equal(imageWidthForDrag(720,100,97,"left",124),120);
 assert.equal(imageWidthForDrag(720,100,97,"left",121),120);
