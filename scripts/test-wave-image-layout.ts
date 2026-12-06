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
