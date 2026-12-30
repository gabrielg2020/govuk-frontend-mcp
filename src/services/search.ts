import { stripCode } from '../utils/markdown.js';
import { getComponentData, getComponentGuidance, getPatternData, getStyleData } from '../utils/tool-helpers.js';
import type { ComponentOption } from '../utils/tool-helpers.js';
import { getEntrySummaries } from './catalogue.js';
import type { EntrySummary, EntryType } from './catalogue.js';

export type SearchResult = Omit<EntrySummary, 'title'>;

type SearchEntry = SearchResult & {
  labels: string[][];
  descriptionWords: string[];
  bodyWords: string[];
};

type Score = {
  label: number;
  description: number;
  body: number;
  occurrences: number;
};

const MAX_RESULTS = 5;
const MIN_PREFIX_LENGTH = 3;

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
    .split(/[^a-z0-9]+/)
    .filter(word => word && !STOP_WORDS.has(word))
    .map(singularise);
}

function flattenOptions(options: ComponentOption[]): string {
  return options
    .map(option => `${option.name} ${option.description} ${flattenOptions(option.params ?? [])}`)
    .join(' ');
}

function createEntry(
  { type, name, title, description }: EntrySummary,
  body: string,
  { macroName = '', aliases = '' }: { macroName?: string; aliases?: string } = {}
): SearchEntry {
  return {
    type,
    name,
    description,
    labels: [name, title, macroName].filter(Boolean).map(toWords),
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
  pages: Record<string, { content: string }>
): SearchEntry[] {
  return getEntrySummaries(type).map(summary =>
    createEntry(summary, stripCode(pages[summary.name].content))
  );
}

const ENTRIES: SearchEntry[] = [
  ...createComponentEntries(),
  ...createGuidanceEntries('pattern', getPatternData().patterns),
  ...createGuidanceEntries('style', getStyleData().styles)
];

function scoreLabel(terms: string[], label: string[]): number {
  // Ranks above any partial match, and lets "text area" find "textarea"
  if (terms.join('') === label.join('')) return terms.length + 2;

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

function countPresent(terms: string[], words: string[]): number {
  return terms.filter(term => words.includes(term)).length;
}

function scoreEntry(terms: string[], entry: SearchEntry): Score {
  return {
    label: Math.max(...entry.labels.map(label => scoreLabel(terms, label))),
    description: countPresent(terms, entry.descriptionWords),
    body: countPresent(terms, entry.bodyWords),
    occurrences: entry.bodyWords.filter(word => terms.includes(word)).length
  };
}

function compareScores(a: Score, b: Score): number {
  return b.label - a.label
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
