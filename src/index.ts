#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import { handleComponentList } from './resources/list-components.js';
import { handleComponentGet } from './resources/get-component.js';
import { handlePatternList } from './resources/list-patterns.js';
import { handlePatternGet } from './resources/get-pattern.js';
import { handleStyleList } from './resources/list-styles.js';
import { handleStyleGet } from './resources/get-style.js';
import { handleVersionGet } from './resources/get-version.js';
import { registerSearchGovuk } from './tools/search-govuk.js';
import { registerGetGovuk } from './tools/get-govuk.js';
import { decodeUriName } from './utils/lookup.js';
import { getComponentData, getPatternData, getStyleData } from './utils/tool-helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(
  readFileSync(join(__dirname, '../package.json'), 'utf8')
) as { version: string };

const server = new McpServer({
  name: 'govuk-frontend-mcp',
  version: pkg.version,
}, {
  instructions: 'Look up GOV.UK Frontend components and GOV.UK Design System patterns and styles. Call search_govuk to find the type and exact name of what you need, then get_govuk for its options, example or guidance.',
});

try {
  // List all components
  server.registerResource(
    'components',
    'govuk://components',
    {
      description: 'List all available GOV.UK Frontend components',
      mimeType: 'text/plain'
    },
    async () => handleComponentList()
  );

  // Get individual component by name
  server.registerResource(
    'component',
    new ResourceTemplate('govuk://component/{name}', {
      list: async () => ({
        resources: Object.keys(getComponentData().components).map(name => ({
          uri: `govuk://component/${name}`,
          name,
        }))
      }),
      complete: {
        name: (value) => Object.keys(getComponentData().components)
          .filter(n => n.startsWith(value))
      }
    }),
    {
      description: 'Get a specific GOV.UK Frontend component by name',
      mimeType: 'text/plain'
    },
    async (_uri, variables) => {
      const name = decodeUriName(variables.name as string);
      return handleComponentGet(name);
    }
  );

  // List all patterns
  server.registerResource(
    'patterns',
    'govuk://patterns',
    {
      description: 'List all available GOV.UK Design System patterns',
      mimeType: 'text/plain'
    },
    async () => handlePatternList()
  );

  // Get individual pattern by name
  server.registerResource(
    'pattern',
    new ResourceTemplate('govuk://pattern/{name}', {
      list: async () => ({
        resources: Object.keys(getPatternData().patterns).map(name => ({
          uri: `govuk://pattern/${name}`,
          name,
        }))
      }),
      complete: {
        name: (value) => Object.keys(getPatternData().patterns)
          .filter(n => n.startsWith(value))
      }
    }),
    {
      description: 'Get a specific GOV.UK Design System pattern by name',
      mimeType: 'text/plain'
    },
    async (_uri, variables) => {
      const name = decodeUriName(variables.name as string);
      return handlePatternGet(name);
    }
  );

  // List all styles
  server.registerResource(
    'styles',
    'govuk://styles',
    {
      description: 'List all available GOV.UK Design System styles',
      mimeType: 'text/plain'
    },
    async () => handleStyleList()
  );

  // Get individual style by name
  server.registerResource(
    'style',
    new ResourceTemplate('govuk://style/{name}', {
      list: async () => ({
        resources: Object.keys(getStyleData().styles).map(name => ({
          uri: `govuk://style/${name}`,
          name,
        }))
      }),
      complete: {
        name: (value) => Object.keys(getStyleData().styles)
          .filter(n => n.startsWith(value))
      }
    }),
    {
      description: 'Get a specific GOV.UK Design System style by name',
      mimeType: 'text/plain'
    },
    async (_uri, variables) => {
      const name = decodeUriName(variables.name as string);
      return handleStyleGet(name);
    }
  );

  // Version metadata
  server.registerResource(
    'version',
    'govuk://version',
    {
      description: 'Version metadata for the MCP server, the wrapped govuk-frontend package, and the design-system branches and commits used for patterns and styles',
      mimeType: 'application/json'
    },
    async () => handleVersionGet()
  );

  registerSearchGovuk(server);
  registerGetGovuk(server);

  const transport = new StdioServerTransport();
  transport.onerror = (error: Error) => {
    console.error('[MCP Error]', error);
  };

  await server.connect(transport);

  console.error('[MCP Server] Connected and ready');
} catch (error) {
  console.error('[MCP Server] Failed to start:', error);
  process.exit(1);
}

process.on('SIGINT', async () => {
  console.error('[MCP Server] Shutting down...');
  await server.close();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.error('[MCP Server] Shutting down...');
  await server.close();
  process.exit(0);
});
