import { strict as assert } from "node:assert";
import {readFileSync} from "node:fs";
import {WaveCallout,WaveFold,WaveTape,isCalloutKind} from "../src/lib/wave-blocks";
assert.equal(WaveCallout.name,"waveCallout");
assert.equal(WaveFold.name,"waveFold");
assert.equal(WaveTape.name,"waveTape");
assert.equal(isCalloutKind("info"),true);
assert.equal(isCalloutKind("script"),false);
const blocks=readFileSync("src/lib/wave-blocks.ts","utf8");
const foldActions=readFileSync("src/lib/wave-section-batch.ts","utf8");
assert.ok(foldActions.includes("setNodeMarkup(pos,undefined"));
assert.ok(blocks.includes("setLiveFoldAttributes(editor,pos,current,patch)"));
assert.ok(blocks.includes('"data-wave-tape":"true"'));
assert.ok(blocks.includes('classList.toggle("wave-tape-open",open)'));
assert.ok(blocks.includes('const open=!group.some(part=>part.classList.contains("wave-tape-open"))'));
assert.ok(blocks.includes("toggleTapeRevealGroup(group);"));
assert.ok(blocks.includes("for(const part of group)"),"All parts of the answer share the same reveal state");
assert.ok(blocks.includes("appendLiveFoldChild(editor,pos,current)"));
assert.ok(foldActions.includes("if(ancestors>=4)return false;"),"Nested section button must respect depth limit");
const e=readFileSync("src/routes/editor.$id.tsx","utf8");
for(const name of ["WaveCallout,","WaveFold,","WaveTape,","Вставить блок","Скрыть выбранный ответ","Сворачиваемый раздел","Быстрое меню вставки","toggleBlockquote()"]){
 assert.ok(e.includes(name),name);
}
assert.ok(e.includes("onClick={handleSave}"));
console.log("Wave callout, folding, reveal tape and slash UI checks passed");

assert.ok(e.includes('if(kind==="callout"&&!fromSlash&&!editor.state.selection.empty)'));
assert.ok(e.includes('if(!applySelectedCallout(editor,callout))'));
