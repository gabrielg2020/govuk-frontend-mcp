import { readFileSync, writeFileSync, readdirSync, existsSync } from 'fs';
import { join } from 'path';
import { spawnSync } from 'child_process';
import { selectExamples } from './component-examples.js';
import type { ComponentExample, Fixture } from './component-examples.js';
import { parseMacroOptions } from './component-options.js';
import type { MacroOption } from './component-options.js';

const VERSION_PATTERN = /^[A-Za-z0-9._^~/-]+$/;

function parseVersionArg(): string | undefined {
  const raw = (process.argv[2] ?? '').trim();
  if (!raw) return undefined;
  if (!VERSION_PATTERN.test(raw)) {
    throw new Error(`Invalid version "${raw}": only letters, digits, dots, underscores, carets, tildes, slashes and hyphens are allowed.`);
  }
  return raw;
}

const REQUESTED_VERSION = parseVersionArg();

if (REQUESTED_VERSION) {
  console.log(`Installing govuk-frontend@${REQUESTED_VERSION} (temporary, not saved to package.json)...`);
  const result = spawnSync(
    'npm',
    ['install', `govuk-frontend@${REQUESTED_VERSION}`, '--no-save', '--no-package-lock'],
    { stdio: 'inherit', shell: false }
  );
  if (result.status !== 0) {
    console.error(`Failed to install govuk-frontend@${REQUESTED_VERSION}: npm exited with status ${result.status ?? 'unknown'}`);
    process.exit(1);
  }
}

const GOVUK_PACKAGE_PATH = join(process.cwd(), 'node_modules/govuk-frontend/package.json');
const GOVUK_PATH = join(
  process.cwd(),
  'node_modules/govuk-frontend/dist/govuk/components'
);

if (!existsSync(GOVUK_PACKAGE_PATH)) {
  console.error('Error: govuk-frontend not found. Run `npm install` first.');
  process.exit(1);
}

if (!existsSync(GOVUK_PATH)) {
  console.error('Error: govuk-frontend components directory not found at:', GOVUK_PATH);
  process.exit(1);
}

let GOVUK_VERSION: string;
try {
  GOVUK_VERSION = JSON.parse(readFileSync(GOVUK_PACKAGE_PATH, 'utf8')).version;
  if (!GOVUK_VERSION) {
    throw new Error('Version not found in package.json');
  }
} catch (error) {
  console.error('Error reading govuk-frontend version:', error);
  process.exit(1);
}

type Component = {
  name: string;
  macroName: string;
  importPath: string;
  options: MacroOption[];
  examples: ComponentExample[];
};

function toMacroName(componentName: string): string {
  return 'govuk' + componentName
    .split('-')
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

function loadExamples(componentName: string, macroName: string): ComponentExample[] {
  const fixturesPath = join(GOVUK_PATH, componentName, 'fixtures.json');
  if (!existsSync(fixturesPath)) return [];

  const { fixtures }: { fixtures: Fixture[] } = JSON.parse(readFileSync(fixturesPath, 'utf8'));
  return selectExamples(macroName, fixtures);
}

let componentDirs: string[];
try {
  componentDirs = readdirSync(GOVUK_PATH, { withFileTypes: true })
    .filter(d => d.isDirectory())
    .map(d => d.name);
} catch (error) {
  console.error('Error reading components directory:', error);
  process.exit(1);
}

const components: Record<string, Component> = {};
const skipped: string[] = [];
const failures: string[] = [];

for (const name of componentDirs) {
  const optionsPath = join(GOVUK_PATH, name, 'macro-options.json');
  if (!existsSync(optionsPath)) {
    skipped.push(name);
    continue;
  }

  const macroName = toMacroName(name);
  try {
    components[name] = {
      name,
      macroName,
      importPath: `govuk/components/${name}/macro.njk`,
      options: parseMacroOptions(readFileSync(optionsPath, 'utf8')),
      examples: loadExamples(name, macroName),
    };
  } catch (error) {
    failures.push(`- ${name}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

if (failures.length > 0) {
  console.error(`Error: Could not process ${failures.length} components:\n${failures.join('\n')}`);
  process.exit(1);
}

if (Object.keys(components).length === 0) {
  console.error('Error: No components found in:', GOVUK_PATH);
  process.exit(1);
}

function resolveComponentParams(options: MacroOption[]): MacroOption[] {
  return options.map(option => {
    if ((option as any).isComponent === true && !option.params) {
      const referencedName = option.name.replace(/([A-Z])/g, '-$1').toLowerCase();
      const referenced = components[referencedName];
      if (referenced) {
        return { ...option, params: referenced.options };
      }
    }
    if (option.params) {
      return { ...option, params: resolveComponentParams(option.params) };
    }
    return option;
  });
}

for (const component of Object.values(components)) {
  component.options = resolveComponentParams(component.options);
}

if (skipped.length > 0) {
  console.log(`Skipped ${skipped.length} components without macro-options.json:`, skipped.join(', '));
}

const withoutExamples = Object.values(components).filter(({ examples }) => examples.length === 0);
if (withoutExamples.length > 0) {
  console.log('Components without a usable example:', withoutExamples.map(({ name }) => name).join(', '));
}

const TEMPLATE_PATH = join(
  process.cwd(),
  'node_modules/govuk-frontend/dist/govuk/template.njk'
);

const pageTemplate = readFileSync(TEMPLATE_PATH, 'utf-8');
if (!pageTemplate.trim()) {
  console.error('Error: Page template is empty:', TEMPLATE_PATH);
  process.exit(1);
}

const output = { version: GOVUK_VERSION, components, pageTemplate };

try {
  const outputPath = join(process.cwd(), 'src/data/components.json');
  writeFileSync(outputPath, JSON.stringify(output, null, 2));
  console.log(
    `✓ Built ${Object.keys(components).length} components from govuk-frontend v${GOVUK_VERSION}`
  );
} catch (error) {
  console.error('Error writing components.json:', error);
  process.exit(1);
}
