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

export function handleComponentGet(name: string) {
  if (!name || typeof name !== 'string') {
    throw new Error('Component name is required and must be a string');
  }

  const data = getComponentData();
  const normalised = name.toLowerCase().trim().replace(/\s+/g, '-');
  const component = data.components[normalised as keyof typeof data.components];

  if (!component) {
    const allComponents = Object.keys(data.components);
    const close = allComponents
      .filter(k => k.includes(normalised) || normalised.includes(k));

    const message = close.length
      ? `Component "${name}" not found. Did you mean: ${close.join(', ')}?`
      : `Component "${name}" not found. Available components: ${allComponents.join(', ')}`;

    throw new Error(message);
  }

  if (!component.options || !component.example) {
    throw new Error(`Component "${name}" is missing required data (options or example)`);
  }

  const content = [
    `## ${component.macroName}`,
    `Import: {% from "${component.importPath}" import ${component.macroName} %}`,
    '',
    '### Options',
    formatOptions(component.options),
    '',
    '### Example',
    '```nunjucks',
    component.example,
    '```'
  ].join('\n');

  return {
    contents: [
      {
        uri: `govuk://component/${normalised}`,
        mimeType: 'text/plain',
        text: content
      }
    ]
  };
}
