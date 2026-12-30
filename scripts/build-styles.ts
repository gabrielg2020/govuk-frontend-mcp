import { writeFileSync } from 'fs';
import { join } from 'path';
import { fetchPages, fetchSources, restoreContent } from './guidance-content.js';

const DEFAULT_BRANCH = 'main';
const BRANCH_PATTERN = /^[A-Za-z0-9._/-]+$/;

function parseBranchArg(): string {
  const raw = (process.argv[2] ?? '').trim();
  if (!raw) return DEFAULT_BRANCH;
  if (!BRANCH_PATTERN.test(raw)) {
    throw new Error(`Invalid branch name "${raw}": only letters, digits, dots, underscores, slashes and hyphens are allowed.`);
  }
  return raw;
}

const BRANCH = parseBranchArg();
const GITHUB_API_BASE = 'https://api.github.com/repos/alphagov/govuk-design-system';
const STYLES_PATH = 'src/styles';

const headers: Record<string, string> = {
  'User-Agent': 'govuk-frontend-mcp',
  Accept: 'application/vnd.github.v3+json',
};

type DirectoryEntry = {
  name: string;
  type: string;
};

type StyleFrontmatter = {
  title?: string;
  description?: string;
  section?: string;
  theme?: string;
  order?: number;
};

type Style = {
  title: string;
  description: string;
  theme?: string;
  order?: number;
  content: string;
};

function parseFrontmatter(raw: string): { frontmatter: StyleFrontmatter; body: string } {
  const parts = raw.split('---');
  if (parts.length < 3) {
    return { frontmatter: {}, body: raw };
  }

  const frontmatter: StyleFrontmatter = {};
  const lines = parts[1].trim().split('\n');
  for (const line of lines) {
    const colonIndex = line.indexOf(':');
    if (colonIndex === -1) continue;
    const key = line.slice(0, colonIndex).trim();
    const value = line.slice(colonIndex + 1).trim();
    if (!value) continue;
    if (key === 'title') frontmatter.title = value;
    else if (key === 'description') frontmatter.description = value;
    else if (key === 'theme') frontmatter.theme = value;
    else if (key === 'section') frontmatter.section = value;
    else if (key === 'order') frontmatter.order = parseInt(value, 10);
  }

  const body = parts.slice(2).join('---').trim();
  return { frontmatter, body };
}

function cleanMarkdown(body: string): string {
  // Keep the contents of {% raw %} blocks as they are: these are code samples
  return body
    .split(/\{%-?\s*raw\s*-?%\}\n?([\s\S]*?)\{%-?\s*endraw\s*-?%\}\n?/)
    .map((part, index) => index % 2 === 1 ? part : cleanNunjucks(part))
    .join('')
    .trim();
}

function cleanNunjucks(source: string): string {
  // 1. Remove {% from ... %} import lines
  let cleaned = source.replace(/^\{%-?\s*from\s+.*-?%\}\s*\n?/gm, '');

  // 3. Extract text from simple Nunjucks component calls like {{ govukInsetText({ text: "..." }) }}
  cleaned = cleaned.replace(
    /\{\{\s*govukInsetText\(\s*\{[\s\S]*?text\s*:\s*"([^"]*)"[\s\S]*?\}\s*\)\s*\}\}/g,
    (_match, text: string) => `> ${text}`
  );

  // 3b. Convert {% call govukInsetText() %} blocks into blockquotes
  cleaned = cleaned.replace(
    /^\{%-?\s*call\s+govukInsetText\(\)\s*-?%\}\s*([\s\S]*?)\s*\{%-?\s*endcall\s*-?%\}/gm,
    (_match, text: string) => text.replace(/^/gm, '> ')
  );

  // 3c. Convert page template option groups and options into headings
  cleaned = cleaned.replace(
    /^\{%-?\s*call\(options\)\s*nunjucksOptions\("([^"]*)"\)\s*-?%\}\n?/gm,
    (_match, title: string) => `#### ${title}\n\n`
  );
  cleaned = cleaned.replace(
    /^\{%-?\s*call\s+addNunjucksOption\(options, '(\w+)', '(\w+)'\)\s*-?%\}\n?/gm,
    (_match, name: string, type: string) => `##### \`${name}\` (${type})\n\n`
  );
  cleaned = cleaned.replace(/^\{%-?\s*endcall\s*-?%\}\n?/gm, '');

  // 5. Strip {% set variableName %}...{% endset %} blocks (multiline)
  cleaned = cleaned.replace(/\{%-?\s*set\s+\w+\s*-?%\}[\s\S]*?\{%-?\s*endset\s*-?%\}\s*\n?/g, '');

  // 6. Strip {{ govukDetails(...) }} macro calls
  cleaned = cleaned.replace(
    /\{\{\s*govukDetails\([\s\S]*?\)\s*\}\}/g,
    '[Details: see Design System]'
  );

  // 7b. Strip HTML comments
  cleaned = cleaned.replace(/<!--[\s\S]*?-->\s*\n?/g, '');

  // 8. Strip any remaining {{ ... }} Nunjucks expressions
  cleaned = cleaned.replace(/\{\{[\s\S]*?\}\}/g, '');

  // 8b. Strip any remaining {% ... %} Nunjucks block tags
  cleaned = cleaned.replace(/^\{%-?[\s\S]*?-?%\}\s*\n?/gm, '');

  // 9. Clean up excessive blank lines (3+ newlines to 2)
  cleaned = cleaned.replace(/\n{3,}/g, '\n\n');

  return cleaned;
}

async function fetchCommit(): Promise<string> {
  const response = await fetch(`${GITHUB_API_BASE}/commits/${BRANCH}`, {
    headers: { ...headers, Accept: 'application/vnd.github.sha' },
  });
  if (!response.ok) {
    throw new Error(`Failed to resolve branch "${BRANCH}": HTTP ${response.status} ${response.statusText}`);
  }
  return (await response.text()).trim();
}

async function fetchDirectoryListing(commit: string): Promise<DirectoryEntry[]> {
  const url = `${GITHUB_API_BASE}/contents/${STYLES_PATH}?ref=${commit}`;
  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`Failed to fetch styles from branch "${BRANCH}": HTTP ${response.status} ${response.statusText}`);
  }
  const entries = (await response.json()) as DirectoryEntry[];
  return entries.filter(entry => entry.type === 'dir');
}

async function main(): Promise<void> {
  let commit: string;
  let directories: DirectoryEntry[];
  try {
    commit = await fetchCommit();
    directories = await fetchDirectoryListing(commit);
  } catch (error) {
    console.error('Error: Could not fetch styles commit or directory listing.', error);
    process.exit(1);
  }

  const styles: Record<string, Style> = {};
  const skipped: string[] = [];

  const results = await fetchPages(commit, directories.map(dir => `${STYLES_PATH}/${dir.name}/index.md`));
  const pages = results.flatMap((result, index) => {
    const { name } = directories[index];
    if (result.status === 'fulfilled') return [{ name, ...parseFrontmatter(result.value) }];

    console.warn(`Warning: Skipping style "${name}":`, result.reason);
    skipped.push(name);
    return [];
  });
  const sources = await fetchSources(commit, pages.map(({ body }) => body));

  for (const { name, frontmatter, body } of pages) {
    const style: Style = {
      title: frontmatter.title ?? name,
      description: frontmatter.description ?? '',
      content: restoreContent(body, sources, cleanMarkdown),
    };
    if (frontmatter.theme) {
      style.theme = frontmatter.theme;
    }
    if (frontmatter.order !== undefined && !isNaN(frontmatter.order)) {
      style.order = frontmatter.order;
    }

    styles[name] = style;
  }

  if (skipped.length > 0) {
    console.log(`Skipped ${skipped.length} styles: ${skipped.join(', ')}`);
  }

  const output = { version: BRANCH, branch: BRANCH, commit, styles };

  try {
    const outputPath = join(process.cwd(), 'src/data/styles.json');
    writeFileSync(outputPath, JSON.stringify(output, null, 2));
    console.log(`✓ Built ${Object.keys(styles).length} styles from govuk-design-system ${BRANCH} (${commit})`);
  } catch (error) {
    console.error('Error writing styles.json:', error);
    process.exit(1);
  }
}

main().catch((error: unknown) => {
  console.error('Error: Could not build styles.', error);
  process.exit(1);
});
