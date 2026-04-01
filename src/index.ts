import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { listComponentsTool } from './tools/list-components.js';
import { getComponentTool } from './tools/get-component.js';
import { getPageTemplateTool } from './tools/get-page-template.js';

const server = new McpServer({
  name: 'govuk-frontend-mcp',
  version: '6.1.0',
});

const tools = [listComponentsTool, getComponentTool, getPageTemplateTool];

try {
  for (const tool of tools) {
    server.registerTool(
      tool.name,
      {
        description: tool.description,
        inputSchema: tool.inputSchema.shape
      },
      tool.handler
    );
  }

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
