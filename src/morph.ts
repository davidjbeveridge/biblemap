export type GreekAspect = 'imperfective' | 'perfective' | 'stative' | 'prospective';

export interface DecodedMorph {
  raw: string;
  pos: string;
  posLabel: string;
  case?: string;
  number?: string;
  gender?: string;
  person?: string;
  tense?: string;
  aspect?: GreekAspect;
  voice?: string;
  mood?: string;
  degree?: string;
  indeclinable: boolean;
  plainSummary: string;
  tags: [string, string][];
  insights: string[];
}

const POS_LABELS: Record<string, string> = {
  N: 'Noun',
  V: 'Verb',
  A: 'Adjective',
  T: 'Definite article',
  P: 'Personal pronoun',
  R: 'Relative pronoun',
  D: 'Demonstrative pronoun',
  K: 'Correlative pronoun',
  I: 'Interrogative pronoun',
  X: 'Indefinite pronoun',
  Q: 'Correlative / interrogative pronoun',
  F: 'Reflexive pronoun',
  S: 'Possessive pronoun',
  C: 'Reciprocal pronoun',
  ADV: 'Adverb',
  PREP: 'Preposition',
  CONJ: 'Conjunction',
  COND: 'Conditional particle',
  PRT: 'Particle',
  INJ: 'Interjection',
  HEB: 'Hebrew loanword',
  ARAM: 'Aramaic loanword',
};

const CASE_LABELS: Record<string, string> = {
  N: 'Nominative',
  G: 'Genitive',
  D: 'Dative',
  A: 'Accusative',
  V: 'Vocative',
};

const CASE_HINTS: Record<string, string> = {
  Nominative: 'Nominative usually marks the grammatical subject or predicate noun ("who/what does or is").',
  Genitive: 'Genitive commonly signals possession, source, description, or relationship ("of / from").',
  Dative: 'Dative commonly signals indirect recipient ("to / for"), means/instrument ("by / with"), or sphere ("in").',
  Accusative: 'Accusative commonly marks the direct object receiving the action, or extent/direction.',
  Vocative: 'Vocative marks direct address ("O Lord", "brothers").',
};

const NUMBER_LABELS: Record<string, string> = { S: 'Singular', P: 'Plural' };
const GENDER_LABELS: Record<string, string> = { M: 'Masculine', F: 'Feminine', N: 'Neuter' };
const PERSON_LABELS: Record<string, string> = { '1': '1st person (I / we)', '2': '2nd person (you)', '3': '3rd person (he / she / it / they)' };

const TENSE_INFO: Record<string, { label: string; aspect?: GreekAspect }> = {
  P: { label: 'Present', aspect: 'imperfective' },
  I: { label: 'Imperfect', aspect: 'imperfective' },
  F: { label: 'Future', aspect: 'prospective' },
  A: { label: 'Aorist', aspect: 'perfective' },
  R: { label: 'Perfect', aspect: 'stative' },
  L: { label: 'Pluperfect', aspect: 'stative' },
  X: { label: 'No tense' },
};

const VOICE_LABELS: Record<string, string> = {
  A: 'Active',
  M: 'Middle',
  P: 'Passive',
  E: 'Middle or passive',
  D: 'Middle deponent',
  O: 'Passive deponent',
  N: 'Middle/passive deponent',
  Q: 'Impersonal active',
};

const MOOD_LABELS: Record<string, string> = {
  I: 'Indicative (statement)',
  S: 'Subjunctive (contingency / purpose)',
  O: 'Optative (wish / potential)',
  M: 'Imperative (command / entreaty)',
  N: 'Infinitive (verbal noun)',
  P: 'Participle (verbal adjective)',
  R: 'Imperative or indicative',
};

const DEGREE_LABELS: Record<string, string> = { C: 'Comparative', S: 'Superlative' };
const EXTRA_SUFFIX_NOTES: Record<string, string> = {
  N: 'Negative',
  I: 'Interrogative',
  K: 'Correlative',
  ATT: 'Attic spelling',
  C: 'Comparative / contracted',
  S: 'Superlative',
};

function addTag(tags: [string, string][], k: string, v: string | undefined) {
  if (v) tags.push([k, v]);
}

function buildInsights(d: Omit<DecodedMorph, 'plainSummary' | 'tags' | 'insights'>, secondAorist: boolean): string[] {
  const notes: string[] = [];
  if (d.pos === 'V') {
    if (d.mood?.startsWith('Imperative')) {
      const addr = d.number === 'Plural' ? 'Plural "you" addresses the whole group/community.'
        : d.number === 'Singular' ? 'Singular "you" addresses an individual.' : '';
      notes.push(`Imperative mood expresses a command, request, or exhortation. ${addr}`.trim());
    } else if (d.mood?.startsWith('Participle')) {
      notes.push('Participles blend verb action and adjective/adverb roles—often expressing who/what, or time, cause, means, or condition.');
    } else if (d.mood?.startsWith('Subjunctive')) {
      notes.push('Subjunctive expresses contingency, purpose ("so that"), exhortation ("let us"), or prohibition rather than settled assertion.');
    } else if (d.mood?.startsWith('Infinitive')) {
      notes.push('Infinitive functions as a verbal noun (e.g., complement, purpose, or result).');
    }

    if (d.aspect === 'imperfective') {
      notes.push(`${d.tense} portrays the action from the inside as ongoing, unfolding, or habitual.`);
    } else if (d.aspect === 'perfective') {
      notes.push(`${secondAorist ? '2nd Aorist' : 'Aorist'} views the action as a complete whole without focusing on duration (not automatically "once for all").`);
    } else if (d.aspect === 'stative') {
      notes.push(`${d.tense} highlights a completed action with an ongoing resultant state.`);
    }

    if (d.voice === 'Middle') {
      notes.push('Middle voice portrays the subject acting with personal involvement or self-interest.');
    } else if (d.voice === 'Passive') {
      notes.push('Passive voice means the subject receives the action.');
    } else if (d.voice?.includes('deponent')) {
      notes.push('Deponent verbs take middle/passive endings while functioning actively in meaning.');
    }
  } else {
    if (d.case && CASE_HINTS[d.case]) notes.push(CASE_HINTS[d.case]);
    if (d.pos === 'PREP') {
      notes.push('Greek prepositions change nuance depending on the grammatical case of their object (genitive, dative, or accusative).');
    }
    if (d.pos === 'T') {
      notes.push('Greek has no indefinite article ("a"); the definite article marks specificity or turns adjectives/participles into nouns.');
    }
    if (d.gender === 'Neuter' && d.number === 'Plural' && d.case === 'Nominative') {
      notes.push('In Greek grammar, a neuter plural subject regularly takes a singular verb.');
    }
  }
  return notes;
}

/** Decode Robinson morphology codes used in both Open LXX (Swete) and MACULA SBLGNT. */
export function decodeMorph(rawCode: string): DecodedMorph {
  const raw = rawCode.trim();
  if (!raw) {
    return {
      raw: '', pos: '', posLabel: 'Unparsed', indeclinable: false,
      plainSummary: 'No morphology tag supplied.', tags: [], insights: [],
    };
  }
  const parts = raw.split('-');
  const head = parts[0];
  const posLabel = POS_LABELS[head] ?? head;
  let c: string | undefined;
  let n: string | undefined;
  let g: string | undefined;
  let person: string | undefined;
  let tense: string | undefined;
  let aspect: GreekAspect | undefined;
  let voice: string | undefined;
  let mood: string | undefined;
  let degree: string | undefined;
  let indeclinable = false;
  let secondForm = false;

  if (head === 'PREP' || head === 'CONJ' || head === 'COND' || head === 'PRT' || head === 'ADV' || head === 'INJ' || head === 'HEB' || head === 'ARAM') {
    indeclinable = true;
    const suf = parts[1];
    if (suf && (suf === 'C' || suf === 'S')) degree = DEGREE_LABELS[suf];
    else if (suf && EXTRA_SUFFIX_NOTES[suf]) degree = EXTRA_SUFFIX_NOTES[suf];
  } else if (head === 'V' && parts.length >= 2) {
    let tvm = parts[1];
    if (tvm.startsWith('2')) {
      secondForm = true;
      tvm = tvm.slice(1);
    }
    const ti = TENSE_INFO[tvm[0]];
    if (ti) { tense = ti.label; aspect = ti.aspect; }
    voice = VOICE_LABELS[tvm[1]];
    mood = MOOD_LABELS[tvm[2]];
    const slot = parts[2];
    if (slot && !EXTRA_SUFFIX_NOTES[slot]) {
      if (slot.length === 2 && PERSON_LABELS[slot[0]]) {
        person = PERSON_LABELS[slot[0]];
        n = NUMBER_LABELS[slot[1]];
      } else if (slot.length >= 3 && CASE_LABELS[slot[0]]) {
        c = CASE_LABELS[slot[0]];
        n = NUMBER_LABELS[slot[1]];
        g = GENDER_LABELS[slot[2]];
      }
    }
  } else if (parts.length >= 2) {
    const slot = parts[1];
    if (slot === 'PRI' || slot === 'NUI' || slot === 'LI') {
      indeclinable = true;
    } else if ((head === 'P' || head === 'F') && slot.length >= 3 && PERSON_LABELS[slot[0]]) {
      person = PERSON_LABELS[slot[0]];
      c = CASE_LABELS[slot[1]];
      n = NUMBER_LABELS[slot[2]];
      if (slot[3]) g = GENDER_LABELS[slot[3]];
    } else if (head === 'S' && slot.length >= 5 && PERSON_LABELS[slot[0]]) {
      person = `${PERSON_LABELS[slot[0]]} possessor`;
      c = CASE_LABELS[slot[2]];
      n = NUMBER_LABELS[slot[3]];
      g = GENDER_LABELS[slot[4]];
    } else if (slot.length >= 3 && CASE_LABELS[slot[0]]) {
      c = CASE_LABELS[slot[0]];
      n = NUMBER_LABELS[slot[1]];
      g = GENDER_LABELS[slot[2]];
    }
    const extra = parts[2];
    if (extra && (extra === 'C' || extra === 'S')) degree = DEGREE_LABELS[extra];
    else if (extra && EXTRA_SUFFIX_NOTES[extra]) degree = EXTRA_SUFFIX_NOTES[extra];
  }

  const tags: [string, string][] = [['Part of speech', posLabel]];
  addTag(tags, 'Mood', mood);
  addTag(tags, 'Tense', tense ? (aspect ? `${tense} (${aspect})` : tense) : undefined);
  addTag(tags, 'Voice', voice);
  addTag(tags, 'Person', person);
  addTag(tags, 'Case', c);
  addTag(tags, 'Number', n);
  addTag(tags, 'Gender', g);
  addTag(tags, 'Degree / form', degree);
  if (indeclinable && !degree) tags.push(['Inflection', 'Indeclinable']);

  const summaryParts = [posLabel];
  if (head === 'V') {
    if (mood) summaryParts.push(mood.replace(/ \(.*\)$/, ''));
    if (tense) summaryParts.push(aspect ? `${tense} (${aspect})` : tense);
    if (voice) summaryParts.push(voice);
    if (person && n) summaryParts.push(`${person.split(' ')[0]} ${n.toLowerCase()}`);
    if (c && n && g) summaryParts.push(`${c} ${n.toLowerCase()} ${g.toLowerCase()}`);
  } else {
    if (person) summaryParts.push(person.split(' ')[0]);
    if (c) summaryParts.push(c);
    if (n) summaryParts.push(n.toLowerCase());
    if (g) summaryParts.push(g.toLowerCase());
    if (degree) summaryParts.push(degree.toLowerCase());
    if (indeclinable && !degree) summaryParts.push('indeclinable');
  }

  const base = { raw, pos: head, posLabel, case: c, number: n, gender: g, person, tense, aspect, voice, mood, degree, indeclinable };
  return {
    ...base,
    plainSummary: summaryParts.join(' · '),
    tags,
    insights: buildInsights(base, secondForm),
  };
}
