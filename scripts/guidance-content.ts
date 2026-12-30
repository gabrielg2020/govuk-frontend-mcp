import { z } from 'zod';

export type Sources = ReadonlyMap<string, string>;

type Colour = z.infer<typeof colourSchema>;

const RAW_BASE = 'https://raw.githubusercontent.com/alphagov/govuk-design-system';
const SITE_BASE = 'https://design-system.service.gov.uk';
const COLOURS_PATH = 'data/colours.json';
const MAX_CONCURRENT_FETCHES = 8;
const MAX_EXAMPLE_LENGTH = 6000;
const MAX_INLINE_LENGTH = 100;

// Code samples match first so that macros inside them are left alone
const RESTORABLE_PATTERN = new RegExp([
  /^```[\s\S]*?^```/,
  /\{\{-?\s*(?<macro>example|govukTable|colourTable)\((?<args>[\s\S]*?)\)\s*-?\}\}/,
  /^\{%-?\s*include\s+["'](?<partial>[^"']+)["']\s*-?%\}/,
  /(?<table><table[\s\S]*?<\/table>)/
].map(({ source }) => source).join('|'), 'gm');

const exampleSchema = z.object({
  group: z.string(),
  item: z.string(),
  example: z.string(),
  customCode: z.boolean().default(false),
  html: z.boolean().default(false),
  nunjucks: z.boolean().default(false)
});

const cellSchema = z.union([
  z.object({ text: z.string() }),
  z.object({ html: z.string() })
]);

const tableSchema = z.object({
  caption: z.string().optional(),
  head: z.array(cellSchema),
  rows: z.array(z.array(cellSchema))
});

const colourTableSchema = z.object({
  colourSet: z.string().regex(/^colours\.\w+$/),
  hiddenGroups: z.array(z.string()).default([])
});

const colourSchema = z.object({
  name: z.string(),
  colour: z.string(),
  notes: z.string().default(''),
  hidden: z.boolean().default(false)
});

const coloursSchema = z.record(z.string(), z.record(z.string(), z.array(colourSchema)));

export async function mapWithLimit<Item, Result>(
  items: Item[],
  limit: number,
  task: (item: Item) => Promise<Result>
): Promise<Result[]> {
  const results: Result[] = new Array<Result>(items.length);
  let nextIndex = 0;

  async function work(): Promise<void> {
    while (nextIndex < items.length) {
      const index = nextIndex++;
      results[index] = await task(items[index]);
    }
  }

  await Promise.all(Array.from({ length: limit }, work));
  return results;
}

async function fetchSource(commit: string, path: string): Promise<string> {
  const response = await fetch(`${RAW_BASE}/${commit}/${path}`);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ${response.statusText}`.trim());
  }
  const content = await response.text();
  if (!content.trim()) throw new Error('file is empty');
  return content;
}

export async function fetchFiles(commit: string, paths: string[]): Promise<string[]> {
  const failures: string[] = [];
  const contents = await mapWithLimit(paths, MAX_CONCURRENT_FETCHES, async path => {
    try {
      return await fetchSource(commit, path);
    } catch (error) {
      failures.push(`- ${path}: ${error instanceof Error ? error.message : String(error)}`);
      return '';
    }
  });

  if (failures.length > 0) {
    throw new Error(`${failures.length} of ${paths.length} files could not be fetched at ${commit}:\n${failures.sort().join('\n')}`);
  }
  return contents;
}

export function assertComplete(kind: string, guidance: Record<string, { title: string; content: string }>): void {
  const entries = Object.entries(guidance);
  if (entries.length === 0) throw new Error(`No ${kind} found`);

  const incomplete = entries.filter(([, { title, content }]) => !title || !content.trim()).map(([name]) => name);
  if (incomplete.length > 0) throw new Error(`Missing title or content in ${kind}: ${incomplete.join(', ')}`);
}

export async function fetchSources(commit: string, pages: string[]): Promise<Sources> {
  const paths = [...new Set(pages.flatMap(listSourcePaths))];
  const contents = await fetchFiles(commit, paths);
  return new Map(paths.map((path, index) => [path, contents[index]]));
}

function getSource(sources: Sources, path: string): string {
  const source = sources.get(path);
  if (source === undefined) throw new Error(`Missing design system source: ${path}`);
  return source;
}

// Turns a Nunjucks object literal into JSON. Variable references become strings
export function parseMacroArgs(args: string): unknown {
  const json = args.replace(
    /(["'])((?:\\[\s\S]|(?!\1)[^\\])*)\1|[A-Za-z_][\w.]*|,(?=\s*[}\]])/g,
    (token: string, quote: string | undefined, body: string) => {
      if (quote) return JSON.stringify(body.replace(/\\([\s\S])/g, (_match, char: string) => char === 'n' ? '\n' : char));
      if (token === ',') return '';
      return ['true', 'false', 'null'].includes(token) ? token : JSON.stringify(token);
    }
  );
  return JSON.parse(json);
}

function getExamplePath({ group, item, example, customCode }: z.infer<typeof exampleSchema>): string {
  return `src/${group}/${item}/${example}/${customCode ? 'code' : 'index'}.njk`;
}

function getPartialPath(partial: string): string {
  return `views/partials/${partial}`;
}

export function listSourcePaths(page: string): string[] {
  return [...page.matchAll(RESTORABLE_PATTERN)].flatMap(({ groups }) => {
    if (groups?.partial) return [getPartialPath(groups.partial)];
    if (groups?.macro === 'colourTable') return [COLOURS_PATH];
    if (groups?.macro === 'example') return [getExamplePath(exampleSchema.parse(parseMacroArgs(groups.args)))];
    return [];
  });
}

function htmlToMarkdown(html: string): string {
  return html
    .replace(/<\/p>\s*<p[^>]*>/g, '\n\n')
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/g, '`$1`')
    .replace(/<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g, '[$2]($1)')
    .replace(/<[^>]+>/g, '')
    .trim();
}

function formatTable(head: string[], rows: string[][], caption = ''): string {
  const formatRow = (cells: string[]): string =>
    `| ${cells.map(cell => cell.replace(/\s+/g, ' ').replace(/\|/g, '\\|')).join(' | ')} |`;
  const table = [formatRow(head), formatRow(head.map(() => '---')), ...rows.map(formatRow)].join('\n');
  return caption ? `**${caption}**\n\n${table}` : table;
}

export function renderHtmlTable(html: string): string {
  const [head, ...rows] = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(([, row]) =>
    [...row.matchAll(/<(t[hd])\b[^>]*>([\s\S]*?)<\/\1>/g)].map(([, , cell]) => htmlToMarkdown(cell))
  );
  const caption = html.match(/<caption[^>]*>([\s\S]*?)<\/caption>/)?.[1] ?? '';
  if (!head || rows.length === 0 || rows.some(row => row.length !== head.length)) {
    throw new Error(`Unsupported HTML table: ${html.slice(0, 200)}`);
  }
  return formatTable(head, rows, htmlToMarkdown(caption));
}

function renderMacroTable(args: string): string {
  const { caption, head, rows } = tableSchema.parse(parseMacroArgs(args));
  const formatCell = (cell: z.infer<typeof cellSchema>): string =>
    'html' in cell ? htmlToMarkdown(cell.html) : cell.text;
  return formatTable(head.map(formatCell), rows.map(row => row.map(formatCell)), caption);
}

export function renderColourTable(args: string, coloursJson: string): string {
  const { colourSet, hiddenGroups } = colourTableSchema.parse(parseMacroArgs(args));
  const groups = coloursSchema.parse(JSON.parse(coloursJson))[colourSet.replace('colours.', '')];
  if (!groups) throw new Error(`Unknown colour set: ${colourSet}`);

  const colours: [group: string, colour: Colour][] = Object.entries(groups)
    .filter(([group]) => !hiddenGroups.includes(group))
    .flatMap(([group, entries]) => entries
      .filter(({ hidden }) => !hidden)
      .map((colour): [string, Colour] => [group, colour]));
  const hasNotes = colours.some(([, { notes }]) => notes);

  return formatTable(
    ['Group', 'Name', 'Colour', ...(hasNotes ? ['Notes'] : [])],
    colours.map(([group, { name, colour, notes }]) =>
      [group, `\`${name}\``, `\`${colour}\``, ...(hasNotes ? [notes] : [])])
  );
}

function renderPartial(partial: string, source: string): string {
  const args = source.match(/\{\{-?\s*govukInsetText\(([\s\S]*?)\)\s*-?\}\}/)?.[1];
  if (!args) throw new Error(`Unsupported partial: ${partial}`);
  const { html } = z.object({ html: z.string() }).parse(parseMacroArgs(args));
  return htmlToMarkdown(html).replace(/^/gm, '> ');
}

// Puts objects that only hold simple values on one line, which is much shorter and still valid
function compactObjects(code: string): string {
  return code.replace(
    /\{\n((?:[ \t]*(?:[\w-]+|"[\w-]+"): [^{}[\]\n]*[^{}[\]\n;]\n)+)[ \t]*\}/g,
    (match: string, body: string) => {
      const inline = `{ ${body.trim().split(/\n\s*/).join(' ')} }`;
      return inline.length <= MAX_INLINE_LENGTH ? inline : match;
    }
  );
}

export function parseExample(source: string): { title: string; code: string } {
  const frontmatter = source.match(/^---\n([\s\S]*?)\n---\n/);
  const title = frontmatter?.[1].match(/^title:\s*(.+)$/m)?.[1].trim().replace(/^(["'])(.*)\1$/, '$2') ?? '';
  const code = source
    .slice(frontmatter?.[0].length ?? 0)
    // These layouts only exist in the design system website
    .replace(/\{%-?\s*extends\s+"(?!govuk\/)[^"]*"\s*-?%\}\s*/, '')
    .trim();
  return { title, code: compactObjects(code) };
}

function renderExample(args: string, sources: Sources, shownPaths: Set<string>): string {
  const params = exampleSchema.parse(parseMacroArgs(args));
  const path = getExamplePath(params);
  const { title, code } = parseExample(getSource(sources, path));
  const url = `${SITE_BASE}/${params.group}/${params.item}/${params.example}/`;

  if (!params.html && !params.nunjucks) return `[Visual example without code: ${title}, ${url}]`;
  if (code.length > MAX_EXAMPLE_LENGTH) return `[Example too long to include: ${title}, ${url}]`;
  if (shownPaths.has(path)) return `[Same example as above: ${title}]`;

  shownPaths.add(path);
  return `\`\`\`${/\{[{%]/.test(code) ? 'njk' : 'html'}\n${code}\n\`\`\``;
}

export function restoreContent(page: string, sources: Sources, clean: (page: string) => string): string {
  const blocks: string[] = [];
  const shownPaths = new Set<string>();

  function renderMacro(name: string, args: string): string {
    if (name === 'example') return renderExample(args, sources, shownPaths);
    if (name === 'colourTable') return renderColourTable(args, getSource(sources, COLOURS_PATH));
    return renderMacroTable(args);
  }

  // Cleaning strips Nunjucks, so restored blocks are held back until it has finished
  let marked = '';
  let position = 0;
  for (const match of page.matchAll(RESTORABLE_PATTERN)) {
    const { macro, args, partial, table } = match.groups ?? {};
    if (!macro && !partial && !table) continue;

    if (macro) blocks.push(renderMacro(macro, args));
    else if (partial) blocks.push(renderPartial(partial, getSource(sources, getPartialPath(partial))));
    else blocks.push(renderHtmlTable(table));

    marked += `${page.slice(position, match.index)}@@RESTORED-${blocks.length - 1}@@`;
    position = match.index + match[0].length;
  }

  return clean(marked + page.slice(position))
    .split(/\n*@@RESTORED-(\d+)@@\n*/)
    .map((part, index) => index % 2 === 1 ? blocks[Number(part)] : part)
    .filter(Boolean)
    .join('\n\n');
}
