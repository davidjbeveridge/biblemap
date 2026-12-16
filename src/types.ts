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
  stats: {
    passages: number; tokens: number; lemmas: number; crossReferences: number; literaryReferences?: number;
    sentences?: number; syntaxEdges?: number; wordFamilies?: number;
  };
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

export type SyntaxEdgeKind =
  | 'subject' | 'object' | 'object2' | 'indirect_object' | 'predicate' | 'copula'
  | 'adjunct' | 'auxiliary' | 'modifier' | 'prep_object' | 'coordinated_sibling' | 'apposition'
  | 'frame_a0' | 'frame_a1' | 'frame_a2' | 'frame_arg'
  | 'referent' | 'implicit_subject';

export interface SyntaxGroup {
  id: string; sentenceId: string; parentId: string;
  class?: string; role?: string; rule?: string; clauseType?: string; predication?: string;
  articular?: boolean; junction?: string; adjunctType?: string; headTokenId?: string;
  tokenIds: string[]; childGroupIds: string[];
}
export interface SyntaxToken {
  id: string; passageId: string; index: number; ref: string;
  text: string; after: string; lemma: string; morph: string;
  class: string; type?: string; role?: string;
  person?: string; number?: string; gender?: string; case?: string;
  tense?: string; voice?: string; mood?: string; degree?: string;
}
export interface SyntaxEdge {
  source: string; target: string; kind: SyntaxEdgeKind;
  sentenceId: string; subkind?: string; groupId?: string;
}
export interface SyntaxSentence {
  id: string; book: string; chapter: number;
  passageIds: string[]; greek: string; rootGroupId: string; tokenCount: number;
}
export interface ExternalSyntaxTarget {
  id: string; passageId: string; passageLabel: string; index: number; text: string; lemma: string;
}
export interface ChapterSyntax {
  book: string; chapter: number; source: 'macula-sblgnt';
  passageSentences: Record<string, string[]>;
  sentences: SyntaxSentence[];
  groups: Record<string, SyntaxGroup>;
  tokens: Record<string, SyntaxToken>;
  edges: SyntaxEdge[];
  externalTargets: Record<string, ExternalSyntaxTarget>;
}
export type PassageSyntaxResult =
  | {
      available: true; passageId: string; source: 'macula-sblgnt';
      sentences: SyntaxSentence[];
      groups: Record<string, SyntaxGroup>;
      tokens: Record<string, SyntaxToken>;
      edges: SyntaxEdge[];
      externalTargets: Record<string, ExternalSyntaxTarget>;
    }
  | { available: false; passageId: string; reason: string };

export interface WordFamily {
  lemma: string; key: string; sources: string[];
  roots?: string[]; prefixes?: string[]; suffixes?: string[];
  parents?: string[]; children?: string[]; cognates?: string[];
  notes?: string[]; see?: string[];
  citationForm?: string; morphcat?: string; morphGloss?: string;
  morphSplit?: string; etymology?: string; synonyms?: string[];
}
export interface WordFamilyLink { lemma: string; key: string; count: number }
export interface WordFamilyResult {
  available: boolean; lemma: string; key: string;
  family?: WordFamily;
  linkedCounts: Record<string, WordFamilyLink>;
  caution: string;
}

export type Query =
  | {type:'manifest'}
  | {type:'resolve';query:string}
  | {type:'passage';id:string}
  | {type:'chapter';id:string}
  | {type:'connections';id:string;filters:Filters;offset?:number;limit?:number}
  | {type:'graph';seed:string;filters:Filters;expanded?:string[]}
  | {type:'word';lemma:string;strong?:string;filters:Filters;offset?:number;sense?:string;source?:string}
  | {type:'syntax';id:string}
  | {type:'wordFamily';lemma:string}
  | {type:'search';query:string}
  | {type:'overview';filters:Filters};
export type Result = Manifest | Passage | Passage[] | Chapter | ConnectionPage | GraphResult | WordResult | PassageSyntaxResult | WordFamilyResult | {id:string;label:string;kind:'passage'|'lemma'}[];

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
