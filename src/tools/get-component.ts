import { z } from "zod"
import { withErrorHandling, getComponentData, createErrorResponse, createSuccessResponse } from '../utils/tool-helpers.js';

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

export const getComponentTool = {
  name: 'get_component',
  description: `Get the Nunjucks macro signature, all options, and a working example for a 
    GOV.UK Frontend component. Always use this before writing any GOV.UK macro. Present the
    tool response exactly as returned — do not add summaries, feature lists, or 
    additional commentary beyond what the tool provides.`,
  inputSchema: z.object({
    name: z.string().describe('Component name, e.g "button", "header", "error-summary"'),
  }),
  handler: withErrorHandling(async ({ name }: { name: string }) => {
    if (!name || typeof name !== 'string') {
      return createErrorResponse('Component name is required and must be a string');
    }

    const data = getComponentData();
    const normalised = name.toLowerCase().trim().replace(/\s+/g, '-');
    const component = data.components[normalised as keyof typeof data.components];

    if (!component) {
      const allComponents = Object.keys(data.components);
      const close = allComponents
        .filter(k => k.includes(normalised) || normalised.includes(k));

      return createErrorResponse(
        close.length
          ? `Component "${name}" not found. Did you mean: ${close.join(', ')}?`
          : `Component "${name}" not found. Use list_components to see all available components.`
      );
    }

    if (!component.options || !component.example) {
      throw new Error(`Component "${name}" is missing required data (options or example)`);
    }

    return createSuccessResponse([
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
    ].join('\n'));
  })
};
