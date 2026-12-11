import type { LiteraryKind } from './types';

/** All files are relative to the static data root (the directory containing universe.json).
 * Indices refer to zero-based positions in nodes. Passage indices precede lemma indices.
 * Binary files have no header. Buffer lengths follow directly from stats.
 * Book centers are spread across a sphere in corpus order. Passages cluster near
 * their books. Lemma positions use the mean of all distinct linked passage positions
 * plus a deterministic offset of at most 15 units. Distance does not measure meaning.
 */
export interface UniverseNode {
  id: string;
  label: string;
  kind: 'passage'|'lemma';
  book?: string;
  testament?: 'OT'|'NT';
  extra?: boolean;
}
export interface UniverseBook {
  id: string;
  name: string;
  testament: 'OT'|'NT';
  extra: boolean;
  position: [number, number, number];
}
export interface Universe {
  version: 1;
  dataset: string;
  nodes: UniverseNode[];
  books: UniverseBook[];
  stats: {
    nodes: number;
    passages: number;
    lemmas: number;
    crossReferences: number;
    lexical: number;
    literaryReferences?: number;
    edges: number;
  };
  /** Each entry represents one attributed assertion, directed from the NT use to the OT source. */
  literaryReferences?: {source:number;target:number;kind:LiteraryKind;id:string}[];
  /** float32LE [x,y,z] for each node */
  positionsFile: string;
  /** uint32LE [fromPassageIndex,toPassageIndex] per mapped OpenBible record, including parallel records.
   * Grouped by origin index, in the same order as its original outgoing reference shard rows. */
  crossReferencesFile: string;
  /** uint32LE [passageIndex,lemmaIndex] per distinct passage/lemma spelling pair. */
  lexicalFile: string;
}
