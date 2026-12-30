import { getComponentData, getComponentGuidance, getPatternData, getStyleData } from '../utils/tool-helpers.js';

export type EntryType = 'component' | 'pattern' | 'style';

export type EntrySummary = {
  type: EntryType;
  name: string;
  title: string;
  description: string;
};

type GuidancePage = {
  title: string;
  description: string;
  content: string;
};

const MAX_DESCRIPTION_LENGTH = 200;

function summarise(content: string): string {
  const firstLine = content.split('\n')[0].replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
  return firstLine.length > MAX_DESCRIPTION_LENGTH
    ? `${firstLine.slice(0, MAX_DESCRIPTION_LENGTH).trimEnd()}…`
    : firstLine;
}

function toTitle(name: string): string {
  const words = name.replace(/-/g, ' ');
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}

function summarisePage(
  type: EntryType,
  name: string,
  { title, description, content }: GuidancePage
): EntrySummary {
  return { type, name, title, description: description || summarise(content) };
}

function summariseComponent(name: string, macroName: string): EntrySummary {
  const guidance = getComponentGuidance(name);
  return guidance
    ? summarisePage('component', name, guidance)
    : {
      type: 'component',
      name,
      title: toTitle(name),
      description: `GOV.UK Frontend component (${macroName} Nunjucks macro)`
    };
}

function summarisePages(type: EntryType, pages: Record<string, GuidancePage>): EntrySummary[] {
  return Object.entries(pages).map(([name, page]) => summarisePage(type, name, page));
}

const SUMMARIES: Record<EntryType, EntrySummary[]> = {
  component: Object.entries(getComponentData().components)
    .map(([name, { macroName }]) => summariseComponent(name, macroName)),
  pattern: summarisePages('pattern', getPatternData().patterns),
  style: summarisePages('style', getStyleData().styles)
};

export function getEntrySummaries(type: EntryType): EntrySummary[] {
  return SUMMARIES[type];
}
