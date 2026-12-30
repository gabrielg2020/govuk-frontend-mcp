import { stripCode } from '../utils/markdown.js';
import { getComponentData, getComponentGuidance, getPatternData, getStyleData } from '../utils/tool-helpers.js';
import type { ComponentOption } from '../utils/tool-helpers.js';
import { getEntrySummaries } from './catalogue.js';
import type { EntrySummary, EntryType } from './catalogue.js';
import { SYNONYMS } from './synonyms.js';

export type SearchResult = Omit<EntrySummary, 'title'>;

type SearchEntry = SearchResult & {
  labels: string[][];
  aliases: string[][];
  isRetired: boolean;
  descriptionWords: string[];
  bodyWords: string[];
};

type GuidancePage = { content: string; theme?: string };

type Score = {
  isDemoted: boolean;
  label: number;
  description: number;
  body: number;
  occurrences: number;
};

const MAX_RESULTS = 5;
const MIN_PREFIX_LENGTH = 3;
const EXACT_LABEL_BONUS = 2;
// Smaller than the coverage of any partly matched label, so labels win when they match as many terms
const ALIAS_BONUS = 0.1;

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'can', 'do', 'does', 'for', 'from', 'how', 'i',
  'in', 'is', 'it', 'me', 'my', 'of', 'on', 'or', 'should', 'that', 'the', 'their', 'there', 'this',
  'to', 'we', 'what', 'when', 'which', 'with', 'you', 'your',
  'gov', 'uk', 'govuk'
]);

function singularise(word: string): string {
  if (/(ss|sh|ch|x)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && /[^s]s$/.test(word)) return word.slice(0, -1);
  return word;
}

function toWords(text: string): string[] {
  return text
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/color/g, 'colour')
    .split(/[^a-z0-9]+/)
    .filter(word => word && !STOP_WORDS.has(word))
    .map(singularise);
}

function flattenOptions(options: ComponentOption[]): string {
  return options
    .map(option => `${option.name} ${option.description} ${flattenOptions(option.params ?? [])}`)
    .join(' ');
}

// Upstream leaves retired pages, which only point to their replacements, out of its themed navigation
function isRetired({ theme }: GuidancePage): boolean {
  return !theme;
}

const RETIRED_PATTERNS = Object.values(getPatternData().patterns).filter(isRetired);

function getAliases(type: EntryType, name: string, upstreamAliases: string): string[] {
  const formerTitles = RETIRED_PATTERNS
    .filter(({ content }) => content.includes(`](/${type}s/${name}/)`))
    .map(({ title }) => title);
  return [...upstreamAliases.split(','), ...formerTitles, ...(SYNONYMS[`${type}/${name}`] ?? [])];
}

function createEntry(
  { type, name, title, description }: EntrySummary,
  body: string,
  { macroName = '', aliases = '', retired = false }: { macroName?: string; aliases?: string; retired?: boolean } = {}
): SearchEntry {
  return {
    type,
    name,
    description,
    labels: [name, title, macroName].filter(Boolean).map(toWords),
    aliases: getAliases(type, name, aliases).map(toWords).filter(words => words.length > 0),
    isRetired: retired,
    descriptionWords: toWords(`${description} ${aliases}`),
    bodyWords: toWords(body)
  };
}

function createComponentEntries(): SearchEntry[] {
  const components: Record<string, { macroName: string; options: ComponentOption[] }> =
    getComponentData().components;

  return getEntrySummaries('component').map(summary => {
    const { macroName, options } = components[summary.name];
    const guidance = getComponentGuidance(summary.name);
    return createEntry(
      summary,
      `${stripCode(guidance?.content ?? '')} ${flattenOptions(options)}`,
      { macroName, aliases: guidance?.aliases }
    );
  });
}

function createGuidanceEntries(
  type: EntryType,
  pages: Record<string, GuidancePage>
): SearchEntry[] {
  return getEntrySummaries(type).map(summary => {
    const page = pages[summary.name];
    return createEntry(summary, stripCode(page.content), { retired: isRetired(page) });
  });
}

const ENTRIES: SearchEntry[] = [
  ...createComponentEntries(),
  ...createGuidanceEntries('pattern', getPatternData().patterns),
  ...createGuidanceEntries('style', getStyleData().styles)
];

// Ignores spacing, so "text area" finds "textarea"
function isSamePhrase(terms: string[], phrase: string[]): boolean {
  return terms.join('') === phrase.join('');
}

function scoreLabel(terms: string[], label: string[]): number {
  if (isSamePhrase(terms, label)) return terms.length + EXACT_LABEL_BONUS;

  let score = 0;
  for (const term of terms) {
    if (label.includes(term)) {
      score += 1;
    } else if (term.length >= MIN_PREFIX_LENGTH && label.some(word => word.startsWith(term))) {
      score += 0.5;
    }
  }

  const coverage = label.filter(word => terms.includes(word)).length / label.length;
  return score + coverage;
}

// Only whole aliases count, because single words such as "box" say little about the entry
function scoreAlias(terms: string[], alias: string[]): number {
  if (isSamePhrase(terms, alias)) return terms.length + ALIAS_BONUS;
  return alias.every(word => terms.includes(word)) ? alias.length + ALIAS_BONUS : 0;
}

function countPresent(terms: string[], words: string[]): number {
  return terms.filter(term => words.includes(term)).length;
}

function scoreEntry(terms: string[], entry: SearchEntry): Score {
  return {
    isDemoted: entry.isRetired && !entry.labels.some(label => isSamePhrase(terms, label)),
    label: Math.max(
      ...entry.labels.map(label => scoreLabel(terms, label)),
      ...entry.aliases.map(alias => scoreAlias(terms, alias))
    ),
    description: countPresent(terms, entry.descriptionWords),
    body: countPresent(terms, entry.bodyWords),
    occurrences: entry.bodyWords.filter(word => terms.includes(word)).length
  };
}

function compareScores(a: Score, b: Score): number {
  return Number(a.isDemoted) - Number(b.isDemoted)
    || b.label - a.label
    || b.description - a.description
    || b.body - a.body
    || b.occurrences - a.occurrences;
}

export function searchGovuk(query: string): SearchResult[] {
  const terms = [...new Set(toWords(query))];
  if (terms.length === 0) return [];

  return ENTRIES
    .map(entry => ({ entry, score: scoreEntry(terms, entry) }))
    .filter(({ score }) => score.label + score.description + score.body > 0)
    .sort((a, b) => compareScores(a.score, b.score))
    .slice(0, MAX_RESULTS)
    .map(({ entry: { type, name, description } }) => ({ type, name, description }));
}
