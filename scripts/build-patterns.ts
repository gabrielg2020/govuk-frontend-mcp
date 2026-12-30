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
const PATTERNS_PATH = 'src/patterns';

const headers: Record<string, string> = {
  'User-Agent': 'govuk-frontend-mcp',
  Accept: 'application/vnd.github.v3+json',
};

type DirectoryEntry = {
  name: string;
  type: string;
};

type PatternFrontmatter = {
  title?: string;
  description?: string;
  theme?: string;
  section?: string;
};

type Pattern = {
  title: string;
  description: string;
  theme?: string;
  content: string;
};

function parseFrontmatter(raw: string): { frontmatter: PatternFrontmatter; body: string } {
  const parts = raw.split('---');
  if (parts.length < 3) {
    return { frontmatter: {}, body: raw };
  }

  const frontmatter: PatternFrontmatter = {};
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
  }

  const body = parts.slice(2).join('---').trim();
  return { frontmatter, body };
}

function cleanMarkdown(body: string): string {
  // Remove {% from ... %} lines (including {%- trimmed variants)
  let cleaned = body.replace(/^\{%-?\s*from\s+.*-?%\}\s*\n?/gm, '');

  // Convert {% call govukInsetText() %} blocks into blockquotes
  cleaned = cleaned.replace(
    /^\{%-?\s*call\s+govukInsetText\(\)\s*-?%\}\s*([\s\S]*?)\s*\{%-?\s*endcall\s*-?%\}/gm,
    (_match, text: string) => text.replace(/^/gm, '> ')
  );

  return cleaned.trim();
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
  const url = `${GITHUB_API_BASE}/contents/${PATTERNS_PATH}?ref=${commit}`;
  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`Failed to fetch patterns from branch "${BRANCH}": HTTP ${response.status} ${response.statusText}`);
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
    console.error('Error: Could not fetch pattern commit or directory listing.', error);
    process.exit(1);
  }

  const patterns: Record<string, Pattern> = {};
  const skipped: string[] = [];

  const results = await fetchPages(commit, directories.map(dir => `${PATTERNS_PATH}/${dir.name}/index.md`));
  const pages = results.flatMap((result, index) => {
    const { name } = directories[index];
    if (result.status === 'fulfilled') return [{ name, ...parseFrontmatter(result.value) }];

    console.warn(`Warning: Skipping pattern "${name}":`, result.reason);
    skipped.push(name);
    return [];
  });
  const sources = await fetchSources(commit, pages.map(({ body }) => body));

  for (const { name, frontmatter, body } of pages) {
    const pattern: Pattern = {
      title: frontmatter.title ?? name,
      description: frontmatter.description ?? '',
      content: restoreContent(body, sources, cleanMarkdown),
    };
    if (frontmatter.theme) {
      pattern.theme = frontmatter.theme;
    }

    patterns[name] = pattern;
  }

  if (skipped.length > 0) {
    console.log(`Skipped ${skipped.length} patterns: ${skipped.join(', ')}`);
  }

  const output = { version: BRANCH, branch: BRANCH, commit, patterns };

  try {
    const outputPath = join(process.cwd(), 'src/data/patterns.json');
    writeFileSync(outputPath, JSON.stringify(output, null, 2));
    console.log(`✓ Built ${Object.keys(patterns).length} patterns from govuk-design-system ${BRANCH} (${commit})`);
  } catch (error) {
    console.error('Error writing patterns.json:', error);
    process.exit(1);
  }
}

main().catch((error: unknown) => {
  console.error('Error: Could not build patterns.', error);
  process.exit(1);
});
