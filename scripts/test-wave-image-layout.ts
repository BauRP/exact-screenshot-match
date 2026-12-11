import {strict as assert} from "node:assert";
import {readFileSync} from "node:fs";
const image=readFileSync("src/components/editor/WaveImage.tsx","utf8");
for(const s of ['aria-label="Расположение фотографии"','aria-label="Изменить размер фото перетаскиванием"','data-align','imageWidthForKey(width,e.key,align,','setPointerCapture'])assert.ok(image.includes(s),s);
console.log("Photo alignment, saved marker, resize and bounds present");

import {imageWidthForKey} from "../src/lib/wave-image-resize";
for(const align of ["left","center","right"] as const){
 assert.equal(imageWidthForKey(320,"Home",align),120);
 assert.equal(imageWidthForKey(320,"End",align),720);
 assert.ok(imageWidthForKey(120,"ArrowLeft",align)>=120);
 assert.ok(imageWidthForKey(720,"ArrowRight",align)<=720);
}

const sharedInkCanvas=readFileSync("src/components/editor/WaveInkCanvas.tsx","utf8");
assert.ok(image.includes('width:annotating?"100%":shownWidth+"px"'));
assert.ok(image.includes('surfaceStyle={{width:shownWidth+"px",maxWidth:"100%"'));
assert.ok(sharedInkCanvas.includes('style={surfaceStyle}'));
assert.ok(sharedInkCanvas.indexOf('style={surfaceStyle}')<sharedInkCanvas.indexOf('aria-label="Инструменты рисунка"'));

for(const align of ["left","center","right"] as const){
 const grow=align==="right"?"ArrowLeft":"ArrowRight",shrink=align==="right"?"ArrowRight":"ArrowLeft";
 assert.equal(imageWidthForKey(323,grow,align,323,true),324);
 assert.equal(imageWidthForKey(323,shrink,align,323,true),322);
 assert.equal(imageWidthForKey(720,grow,align,300,true),720);
 assert.equal(imageWidthForKey(720,shrink,align,300,true),299);
 assert.equal(imageWidthForKey(120,shrink,align,120,true),120);
}
assert.ok(image.includes("getBoundingClientRect().width,e.shiftKey)"));

import {imageWidthForDrag} from "../src/lib/wave-image-resize";
for(const invalid of [NaN,Infinity,-Infinity,0,-10]){
 assert.equal(imageWidthForDrag(320,0,100,"left",invalid),320);
 assert.equal(imageWidthForKey(320,"ArrowRight","left",invalid),320);
 assert.equal(imageWidthForKey(320,"ArrowLeft","left",invalid,true),320);
}
assert.equal(imageWidthForDrag(320,0,100,"left"),420);
