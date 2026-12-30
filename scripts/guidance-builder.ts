import { writeFileSync } from 'fs';
import { join } from 'path';
import { assertComplete, fetchFiles, fetchSources, restoreContent } from './guidance-content.js';

export type Frontmatter = Readonly<Partial<Record<string, string>>>;

type GuidancePage = {
  title: string;
  description: string;
  content: string;
};

type GuidanceSource<Extra extends object> = {
  // Both the upstream directory under src/ and the key in the data file
  kind: 'components' | 'patterns' | 'styles';
  outputFile: string;
  clean: (body: string) => string;
  getExtraFields: (frontmatter: Frontmatter) => Extra;
};

type DirectoryEntry = {
  name: string;
  type: string;
};

const DEFAULT_BRANCH = 'main';
const BRANCH_PATTERN = /^[A-Za-z0-9._/-]+$/;
const GITHUB_API_BASE = 'https://api.github.com/repos/alphagov/govuk-design-system';

function parseBranchArg(): string {
  const raw = (process.argv[2] ?? '').trim();
  if (!raw) return DEFAULT_BRANCH;
  if (!BRANCH_PATTERN.test(raw)) {
    throw new Error(`Invalid branch name "${raw}": only letters, digits, dots, underscores, slashes and hyphens are allowed.`);
  }
  return raw;
}

export function parseFrontmatter(raw: string): { frontmatter: Frontmatter; body: string } {
  const parts = raw.split('---');
  if (parts.length < 3) {
    return { frontmatter: {}, body: raw };
  }

  const frontmatter: Record<string, string> = {};
  for (const line of parts[1].trim().split('\n')) {
    const colonIndex = line.indexOf(':');
    if (colonIndex === -1) continue;
    const value = line.slice(colonIndex + 1).trim();
    if (value) frontmatter[line.slice(0, colonIndex).trim()] = value;
  }

  return { frontmatter, body: parts.slice(2).join('---').trim() };
}

export function removeImports(source: string): string {
  return source.replace(/^\{%-?\s*from\s+.*-?%\}\s*\n?/gm, '');
}

export function quoteInsetText(source: string): string {
  return source.replace(
    /^\{%-?\s*call\s+govukInsetText\(\)\s*-?%\}\s*([\s\S]*?)\s*\{%-?\s*endcall\s*-?%\}/gm,
    (_match, text: string) => text.replace(/^/gm, '> ')
  );
}

export function cleanMarkdown(body: string): string {
  return quoteInsetText(removeImports(body)).trim();
}

export async function fetchFromApi(path: string, accept: string): Promise<Response> {
  const token = process.env.GITHUB_TOKEN;
  const response = await fetch(`${GITHUB_API_BASE}/${path}`, {
    headers: {
      'User-Agent': 'govuk-frontend-mcp',
      Accept: accept,
      ...(token && { Authorization: `Bearer ${token}` })
    },
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch ${path}: HTTP ${response.status} ${response.statusText}`);
  }
  return response;
}

async function fetchCommit(branch: string): Promise<string> {
  const response = await fetchFromApi(`commits/${branch}`, 'application/vnd.github.sha');
  return (await response.text()).trim();
}

async function fetchPageNames(commit: string, directory: string): Promise<string[]> {
  const response = await fetchFromApi(`contents/${directory}?ref=${commit}`, 'application/vnd.github.v3+json');
  const entries = (await response.json()) as DirectoryEntry[];
  return entries.filter(({ type }) => type === 'dir').map(({ name }) => name);
}

async function build<Extra extends object>(
  { kind, outputFile, clean, getExtraFields }: GuidanceSource<Extra>
): Promise<string[]> {
  const branch = parseBranchArg();
  const directory = `src/${kind}`;
  const commit = await fetchCommit(branch);
  const names = await fetchPageNames(commit, directory);

  const contents = await fetchFiles(commit, names.map(name => `${directory}/${name}/index.md`));
  const pages = contents.map(parseFrontmatter);
  const sources = await fetchSources(commit, pages.map(({ body }) => body));

  const guidance: Record<string, GuidancePage & Extra> = {};
  pages.forEach(({ frontmatter, body }, index) => {
    guidance[names[index]] = {
      title: frontmatter.title ?? '',
      description: frontmatter.description ?? '',
      content: restoreContent(body, sources, clean),
      ...getExtraFields(frontmatter)
    };
  });

  assertComplete(kind, guidance);

  const output = { version: branch, branch, commit, [kind]: guidance };
  writeFileSync(join(process.cwd(), 'src/data', outputFile), JSON.stringify(output, null, 2));
  console.log(`✓ Built ${outputFile} with ${names.length} ${kind} from govuk-design-system ${branch} (${commit})`);
  return names;
}

export async function buildGuidance<Extra extends object>(source: GuidanceSource<Extra>): Promise<string[]> {
  try {
    return await build(source);
  } catch (error) {
    console.error(`Error: Could not build ${source.outputFile}.`, error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
