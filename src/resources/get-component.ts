import { COMPONENT_ALIASES, formatSource, getGuidancePageName } from '../utils/guidance-pages.js';
import { findEntry } from '../utils/lookup.js';
import { extractCode, nestHeadings } from '../utils/markdown.js';
import { getComponentData, getComponentGuidance } from '../utils/tool-helpers.js';
import type { ComponentOption } from '../utils/tool-helpers.js';

type DetailedOption = Omit<ComponentOption, 'params'> & {
  type: string;
  required: boolean;
  params?: DetailedOption[];
};

function formatOptions(options: DetailedOption[], indent = 0): string {
  return options.map(opt => {
    const pad = '  '.repeat(indent);
    const required = opt.required ? ' (required)' : ' (optional)';
    const lines = [
      `${pad}• ${opt.name} - ${opt.type}${required}`,
      `${pad}  ${opt.description}`,
    ];
    if (opt.params?.length) {
      lines.push(`${pad}  Nested options:`);
      lines.push(formatOptions(opt.params, indent + 2));
    }
    return lines.join('\n');
  }).join('\n');
}

type ComponentExample = {
  name: string;
  code: string;
};

type ExampleSource = {
  macroName: string;
  importPath: string;
  examples: ComponentExample[];
};

export function formatExamples({ macroName, importPath, examples }: ExampleSource): string {
  if (examples.length === 0) {
    return 'No example is available for this component. Build the macro call from the options above.';
  }

  return [
    '```nunjucks',
    `{% from "${importPath}" import ${macroName} %}`,
    ...examples.map(({ name, code }) => `\n{# ${name} #}\n${code}`),
    '```'
  ].join('\n');
}

function listOptionNames(options: ComponentOption[]): string[] {
  return options.flatMap(({ name, params }) => [name, ...listOptionNames(params ?? [])]);
}

function usesOption(code: string, name: string): boolean {
  return new RegExp(`(?<![\\w-])${name}: `).test(code);
}

// Guidance examples come with advice, so another example only helps if it uses an option not shown yet
export function selectExtraExamples(
  examples: ComponentExample[],
  options: ComponentOption[],
  guidance: string
): ComponentExample[] {
  const names = [...new Set(listOptionNames(options))];
  let shownCode = extractCode(guidance);

  return examples.filter(({ code }) => {
    const isNew = names.some(name => usesOption(code, name) && !usesOption(shownCode, name));
    if (isNew) shownCode += `\n${code}`;
    return isNew;
  });
}

export function handleComponentGet(name: string) {
  if (!name || typeof name !== 'string') {
    throw new Error('Component name is required and must be a string');
  }

  const data = getComponentData();
  const { key, entry: component } = findEntry('Component', data.components, name, COMPONENT_ALIASES);

  if (!component.options || !component.examples) {
    throw new Error(`Component "${name}" is missing required data (options or examples)`);
  }

  const guidance = getComponentGuidance(key)?.content;
  const examples = guidance
    ? selectExtraExamples(component.examples, component.options, guidance)
    : component.examples;

  const content = [
    `## ${component.macroName}`,
    ...(guidance ? [formatSource('components', getGuidancePageName(key))] : []),
    `Import: {% from "${component.importPath}" import ${component.macroName} %}`,
    '',
    ...(guidance
      ? ['### Guidance', '', nestHeadings(guidance)]
      : ['The GOV.UK Design System has no guidance page for this component.']),
    '',
    '### Options',
    formatOptions(component.options),
    ...(guidance && examples.length === 0
      ? []
      : ['', guidance ? '### More examples' : '### Examples', formatExamples({ ...component, examples })])
  ].join('\n');

  return {
    contents: [
      {
        uri: `govuk://component/${key}`,
        mimeType: 'text/plain',
        text: content
      }
    ]
  };
}
