/** Offline, quote-aware scanner of saved note HTML. This is not an HTML
 * sanitizer; it only extracts complete tags/attributes for read-only queries. */
export function noteMarkupTokens(html:string):IterableIterator<RegExpMatchArray>{
 return html.matchAll(/<!--[\s\S]*?(?:-->|$)|<\/?([a-z][\w:-]*)(?=\s|\/?>)((?:[^>"']|"[^"]*"|'[^']*')*)>/gi);
}
export function noteTagAttributes(source:string):Map<string,string>{
 const attrs=new Map<string,string>();
 const pattern=/(?:^|\s+)([^\s"'=<>\/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>\x60]+)))?/g;
 for(const part of source.matchAll(pattern)){
  const name=part[1].toLowerCase();
  if(!attrs.has(name))attrs.set(name,part[2]??part[3]??part[4]??"");
 }
 return attrs;
}
export function* openingNoteTags(html:string):Generator<{name:string;attrs:Map<string,string>}>{
 for(const token of noteMarkupTokens(html)){
  if(!token[1]||token[0].startsWith("</"))continue;
  yield {name:token[1].toLowerCase(),attrs:noteTagAttributes(token[2])};
 }
}
