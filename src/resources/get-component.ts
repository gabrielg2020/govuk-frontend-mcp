import { findEntry } from '../utils/lookup.js';
import { getComponentData } from '../utils/tool-helpers.js';

function formatOptions(options: any[], indent = 0): string {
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

type ExampleSource = {
  macroName: string;
  importPath: string;
  examples: { name: string; code: string }[];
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

export function handleComponentGet(name: string) {
  if (!name || typeof name !== 'string') {
    throw new Error('Component name is required and must be a string');
  }

  const data = getComponentData();
  const { key, entry: component } = findEntry('Component', data.components, name);

  if (!component.options || !component.examples) {
    throw new Error(`Component "${name}" is missing required data (options or examples)`);
  }

  const content = [
    `## ${component.macroName}`,
    `Import: {% from "${component.importPath}" import ${component.macroName} %}`,
    '',
    '### Options',
    formatOptions(component.options),
    '',
    '### Examples',
    formatExamples(component)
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
