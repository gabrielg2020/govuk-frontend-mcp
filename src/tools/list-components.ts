import { z } from "zod"
import { withErrorHandling, getComponentData, createErrorResponse, createSuccessResponse } from '../utils/tool-helpers.js';

export const listComponentsTool = {
  name: 'list_components',
  description: 'List all available GOV.UK Frontend components',
  inputSchema: z.object({}),
  handler: withErrorHandling(async () => {
    const data = getComponentData();
    const names = Object.keys(data.components);

    if (names.length === 0) {
      return createErrorResponse('No components found. Run `npm run build:data` to generate component data.');
    }

    return createSuccessResponse([
      `GOV.UK Frontend v${data.version} - ${names.length} components:`,
      '',
      names.map(n => `- ${n} (${data.components[n as keyof typeof data.components].macroName})`).join('\n')
    ].join('\n'));
  })
};
