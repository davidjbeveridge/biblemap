/** Shared build/runtime contract. Source texts remain edition-qualified. */
export type Testament = 'OT' | 'NT';
export interface Book {
  id: string; name: string; testament: Testament; source: 'openlxx' | 'macula';
  chapters: number[]; passages: number; tokens: number; extra: boolean;
  osis: string[]; aliases: string[];
}
export interface Source {id: string; name: string; url: string; license: string; revision: string; note: string}
export interface Manifest {
  version: 1; dataset: string; books: Book[]; sources: Source[];
  stats: {passages: number; tokens: number; lemmas: number; crossReferences: number; literaryReferences?: number};
  missingBooks: string[]; coverage: string[];
}
/** surface, lemma, morphology, contextual gloss, alternative gloss, Strong, source sense, following punctuation */
export type Token = [string,string,string,string,string,string,string,string];
export interface Passage {
  id: string; book: string; chapter: number; verse: string; label: string;
  greek: string; english: string; englishSource?:'bsb'; englishTranslationRefs?:string[]; englishTranslationNote?:string; englishRef: string | null; sweteRef?: string | null; tokens: Token[];
  source: 'openlxx' | 'macula';
}
export interface Chapter {passages: Passage[]; englishTranslation?:{source:'bsb';verses:{verse:string;text:string}[]}}
export interface CrossReference {target:string; sourceRef:string; targetRef:string; votes:number; direction:'outgoing'|'incoming'}
export type LiteraryKind = 'quotation'|'allusion'|'echo';
export interface LiteraryReference {
  id:string; kind:LiteraryKind; target:string; sourceRef:string; targetRef:string;
  direction:'outgoing'|'incoming'; attribution:string; citation:string; url:string; note?:string;
}
export interface LexicalEntry {id:string; lemma:string; gloss:string; definition:string}
export interface Filters {testament:'all'|'OT'|'NT'; relations:'all'|'cross_reference'|'lexical'|'literary'|LiteraryKind; limit:number; extras:boolean}
export interface Lens {
  version:1; dataset:string; name:string; question:string; assumptions:string;
  filters:Filters; seed:string; expanded:string[];
}
export interface MapNode {id:string; label:string; kind:'passage'|'lemma'|'book'; testament?:Testament; source?:string; center?:boolean; count?:number}
export interface MapEdge {id:string; source:string; target:string; kind:'cross_reference'|'lexical'|LiteraryKind; label:string; evidence:string; evidenceUrl?:string; votes?:number}
export interface GraphResult {nodes:MapNode[]; edges:MapEdge[]; total:number; hidden:number; explanation:string}
export interface DirectConnection {node:MapNode; edge:MapEdge; reference?:CrossReference; literary?:LiteraryReference}
export interface ConnectionPage {
  id:string; items:DirectConnection[];
  /** Number of direct relationships after scope/relationship filters, irrespective of the visual graph limit. */
  total:number;
  /** Number of distinct adjacent node IDs among those relationships. */
  neighbors:number; offset:number; limit:number;
}
export interface Occurrence {passage:Passage; index:number}
export interface WordResult {lemma:string; entries:LexicalEntry[]; occurrences:Occurrence[]; total:number; offset:number; graph:GraphResult}
export type Query =
  | {type:'manifest'}
  | {type:'resolve';query:string}
  | {type:'passage';id:string}
  | {type:'chapter';id:string}
  | {type:'connections';id:string;filters:Filters;offset?:number;limit?:number}
  | {type:'graph';seed:string;filters:Filters;expanded?:string[]}
  | {type:'word';lemma:string;strong?:string;filters:Filters;offset?:number;sense?:string;source?:string}
  | {type:'search';query:string}
  | {type:'overview';filters:Filters};
export type Result = Manifest | Passage | Passage[] | Chapter | ConnectionPage | GraphResult | WordResult | {id:string;label:string;kind:'passage'|'lemma'}[];

// Build contract: data/manifest.json; data/chapters/{book.replace(':','-')}/{chapter}.json;
// data/references/{bucket(passageId)}.json = Record<string,CrossReference[]>;
// data/literary-references/{bucket(passageId)}.json = Record<string,LiteraryReference[]>; optional in older builds.
// data/lemmas/{bucket(normalizeGreek(lemma))}.json = Record<string,[passageId,zeroBasedTokenIndex][]>;
// data/senses/{bucket(exactLemma)}.json = Record<exactLemma,Record<OpenLXXSense,[passageId,zeroBasedTokenIndex][]>>.

// data/lemma-directory.json = [normalizedKey,displayLemma,tokenCount][];
// data/lexicon/{bucket(strongKey)}.json = Record<string,LexicalEntry[]>;
// data/overview.json = {source:bookId,target:bookId,count:number}[];
// data/resolve/{bucket(osisReference)}.json = Record<string,string[]>; e.g. Rev.1.7 -> ['sbl:REV.1.7'].
// normalizeGreek = NFD, remove combining marks, lowercase, replace final sigma with sigma.
// bucket = FNV-1a over UTF-8 bytes, unsigned 32-bit, modulo 128, decimal filename.
// book IDs: lxx:<upstream book id> and sbl:<Macula uppercase book code>.
// Every source is attributed; unknown mappings remain unresolved, never positional guesses.
