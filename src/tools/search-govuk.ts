import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { searchGovuk } from '../services/search.js';
import { createSuccessResponse } from '../utils/tool-helpers.js';

function handleSearch(query: string): CallToolResult {
  const results = searchGovuk(query);

  if (results.length === 0) {
    return createSuccessResponse(
      `No components, patterns or styles match "${query}". Try fewer or more general words, such as "date", "error" or "navigation".`
    );
  }

  return createSuccessResponse([
    'Matches, best first. Pass a type and name to get_govuk for the full details.',
    '',
    ...results.map(({ type, name, description }) =>
      `- type: ${type}, name: ${name} — ${description}`
    )
  ].join('\n'));
}

export function registerSearchGovuk(server: McpServer): void {
  server.registerTool(
    'search_govuk',
    {
      title: 'Search GOV.UK Frontend and Design System',
      description: 'Search GOV.UK Frontend components and GOV.UK Design System patterns and styles by keyword. Use this before writing GOV.UK Nunjucks markup or designing a GOV.UK page, to find which component, pattern or style fits and its exact name for get_govuk.',
      inputSchema: {
        query: z.string().trim().min(1)
          .describe('Keywords for what you need, such as "date input" or "address postcode"')
      },
      annotations: { readOnlyHint: true, openWorldHint: false }
    },
    ({ query }): CallToolResult => handleSearch(query)
  );
}
