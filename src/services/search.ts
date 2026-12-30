import { stripCode } from '../utils/markdown.js';
import { getComponentData, getComponentGuidance, getPatternData, getStyleData } from '../utils/tool-helpers.js';
import type { ComponentOption } from '../utils/tool-helpers.js';

export type EntryType = 'component' | 'pattern' | 'style';

export type SearchResult = {
  type: EntryType;
  name: string;
  description: string;
};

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

type GuidanceEntry = {
  title: string;
  description: string;
  content: string;
};

const MAX_RESULTS = 5;
const MAX_DESCRIPTION_LENGTH = 200;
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

function summarise(content: string): string {
  const firstLine = content.split('\n')[0].replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
  return firstLine.length > MAX_DESCRIPTION_LENGTH
    ? `${firstLine.slice(0, MAX_DESCRIPTION_LENGTH).trimEnd()}…`
    : firstLine;
}

function createEntry(
  type: EntryType,
  name: string,
  titles: string[],
  description: string,
  body: string,
  aliases = ''
): SearchEntry {
  return {
    type,
    name,
    description,
    labels: [name, ...titles].map(toWords),
    descriptionWords: toWords(`${description} ${aliases}`),
    bodyWords: toWords(body)
  };
}

function createComponentEntry(name: string, macroName: string, options: ComponentOption[]): SearchEntry {
  const guidance = getComponentGuidance(name);
  if (!guidance) {
    return createEntry(
      'component',
      name,
      [macroName],
      `GOV.UK Frontend component (${macroName} Nunjucks macro)`,
      flattenOptions(options)
    );
  }

  const { title, description, content, aliases } = guidance;
  return createEntry(
    'component',
    name,
    [macroName, title],
    description || summarise(content),
    `${stripCode(content)} ${flattenOptions(options)}`,
    aliases
  );
}

function createGuidanceEntries(
  type: EntryType,
  entries: Record<string, GuidanceEntry>
): SearchEntry[] {
  return Object.entries(entries).map(([name, { title, description, content }]) =>
    createEntry(type, name, [title], description || summarise(content), stripCode(content))
  );
}

function createEntries(): SearchEntry[] {
  const components: Record<string, { macroName: string; options: ComponentOption[] }> =
    getComponentData().components;

  return [
    ...Object.entries(components).map(([name, { macroName, options }]) =>
      createComponentEntry(name, macroName, options)
    ),
    ...createGuidanceEntries('pattern', getPatternData().patterns),
    ...createGuidanceEntries('style', getStyleData().styles)
  ];
}

const ENTRIES = createEntries();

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
