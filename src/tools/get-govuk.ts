import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { handleComponentGet } from '../resources/get-component.js';
import { handlePatternGet } from '../resources/get-pattern.js';
import { handleStyleGet } from '../resources/get-style.js';
import type { EntryType } from '../services/catalogue.js';
import { createErrorResponse, createSuccessResponse } from '../utils/tool-helpers.js';

const HANDLERS = {
  component: handleComponentGet,
  pattern: handlePatternGet,
  style: handleStyleGet
};

function handleGet(type: EntryType, name: string): CallToolResult {
  try {
    return createSuccessResponse(HANDLERS[type](name).contents[0].text);
  } catch (error) {
    return createErrorResponse(error instanceof Error ? error.message : 'Unknown error');
  }
}

export function registerGetGovuk(server: McpServer): void {
  server.registerTool(
    'get_govuk',
    {
      title: 'Get a GOV.UK component, pattern or style',
      description: 'Get the full details of one GOV.UK Frontend component (guidance, macro import, options and examples) or one GOV.UK Design System pattern or style (guidance). Use this before writing GOV.UK Nunjucks markup, so that macro names and options are correct. Use search_govuk first if you do not know the exact name.',
      inputSchema: {
        type: z.enum(['component', 'pattern', 'style'])
          .describe('Whether the name is a component, pattern or style'),
        name: z.string().trim().min(1)
          .describe('Name as given by search_govuk, such as "date-input" or "addresses"')
      },
      annotations: { readOnlyHint: true, openWorldHint: false }
    },
    ({ type, name }): CallToolResult => handleGet(type, name)
  );
}
