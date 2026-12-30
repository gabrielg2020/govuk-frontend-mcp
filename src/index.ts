#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { McpServer, ResourceNotFoundError, ResourceTemplate } from '@modelcontextprotocol/server';
import type { ReadResourceResult } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import type { StdioServerHandle } from '@modelcontextprotocol/server/stdio';
import { handleComponentList } from './resources/list-components.js';
import { handleComponentGet } from './resources/get-component.js';
import { handlePatternList } from './resources/list-patterns.js';
import { handlePatternGet } from './resources/get-pattern.js';
import { handleStyleList } from './resources/list-styles.js';
import { handleStyleGet } from './resources/get-style.js';
import { handleVersionGet } from './resources/get-version.js';
import { getEntrySummaries } from './services/catalogue.js';
import type { EntryType } from './services/catalogue.js';
import { registerSearchGovuk } from './tools/search-govuk.js';
import { registerGetGovuk } from './tools/get-govuk.js';
import { decodeUriName, EntryNotFoundError } from './utils/lookup.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(
  readFileSync(join(__dirname, '../package.json'), 'utf8')
) as { version: string };

function registerEntries(
  server: McpServer,
  type: EntryType,
  templateDescription: string,
  handleGet: (name: string) => ReadResourceResult
): void {
  server.registerResource(
    type,
    new ResourceTemplate(`govuk://${type}/{name}`, {
      list: () => ({
        resources: getEntrySummaries(type).map(({ name, title, description }) => ({
          uri: `govuk://${type}/${name}`,
          name,
          title,
          description
        }))
      }),
      complete: {
        name: (value) => getEntrySummaries(type)
          .map(({ name }) => name)
          .filter(name => name.startsWith(value))
      }
    }),
    { description: templateDescription, mimeType: 'text/plain' },
    async (uri, variables) => {
      try {
        return handleGet(decodeUriName(variables.name as string));
      } catch (error) {
        // The specification requires invalid params for a missing resource. Other errors become internal errors
        throw error instanceof EntryNotFoundError
          ? new ResourceNotFoundError(uri.href, error.message)
          : error;
      }
    }
  );
}

function createServer(): McpServer {
  const server = new McpServer({
    name: 'govuk-frontend-mcp',
    version: pkg.version,
  }, {
    instructions: [
      'Before writing or changing a GOV.UK page, form or Nunjucks template, look up each GOV.UK Frontend component you use with get_govuk, including simple ones such as buttons, and start from its examples rather than from memory.',
      'If you do not know the exact name, find it with search_govuk.',
      'When asking users for something, such as a name, address or date, also check for a GOV.UK Design System pattern.',
      'get_govuk returns guidance for components, patterns and styles, plus options and examples for components.'
    ].join(' '),
  });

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
  registerEntries(server, 'component', 'Get a specific GOV.UK Frontend component by name', handleComponentGet);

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
  registerEntries(server, 'pattern', 'Get a specific GOV.UK Design System pattern by name', handlePatternGet);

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
  registerEntries(server, 'style', 'Get a specific GOV.UK Design System style by name', handleStyleGet);

  // Version metadata
  server.registerResource(
    'version',
    'govuk://version',
    {
      description: 'Version metadata for the MCP server, the wrapped govuk-frontend package, and the design-system branches and commits used for component guidance, patterns and styles',
      mimeType: 'application/json'
    },
    async () => handleVersionGet()
  );

  registerSearchGovuk(server);
  registerGetGovuk(server);

  return server;
}

function startServer(): StdioServerHandle {
  try {
    // serveStdio only calls createServer when a client connects, so check now that it works
    createServer();

    return serveStdio(createServer, {
      onerror: (error) => console.error('[MCP Error]', error)
    });
  } catch (error) {
    console.error('[MCP Server] Failed to start:', error);
    process.exit(1);
  }
}

const connection = startServer();
console.error('[MCP Server] Connected and ready');

process.on('SIGINT', async () => {
  console.error('[MCP Server] Shutting down...');
  await connection.close();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.error('[MCP Server] Shutting down...');
  await connection.close();
  process.exit(0);
});
