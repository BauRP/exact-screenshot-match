import {strict as assert} from "node:assert";
import {clipboardRtlAttribute,safeMarkdownInline,structuredMarkdownClipboardHtml} from "../src/lib/wave-smart-paste";
import {readFileSync} from "node:fs";
assert.equal(structuredMarkdownClipboardHtml("# Title\n\n> Note"),"<h1>Title</h1><blockquote><p>Note</p></blockquote>");
assert.ok(structuredMarkdownClipboardHtml("## Heading\n- one\n- two").includes("<ul><li><p>one</p></li>"));
assert.ok(structuredMarkdownClipboardHtml("1. Alpha\n3. Gamma").includes('start="3"'));
assert.ok(structuredMarkdownClipboardHtml("```js\n<script>\n```\n# heading").includes("&lt;script&gt;"));
assert.ok(structuredMarkdownClipboardHtml("# Tasks\n- [x] Ready\n- [ ] Next").includes('data-done="true"'));
assert.ok(structuredMarkdownClipboardHtml("# Tasks\n- [x] Ready\n- [ ] Next").includes('data-done="false"'));
assert.equal(structuredMarkdownClipboardHtml("Normal plain text"),"");
for(const source of [
 "# Tasks\n- [ ]    ","# List\n-    ","# Numbers\n1.    ",
 "# Nested\n- Root\n  -    "
])assert.equal(structuredMarkdownClipboardHtml(source),"",
 "Whitespace-only Markdown list entries must remain editable source text");
assert.equal(structuredMarkdownClipboardHtml("# only one heading"),"");
assert.equal(structuredMarkdownClipboardHtml("```\nunclosed"),"");
const editor=readFileSync("src/routes/editor.$id.tsx","utf8");
assert.ok(editor.includes("structuredMarkdownClipboardHtml(plain)"));
console.log("Safe offline Markdown clipboard block parsing passed");

assert.equal(safeMarkdownInline("**bold** and *italic*"),"<strong>bold</strong> and <em>italic</em>");
assert.equal(safeMarkdownInline("__strong__ ~~gone~~"),"<strong>strong</strong> <s>gone</s>");
assert.equal(safeMarkdownInline("`<script>`"),"<code>&lt;script&gt;</code>");
assert.equal(safeMarkdownInline("[OpenAI](https://openai.com/?a=1&b=2)"),
 '<a href="https://openai.com/?a=1&amp;b=2">OpenAI</a>');
assert.equal(safeMarkdownInline("[danger](javascript:alert(1))"),
 "[danger](javascript:alert(1))");
assert.equal(safeMarkdownInline("[danger](https://user:pass@example.com/)"),
 "[danger](https://user:pass@example.com/)");
assert.ok(structuredMarkdownClipboardHtml("# Title\n- **bold**\n- *italic*").includes("<strong>bold</strong>"));
assert.ok(structuredMarkdownClipboardHtml("> ~~gone~~\n# Header").includes("<s>gone</s>"));
assert.ok(structuredMarkdownClipboardHtml("## Code\n- `x < y`").includes("<code>x &lt; y</code>"));

assert.equal(safeMarkdownInline("[invalid](https://%)"),"[invalid](https://%)");
assert.equal(safeMarkdownInline("**good** [invalid](https://%)"),
 "<strong>good</strong> [invalid](https://%)");

assert.equal(clipboardRtlAttribute("123 مرحبا بالعالم"),' dir="rtl"');
assert.equal(clipboardRtlAttribute("Қазақ және English"),"");
const rtl=structuredMarkdownClipboardHtml("# שלום עולם\n- مرحبا\n- [x] مهمة");
assert.ok(rtl.includes('<h1 dir="rtl">'));
assert.ok(rtl.includes('<li><p dir="rtl">'));
assert.ok(rtl.includes('data-shape="square" dir="rtl"'));
assert.ok(structuredMarkdownClipboardHtml("> مرحبا\n## عنوان").includes('<blockquote><p dir="rtl">'));
// Combining headings and rich Markdown with a nested list must not flatten
// the child rows or strip bold/italic/link markup.
const multi=structuredMarkdownClipboardHtml("# Plan\n- **Parent**\n  - *Child* and [link](https://example.org/)\n- After");
assert.ok(multi.startsWith("<h1>Plan</h1><ul><li><p><strong>Parent</strong></p><ul>"),multi);
assert.ok(multi.includes('<li><p><em>Child</em> and <a href="https://example.org/">link</a></p></li>'));
assert.ok(multi.endsWith("</ul></li><li><p>After</p></li></ul>"));
assert.ok(structuredMarkdownClipboardHtml("## Checklist\n4. Main\n  2. Child\n  3. Child two\n5. Next").includes('<ol start="4"><li><p>Main</p><ol start="2">'));
assert.ok(structuredMarkdownClipboardHtml("# Right-to-left\n- Header\n  - שלום").includes('<p dir="rtl">שלום</p>'));
for(const unsafe of [
 "# Plan\n- Parent\n\n  - Child",
 "# Plan\n- Parent\n  - [x] Nested completed task",
 "# Plan\n- [x] Parent\n  - Child",
 "# Plan\n- Root\n\t- Tabbed child",
 "# Plan\n  - orphan\n- root",
 "# Plan\n- root\n    - skipped depth",
 "# Plan\n1. first\n  3. child\n  5. out of sequence",
 "# Plan\n- root\n  - [x] nested checklist"
])assert.equal(structuredMarkdownClipboardHtml(unsafe),"","Unsafe Markdown nesting must never be flattened");
assert.ok(structuredMarkdownClipboardHtml("# Project\n- Parent\n  - Child\n- Next").includes("<ul><li><p>Child</p></li></ul>"),
 "Valid contiguous nested lists must remain real nested lists");
assert.ok(structuredMarkdownClipboardHtml("# Checklist\n- [x] Done\n- [ ] Pending").includes('data-done="true"'),
 "Regular checklists must remain supported");
assert.ok(structuredMarkdownClipboardHtml("# Code\n\x60\x60\x60\n  - literal code\n\x60\x60\x60").includes("  - literal code"),
 "A code fence must not be interpreted as a nested list");


// Pasted Markdown checklists keep checked state, inline formatting, and RTL.
// The editor prefers the rich converter over plain-list fallback.
const richTasks=structuredMarkdownClipboardHtml(
 "## Today\n- [x] **Paid** [receipt](https://example.org/)\n- [ ] *Next*");
assert.ok(richTasks.includes('data-done="true"'));
assert.ok(richTasks.includes('<strong>Paid</strong>'));
assert.ok(richTasks.includes('<a href="https://example.org/">receipt</a>'));
assert.ok(richTasks.includes("<em>Next</em>"));
assert.ok(editor.includes("structuredMarkdownClipboardHtml(plain)||structuredPlainClipboardHtml(plain)"));
const rtlTasks=structuredMarkdownClipboardHtml("- [x] **تم**\n- [ ] *שלום*");
assert.ok(rtlTasks.includes('dir="rtl"'));
assert.ok(rtlTasks.includes("<strong>تم</strong>"));

assert.equal(structuredMarkdownClipboardHtml("- [x] **Завершено**"),
 '<div data-type="wave-check-item" data-done="true" data-shape="square"><strong>Завершено</strong></div>');
assert.equal(structuredMarkdownClipboardHtml("- [ ] مرحبا"),
 '<div data-type="wave-check-item" data-done="false" data-shape="square" dir="rtl">مرحبا</div>');
assert.equal(structuredMarkdownClipboardHtml("> *Одна цитата*"),
 "<blockquote><p><em>Одна цитата</em></p></blockquote>");
assert.equal(structuredMarkdownClipboardHtml("Обычная строка"),"");
assert.equal(structuredMarkdownClipboardHtml("- [x]     "),"");

assert.equal(structuredMarkdownClipboardHtml("> **Первый**\n> *Второй*"),
 "<blockquote><p><strong>Первый</strong></p><p><em>Второй</em></p></blockquote>");
assert.equal(structuredMarkdownClipboardHtml("> مرحبا\n> English"),
 '<blockquote><p dir="rtl">مرحبا</p><p>English</p></blockquote>');
assert.equal(structuredMarkdownClipboardHtml("# Заголовок\n> один\n> два\n\n> три"),
 "<h1>Заголовок</h1><blockquote><p>один</p><p>два</p></blockquote><blockquote><p>три</p></blockquote>");
assert.equal(structuredMarkdownClipboardHtml("> [!NOTE]\n> **Внимание**\n> второй абзац"),
 '<aside data-wave-callout="true" data-kind="info"><p><strong>Внимание</strong></p><p>второй абзац</p></aside>');
for(const [kind,expected] of [["TIP","tip"],["WARNING","warning"],["IMPORTANT","important"]]){
 assert.ok(structuredMarkdownClipboardHtml("> [!"+kind+"]\n> сообщение").includes('data-kind="'+expected+'"'));
}
assert.ok(structuredMarkdownClipboardHtml("> [!NOTE]\n> <script>alert(1)</script>")
 .includes("&lt;script&gt;alert(1)&lt;/script&gt;"));

assert.ok(structuredMarkdownClipboardHtml("##### Level five\n###### Level six").includes("<h5>Level five</h5><h6>Level six</h6>"));
assert.equal(structuredMarkdownClipboardHtml("# Plan\n0. Zero\n1. One"),"");
assert.equal(structuredMarkdownClipboardHtml("# Plan\n##    "),"");

assert.equal(safeMarkdownInline("***bold italic*** and ___both___"),"<strong><em>bold italic</em></strong> and <strong><em>both</em></strong>");
assert.equal(safeMarkdownInline("***<script>*** [link](https://example.org/)"),'<strong><em>&lt;script&gt;</em></strong> <a href="https://example.org/">link</a>');
assert.equal(structuredMarkdownClipboardHtml("> outer\n> > **inner**\n> outer again"),"<blockquote><p>outer</p><blockquote><p><strong>inner</strong></p></blockquote><p>outer again</p></blockquote>");
assert.equal(structuredMarkdownClipboardHtml("> first\n>\n> second"),"<blockquote><p>first</p><p></p><p>second</p></blockquote>");
assert.equal(structuredMarkdownClipboardHtml("> > שלום"),'<blockquote><blockquote><p dir="rtl">שלום</p></blockquote></blockquote>');
assert.equal(structuredMarkdownClipboardHtml("> [!CAUTION]\n> **Careful**"),'<aside data-wave-callout="true" data-kind="warning"><p><strong>Careful</strong></p></aside>');
assert.equal(structuredMarkdownClipboardHtml("> [!NOTE]\n> Intro\n> > [!TIP]\n> > Advice"),'<aside data-wave-callout="true" data-kind="info"><p>Intro</p><aside data-wave-callout="true" data-kind="tip"><p>Advice</p></aside></aside>');
assert.equal(structuredMarkdownClipboardHtml("> > > > > > too deep"),"");
assert.equal(structuredMarkdownClipboardHtml(">\n>"),"");

 // Explicit standalone fenced code is editable rather than pasted with
 // delimiter lines. A longer opening fence protects embedded shorter ones.
 assert.equal(structuredMarkdownClipboardHtml("\x60\x60\x60js\n  <tag> & data\n\x60\x60\x60"),"<pre><code>  &lt;tag&gt; &amp; data</code></pre>");
 assert.equal(structuredMarkdownClipboardHtml("~~~text\n- literal\n~~~"),"<pre><code>- literal</code></pre>");
 assert.equal(structuredMarkdownClipboardHtml("\x60\x60\x60\x60\n\x60\x60\x60\ncontent\n\x60\x60\x60\x60"),"<pre><code>\x60\x60\x60\ncontent</code></pre>");
 assert.equal(structuredMarkdownClipboardHtml("~~~\ncode\n\x60\x60\x60"),"");
 assert.equal(structuredMarkdownClipboardHtml("\x60\x60\x60\x60\ncode\n\x60\x60\x60"),"");
 // Unicode task markers from notes and documents map to real task rows.
 assert.equal(structuredMarkdownClipboardHtml("☐ Next"),'<div data-type="wave-check-item" data-done="false" data-shape="square">Next</div>');
 assert.equal(structuredMarkdownClipboardHtml("☑ **Done**"),'<div data-type="wave-check-item" data-done="true" data-shape="square"><strong>Done</strong></div>');
 assert.equal(structuredMarkdownClipboardHtml("☒ שלום"),'<div data-type="wave-check-item" data-done="true" data-shape="square" dir="rtl">שלום</div>');
 assert.ok(structuredMarkdownClipboardHtml("# Plan\n☑ Done\n☐ Next").includes('data-done="false"'));
 assert.equal(structuredMarkdownClipboardHtml("# Plan\n  ☐ hidden"),"");
 assert.equal(structuredMarkdownClipboardHtml("# Plan\n☑    "),"");
 assert.equal(structuredMarkdownClipboardHtml("# Plan\n– first\n– second"),"<h1>Plan</h1><ul><li><p>first</p></li><li><p>second</p></li></ul>");
 assert.ok(structuredMarkdownClipboardHtml("– [x] **Done**").includes('data-done="true"'));

// Explicit Markdown headings with ordinary body text are structured notes too.
assert.equal(structuredMarkdownClipboardHtml("# Meeting\nAgenda for today"),"<h1>Meeting</h1><p>Agenda for today</p>");
assert.equal(structuredMarkdownClipboardHtml("# Heading\n\n"),"");
assert.equal(structuredMarkdownClipboardHtml("# Plan\n+ First\n  + Child\n+ Last"),"<h1>Plan</h1><ul><li><p>First</p><ul><li><p>Child</p></li></ul></li><li><p>Last</p></li></ul>");
assert.ok(structuredMarkdownClipboardHtml("+ [x] Done").includes('data-done="true"'));
assert.equal(safeMarkdownInline(String.raw`\*literal\* and **bold**`),"*literal* and <strong>bold</strong>");
assert.equal(safeMarkdownInline(String.raw`\[label\]`),"[label]");
assert.equal(safeMarkdownInline("![photo](https://example.org/a.png)"),"![photo](https://example.org/a.png)");
assert.equal(safeMarkdownInline("[page](https://example.org/wiki/Title_(name))"),'<a href="https://example.org/wiki/Title_(name)">page</a>');
assert.equal(safeMarkdownInline("[unsafe](https://user:pass@example.org/a_(b))"),"[unsafe](https://user:pass@example.org/a_(b))");

 // Quoted lists, task flags, nested lists and literal fenced code remain
 // editable inside the original quote/callout instead of flattening.
 assert.equal(structuredMarkdownClipboardHtml("> [!TIP]\n> 7. **First**\n> 8. Next"),'<aside data-wave-callout="true" data-kind="tip"><ol start="7"><li><p><strong>First</strong></p></li><li><p>Next</p></li></ol></aside>');
 assert.equal(structuredMarkdownClipboardHtml("> - Parent\n>   - Child\n> - Last"),"<blockquote><ul><li><p>Parent</p><ul><li><p>Child</p></li></ul></li><li><p>Last</p></li></ul></blockquote>");
 assert.equal(structuredMarkdownClipboardHtml("> - [x] Done\n> ☐ שלום"),'<blockquote><div data-type="wave-check-item" data-done="true" data-shape="square">Done</div><div data-type="wave-check-item" data-done="false" data-shape="square" dir="rtl">שלום</div></blockquote>');
 assert.equal(structuredMarkdownClipboardHtml("> ~~~\n> - literal <tag>\n> ~~~"),"<blockquote><pre><code>- literal &lt;tag&gt;</code></pre></blockquote>");
 assert.equal(structuredMarkdownClipboardHtml("> 7. First\n> 9. Next"),"");
 assert.equal(structuredMarkdownClipboardHtml("> ~~~\n> unclosed"),"");
