import { writeFileSync } from 'fs';
import { join } from 'path';

const DEFAULT_BRANCH = 'v5';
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
const GITHUB_RAW_BASE = 'https://raw.githubusercontent.com/alphagov/govuk-design-system';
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
  // 0. Convert {% raw %}...{% endraw %} blocks into fenced code blocks
  let cleaned = body.replace(
    /\{%-?\s*raw\s*-?%\}\s*\n?([\s\S]*?)\{%-?\s*endraw\s*-?%\}/g,
    (_match, inner: string) => `\`\`\`njk\n${inner.trim()}\n\`\`\``
  );

  // 1. Remove {% from ... %} import lines
  cleaned = cleaned.replace(/^\{%-?\s*from\s+.*-?%\}\s*\n?/gm, '');

  // 2. Replace {{ example({ ... }) }} calls with placeholders
  cleaned = cleaned.replace(
    /\{\{\s*example\(\s*\{([\s\S]*?)\}\s*\)\s*\}\}/g,
    (_match, inner: string) => {
      const itemMatch = inner.match(/item\s*:\s*"([^"]+)"/);
      const exampleMatch = inner.match(/example\s*:\s*"([^"]+)"/);
      const item = itemMatch?.[1] ?? 'unknown';
      const example = exampleMatch?.[1] ?? 'unknown';
      return `[Example: ${item}/${example}]`;
    }
  );

  // 3. Extract text from simple Nunjucks component calls like {{ govukInsetText({ text: "..." }) }}
  cleaned = cleaned.replace(
    /\{\{\s*govukInsetText\(\s*\{[\s\S]*?text\s*:\s*"([^"]*)"[\s\S]*?\}\s*\)\s*\}\}/g,
    (_match, text: string) => `> ${text}`
  );

  // 4. Strip {% include "..." %} lines
  cleaned = cleaned.replace(/^\{%-?\s*include\s+.*-?%\}\s*\n?/gm, '');

  // 5. Strip {% set variableName %}...{% endset %} blocks (multiline)
  cleaned = cleaned.replace(/\{%-?\s*set\s+\w+\s*-?%\}[\s\S]*?\{%-?\s*endset\s*-?%\}\s*\n?/g, '');

  // 6. Strip {{ govukTable(...) }} and {{ govukDetails(...) }} macro calls
  cleaned = cleaned.replace(
    /\{\{\s*govukTable\([\s\S]*?\)\s*\}\}/g,
    '[Table: see Design System]'
  );
  cleaned = cleaned.replace(
    /\{\{\s*govukDetails\([\s\S]*?\)\s*\}\}/g,
    '[Details: see Design System]'
  );

  // 7. Strip raw HTML tables
  cleaned = cleaned.replace(
    /<table[\s\S]*?<\/table>/gi,
    '[Table: refer to the GOV.UK Design System website for visual reference]'
  );

  // 8. Strip any remaining {{ ... }} Nunjucks expressions
  cleaned = cleaned.replace(/\{\{[\s\S]*?\}\}/g, '');

  // 8b. Strip any remaining {% ... %} Nunjucks block tags
  cleaned = cleaned.replace(/^\{%-?[\s\S]*?-?%\}\s*\n?/gm, '');

  // 9. Clean up excessive blank lines (3+ newlines to 2)
  cleaned = cleaned.replace(/\n{3,}/g, '\n\n');

  return cleaned.trim();
}

async function fetchDirectoryListing(): Promise<DirectoryEntry[]> {
  const url = `${GITHUB_API_BASE}/contents/${STYLES_PATH}?ref=${BRANCH}`;
  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`Failed to fetch styles from branch "${BRANCH}": HTTP ${response.status} ${response.statusText}`);
  }
  const entries = (await response.json()) as DirectoryEntry[];
  return entries.filter(entry => entry.type === 'dir');
}

async function fetchStyleMarkdown(name: string): Promise<string> {
  const url = `${GITHUB_RAW_BASE}/${BRANCH}/${STYLES_PATH}/${name}/index.md`;
  const response = await fetch(url, { headers: { 'User-Agent': 'govuk-frontend-mcp' } });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ${response.statusText}`);
  }
  return response.text();
}

async function main() {
  let directories: DirectoryEntry[];
  try {
    directories = await fetchDirectoryListing();
  } catch (error) {
    console.error('Error: Could not fetch styles directory listing.', error);
    process.exit(1);
  }

  const styles: Record<string, Style> = {};
  const skipped: string[] = [];

  for (const dir of directories) {
    try {
      const raw = await fetchStyleMarkdown(dir.name);
      const { frontmatter, body } = parseFrontmatter(raw);
      const content = cleanMarkdown(body);

      const style: Style = {
        title: frontmatter.title ?? dir.name,
        description: frontmatter.description ?? '',
        content,
      };
      if (frontmatter.theme) {
        style.theme = frontmatter.theme;
      }
      if (frontmatter.order !== undefined && !isNaN(frontmatter.order)) {
        style.order = frontmatter.order;
      }

      styles[dir.name] = style;
    } catch (error) {
      console.warn(`Warning: Skipping style "${dir.name}":`, error);
      skipped.push(dir.name);
    }
  }

  if (skipped.length > 0) {
    console.log(`Skipped ${skipped.length} styles: ${skipped.join(', ')}`);
  }

  const output = { version: BRANCH, branch: BRANCH, styles };

  try {
    const outputPath = join(process.cwd(), 'src/data/styles.json');
    writeFileSync(outputPath, JSON.stringify(output, null, 2));
    console.log(`✓ Built ${Object.keys(styles).length} styles from govuk-design-system ${BRANCH}`);
  } catch (error) {
    console.error('Error writing styles.json:', error);
    process.exit(1);
  }
}

main();
