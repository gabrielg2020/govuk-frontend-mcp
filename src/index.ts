import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import { handleComponentList } from './resources/list-components.js';
import { handleComponentGet } from './resources/get-component.js';
import { handlePageTemplate } from './resources/get-page-template.js';

const server = new McpServer({
  name: 'govuk-frontend-mcp',
  version: '6.1.0',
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
      list: undefined
    }),
    {
      description: 'Get a specific GOV.UK Frontend component by name',
      mimeType: 'text/plain'
    },
    async (_uri, variables) => {
      const name = variables.name as string;
      return handleComponentGet(name);
    }
  );

  // Page template
  server.registerResource(
    'page-template',
    'govuk://page-template',
    {
      description: 'Get the GOV.UK Frontend base page template',
      mimeType: 'text/plain'
    },
    async () => handlePageTemplate()
  );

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
