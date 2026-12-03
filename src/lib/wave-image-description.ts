/** Note-photo descriptions are stored in the image node, never as a
 * separate blob. Bounded visible text is safe for offline HTML exports,
 * screen readers and all previously saved images with missing descriptions. */
export const MAX_WAVE_IMAGE_DESCRIPTION=160;
export function safeImageDescription(input:unknown):string{
 if(typeof input!=="string")return "";
 const text=input.replace(/[\u0000-\u001f\u007f-\u009f]+/g," ")
   .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu,"")
   .replace(/\s+/gu," ").trim();
 // Keep the existing UTF-16 storage bound, but never split a surrogate
 // pair (for example an emoji) at its end. Replace malformed standalone
 // surrogate units rather than emitting invalid Unicode in HTML/exports.
 return text.replace(/[\uD800-\uDFFF]/gu,"\uFFFD").slice(0,MAX_WAVE_IMAGE_DESCRIPTION)
   .replace(/[\uD800-\uDBFF]$/,"").trim();
}
