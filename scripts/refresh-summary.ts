import { isDeepStrictEqual } from 'util';

type Entries = Readonly<Record<string, unknown>>;

export type DataFile = Readonly<{
  version: string;
  commit?: string;
  pageTemplate?: string;
  components?: Entries;
  patterns?: Entries;
  styles?: Entries;
}>;

export const DATA_FILE_NAMES = ['components.json', 'component-guidance.json', 'patterns.json', 'styles.json'] as const;

export type DataSnapshot = Readonly<Record<typeof DATA_FILE_NAMES[number], DataFile>>;

const DESIGN_SYSTEM_URL = 'https://github.com/alphagov/govuk-design-system';
const FRONTEND_URL = 'https://github.com/alphagov/govuk-frontend';

function getEntries({ components, patterns, styles }: DataFile): Entries {
  return components ?? patterns ?? styles ?? {};
}

function hasContentChanged(before: DataFile, after: DataFile): boolean {
  return !isDeepStrictEqual({ ...before, commit: undefined }, { ...after, commit: undefined });
}

function formatNames(label: string, names: string[]): string[] {
  return names.length > 0 ? [`- ${label}: ${names.map(name => `\`${name}\``).join(', ')}`] : [];
}

function describeFile(name: string, before: DataFile, after: DataFile): string {
  const oldEntries = getEntries(before);
  const newEntries = getEntries(after);
  const oldNames = Object.keys(oldEntries);
  const newNames = Object.keys(newEntries);

  return [
    `### \`src/data/${name}\`\n`,
    ...formatNames('Added', newNames.filter(entry => !oldNames.includes(entry))),
    ...formatNames('Removed', oldNames.filter(entry => !newNames.includes(entry))),
    ...formatNames('Changed', newNames.filter(entry =>
      oldNames.includes(entry) && !isDeepStrictEqual(oldEntries[entry], newEntries[entry]))),
    ...(before.version === after.version ? [] : [`- Version: ${before.version} to ${after.version}`]),
    ...(before.pageTemplate === after.pageTemplate ? [] : ['- The page template changed'])
  ].join('\n');
}

function describeFrontend(from: string, to: string): string {
  return from === to
    ? `- \`govuk-frontend\`: ${to} (no change)`
    : `- \`govuk-frontend\`: ${from} to ${to} ([release notes](${FRONTEND_URL}/releases/tag/v${to})), also updated in \`package.json\` and \`package-lock.json\``;
}

function describeCommits(before: DataSnapshot, after: DataSnapshot): string[] {
  const lines = DATA_FILE_NAMES.flatMap(name => {
    const from = before[name].commit;
    const to = after[name].commit;
    if (!from || !to) return [];
    return from === to
      ? `- \`govuk-design-system\`: ${to.slice(0, 7)} (no change)`
      : `- \`govuk-design-system\`: ${from.slice(0, 7)} to ${to.slice(0, 7)} ([compare](${DESIGN_SYSTEM_URL}/compare/${from}...${to}))`;
  });
  return [...new Set(lines)];
}

function getMajor(version: string): number {
  return Number.parseInt(version, 10);
}

/** Returns an empty string when nothing but the upstream commit changed. */
export function summariseRefresh(before: DataSnapshot, after: DataSnapshot, latestFrontend: string): string {
  const changed = DATA_FILE_NAMES.filter(name => hasContentChanged(before[name], after[name]));
  if (changed.length === 0) return '';

  const unchanged = DATA_FILE_NAMES.filter(name => !changed.includes(name));
  const frontend = after['components.json'].version;

  return [
    'Refreshes the generated data in `src/data/`.',
    [describeFrontend(before['components.json'].version, frontend), ...describeCommits(before, after)].join('\n'),
    ...(getMajor(latestFrontend) > getMajor(frontend)
      ? [`> **New major version:** \`govuk-frontend\` ${latestFrontend} is available. It is not included here and needs a manual upgrade.`]
      : []),
    ...changed.map(name => describeFile(name, before[name], after[name])),
    ...(unchanged.length > 0 ? [`No content changes in ${unchanged.map(name => `\`${name}\``).join(', ')}.`] : []),
    '---',
    'The refresh workflow only opens or updates this pull request once the type-check, tests and build pass. To run CI here as well, select **Approve workflows to run**. Each refresh rebuilds this branch, so any commits added to it are overwritten.'
  ].join('\n\n') + '\n';
}
