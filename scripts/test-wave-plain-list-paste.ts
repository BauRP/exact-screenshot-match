import {strict as assert} from "node:assert";
import {structuredPlainClipboardHtml} from "../src/lib/wave-smart-paste";
import {readFileSync} from "node:fs";
assert.equal(structuredPlainClipboardHtml("- first\n- second"),"<ul><li><p>first</p></li><li><p>second</p></li></ul>");
assert.equal(structuredPlainClipboardHtml("3. Alice\n4. Bob"),'<ol start="3"><li><p>Alice</p></li><li><p>Bob</p></li></ol>');
assert.ok(structuredPlainClipboardHtml("- <script>\n- & data").includes("&lt;script&gt;"));
assert.equal(structuredPlainClipboardHtml("- [x] Done\n- [ ] Pending"),'<div data-type="wave-check-item" data-done="true" data-shape="square">Done</div><div data-type="wave-check-item" data-done="false" data-shape="square">Pending</div>');
assert.equal(structuredPlainClipboardHtml("1. First\n3. Third"),"");
assert.equal(structuredPlainClipboardHtml("Just plain text"),"");
assert.equal(structuredPlainClipboardHtml("- first\nnot a list"),"");
assert.ok(readFileSync("src/routes/editor.$id.tsx","utf8").includes("structuredPlainClipboardHtml(plain)"));
console.log("Offline formatted plaintext list import and sanitization passed");

assert.ok(structuredPlainClipboardHtml("- שלום\n- עולם").includes('dir="rtl"'));
assert.ok(structuredPlainClipboardHtml("- [x] مرحبا\n- [ ] العالم").includes('dir="rtl"'));
assert.ok(!structuredPlainClipboardHtml("- Қазақ\n- Қазақша").includes('dir="rtl"'));

// Two-space indentation is a saved sublist, not cosmetic whitespace.
assert.equal(structuredPlainClipboardHtml("- parent\n  - child\n  - sibling\n- last"),
  "<ul><li><p>parent</p><ul><li><p>child</p></li><li><p>sibling</p></li></ul></li><li><p>last</p></li></ul>");
assert.equal(structuredPlainClipboardHtml("4. Main\n  2. Sub\n  3. Sub 2\n5. Next"),
  '<ol start="4"><li><p>Main</p><ol start="2"><li><p>Sub</p></li><li><p>Sub 2</p></li></ol></li><li><p>Next</p></li></ol>');
assert.equal(structuredPlainClipboardHtml("- Topic\n  1. First\n  2. Second\n- End"),
  "<ul><li><p>Topic</p><ol><li><p>First</p></li><li><p>Second</p></li></ol></li><li><p>End</p></li></ul>");
assert.ok(structuredPlainClipboardHtml("- Parent\n  - שלום\n- Last").includes('dir="rtl"'));
assert.ok(structuredPlainClipboardHtml("- Parent\n  - <script> &").includes("&lt;script&gt; &amp;"));
// Outer newlines are allowed, but the first actual item's indentation is not
// allowed to disappear: promoting an orphan child silently changes the note.
assert.equal(structuredPlainClipboardHtml("  - orphan\n  - second"),"");
assert.equal(structuredPlainClipboardHtml("\n  - orphan\n- root\n"),"");
assert.equal(structuredPlainClipboardHtml("\n- root\n  - nested\n"),"<ul><li><p>root</p><ul><li><p>nested</p></li></ul></li></ul>");
assert.equal(structuredPlainClipboardHtml("- root\n  \t- tabbed"),"");
for(const unsafe of [
 "- root\n    - skipped depth",
 "- root\n   - odd spaces",
 "1. one\n  3. out of sequence\n  5. next",
 "- root\n  - [x] nested checklist",
 "- root\n\t- tab"
])assert.equal(structuredPlainClipboardHtml(unsafe),"","Ambiguous nesting must paste as unchanged text");

// Preserving the literal original matters more than silently changing
// numbered markers such as "01." to ordinary "1." during import.
for(const source of [
 "01. First\n02. Second",
 " 01. A\n 02. B",
 "1. Parent\n  01. Padded child\n  02. Another",
 "- Root\n  01. Numbered child\n  02. Another"
])assert.equal(structuredPlainClipboardHtml(source),"",
 "Zero-padded numbering must retain the user's original plain text");
assert.equal(structuredPlainClipboardHtml("4. Fourth\n5. Fifth"),
 '<ol start="4"><li><p>Fourth</p></li><li><p>Fifth</p></li></ol>');
for(const source of ["- Parent\n  -    \n- Next","- first\n-    ","1. First\n2.    ","- [x] Done\n- [ ]    "]){
 assert.equal(structuredPlainClipboardHtml(source),"",
  "Whitespace-only list entries must not become saved empty tasks: "+source);
}

assert.equal(structuredPlainClipboardHtml("+ first\n+ second"),"<ul><li><p>first</p></li><li><p>second</p></li></ul>");
assert.equal(structuredPlainClipboardHtml("+ Parent\n  + Child"),"<ul><li><p>Parent</p><ul><li><p>Child</p></li></ul></li></ul>");
assert.equal(structuredPlainClipboardHtml("+ [x] Done\n+ [ ] Next"),'<div data-type="wave-check-item" data-done="true" data-shape="square">Done</div><div data-type="wave-check-item" data-done="false" data-shape="square">Next</div>');
