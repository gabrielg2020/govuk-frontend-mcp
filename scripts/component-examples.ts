export type FixtureValue =
  | string
  | number
  | boolean
  | null
  | FixtureValue[]
  | { [key: string]: FixtureValue };

export type Fixture = {
  name: string;
  options: { [key: string]: FixtureValue };
  hidden: boolean;
  description: string;
};

export type ComponentExample = {
  name: string;
  code: string;
};

type Candidate = ComponentExample & {
  isDescribed: boolean;
  features: string[];
};

const MAX_EXAMPLES = 5;
const MAX_EXAMPLE_LENGTH = 1000;
const MAX_TOTAL_LENGTH = 2500;

const IDENTIFIER_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

function formatString(value: string): string {
  const quote = value.includes('"') && !value.includes("'") ? "'" : '"';
  const escaped = value.replace(/["'\\]/g, char => char === quote || char === '\\' ? `\\${char}` : char);
  return `${quote}${escaped}${quote}`;
}

function formatValue(value: FixtureValue, depth = 0): string {
  if (typeof value === 'string') return formatString(value);
  if (value === null || typeof value !== 'object') return String(value);

  const isArray = Array.isArray(value);
  const entries = isArray
    ? value.map(item => formatValue(item, depth + 1))
    : Object.entries(value).map(([key, item]) => {
      const formattedKey = IDENTIFIER_PATTERN.test(key) ? key : formatString(key);
      return `${formattedKey}: ${formatValue(item, depth + 1)}`;
    });
  const [open, close] = isArray ? ['[', ']'] : ['{', '}'];
  if (entries.length === 0) return `${open}${close}`;

  const pad = '  '.repeat(depth);
  return `${open}\n${entries.map(entry => `${pad}  ${entry}`).join(',\n')}\n${pad}${close}`;
}

export function formatMacroCall(macroName: string, options: Fixture['options']): string {
  return `{{ ${macroName}(${formatValue(options)}) }}`;
}

// A feature is an option path, or a class name because classes select variants such as warning buttons
function collectFeatures(value: FixtureValue, path = ''): string[] {
  if (Array.isArray(value)) return value.flatMap(item => collectFeatures(item, path));
  if (value === null || typeof value !== 'object') return [path];

  return Object.entries(value).flatMap(([key, item]) => {
    if (key === 'attributes') return [`${path}.${key}`];
    if (key === 'classes' && typeof item === 'string') {
      return item.split(/\s+/).filter(Boolean).map(className => `${path}.${key}=${className}`);
    }
    return collectFeatures(item, `${path}.${key}`);
  });
}

function toCandidate(macroName: string, { name, description, options }: Fixture): Candidate {
  return {
    name,
    code: formatMacroCall(macroName, options),
    isDescribed: Boolean(description),
    features: [...new Set(collectFeatures(options))]
  };
}

function pickNext(candidates: Candidate[], seen: Set<string>): Candidate | undefined {
  const countNew = ({ features }: Candidate): number => features.filter(feature => !seen.has(feature)).length;
  const density = (candidate: Candidate): number => countNew(candidate) / candidate.code.length;
  const distinct = candidates.filter(candidate => countNew(candidate) > 0);

  return distinct.find(({ features }) => features.some(feature => feature.startsWith('.errorMessage.') && !seen.has(feature)))
    ?? distinct.find(({ isDescribed }) => isDescribed)
    ?? [...distinct].sort((a, b) => density(b) - density(a))[0];
}

export function selectExamples(macroName: string, fixtures: Fixture[]): ComponentExample[] {
  const candidates = fixtures
    .filter(({ hidden }) => !hidden)
    .map(fixture => toCandidate(macroName, fixture))
    // Classes such as ":hover" only work in the GOV.UK Frontend review app
    .filter(({ features }) => !features.some(feature => feature.includes('=:')))
    .filter(({ code }) => code.length <= MAX_EXAMPLE_LENGTH);

  const examples: ComponentExample[] = [];
  const seen = new Set<string>();
  let remaining = MAX_TOTAL_LENGTH;
  let next = candidates.find(({ name }) => name === 'default') ?? pickNext(candidates, seen);

  while (next && examples.length < MAX_EXAMPLES) {
    examples.push({ name: next.name, code: next.code });
    next.features.forEach(feature => seen.add(feature));
    remaining -= next.code.length;
    next = pickNext(candidates.filter(({ code }) => code.length <= remaining), seen);
  }

  return examples;
}
