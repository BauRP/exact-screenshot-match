import type {PdfMeta} from "./notes-store";

/** Deep-copy all current PDF overlay and per-character run objects.
 * No structuredClone: Android 7–11 WebViews may not implement it.
 * The original PDF metadata is never mutated by editing a copied note. */
export function copyPdfMetadata(meta:PdfMeta|undefined):PdfMeta|undefined{
 if(!meta)return undefined;
 return {...meta,overlays:meta.overlays?.map(overlay=>({
  ...overlay,runs:overlay.runs?.map(run=>({...run}))
 }))};
}

/** The exchange title has a fixed length limit. Never cut a user's title
 * merely to fit a generated label, or repeatedly append the same label. */
export function copyTitleWithSuffix(title:string,suffix:string):string{
 if(title.endsWith(suffix)||title.length+suffix.length>250)return title;
 return title+suffix;
}
