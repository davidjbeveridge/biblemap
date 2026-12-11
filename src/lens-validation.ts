import type { Filters, Lens } from './types';

export const MAX_LENS_BYTES = 64 * 1024;
export const MAX_EXPANDED = 24;

function invalid(field: string): never {
  throw new Error(`Invalid lens field “${field}”.`);
}

function record(value: unknown, fields: readonly string[], label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(label);
  const proto = Object.getPrototypeOf(value);
  if (proto !== null && proto !== Object.prototype) invalid(label);
  if (Object.keys(value).length !== fields.length || fields.some(key => !Object.hasOwn(value, key))) invalid(label);
  return value as Record<string, unknown>;
}

function text(value: unknown, label: string, max: number, required = false): string {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())
      || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value)) invalid(label);
  return value;
}

// IDs stay data. Restrict their grammar before any value reaches shard selection.
const passageId = /^(?:lxx:[a-z0-9-]+|sbl:[A-Z0-9]+)\.[1-9]\d{0,2}\.\d{1,3}[a-z]{0,3}(?:[-,]\d{1,3}[a-z]{0,3})*$/u;
const lemmaId = /^lemma:(?=[^\r\n]*\p{Script=Greek})[\p{Script=Greek}i ()ʹ]+$/u;
function nodeId(value: unknown, label: string, allowOverview = false): string {
  const id = text(value, label, 120, true);
  if (allowOverview && id === 'overview') return id;
  if (id.trim() !== id || (!passageId.test(id) && !lemmaId.test(id))) invalid(label);
  return id;
}

function choice<T extends string>(value: unknown, allowed: readonly T[], label: string): T {
  if (!allowed.includes(value as T)) invalid(label);
  return value as T;
}

/** Validate already parsed JSON or an IndexedDB record and return independent state. */
export function parseLens(raw: unknown, dataset: string): Lens {
  const row = record(raw, ['version','dataset','name','question','assumptions','filters','seed','expanded'], 'document');
  if (row.version !== 1) throw new Error('This lens version is unsupported.');
  if (typeof row.dataset !== 'string' || row.dataset !== dataset) throw new Error('This lens belongs to a different dataset.');
  const filter = record(row.filters, ['testament','relations','limit','extras'], 'filters');
  if (typeof filter.limit !== 'number' || !Number.isInteger(filter.limit) || filter.limit < 1 || filter.limit > 80) invalid('limit');
  if (typeof filter.extras !== 'boolean') invalid('extras');
  const filters: Filters = {
    testament: choice(filter.testament, ['all','OT','NT'], 'testament'),
    relations: choice(filter.relations, ['all','cross_reference','lexical','literary','quotation','allusion','echo'], 'relations'),
    limit: filter.limit, extras: filter.extras
  };
  if (!Array.isArray(row.expanded) || row.expanded.length > MAX_EXPANDED) invalid('expanded');
  const expanded = Array.from(row.expanded, item => nodeId(item, 'expanded'));
  if (new Set(expanded).size !== expanded.length) invalid('expanded');
  return {version: 1, dataset, name: text(row.name, 'name', 120, true), question: text(row.question, 'question', 4096),
    assumptions: text(row.assumptions, 'assumptions', 4096), filters, seed: nodeId(row.seed, 'seed', true), expanded};
}
