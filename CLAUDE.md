# govuk-frontend-mcp

MCP server exposing GOV.UK Frontend components and page templates.

## Structure

```
src/
├── index.ts              # Server - registers tools
├── tools/                # Tool implementations
├── utils/tool-helpers.ts # Shared error handling
└── data/components.json  # Generated data (don't edit)

scripts/build-data.ts     # Extracts data from govuk-frontend package
```

## Commands

```bash
npm run build:data    # Extract component data
npm run build         # build:data + compile TypeScript
npm run dev           # Run in development
```

## Adding a New Tool

**1. Create `src/tools/my-tool.ts`:**

```typescript
import { z } from "zod"
import { withErrorHandling, getComponentData, createErrorResponse, createSuccessResponse } from '../utils/tool-helpers.js';

export const myTool = {
  name: 'my_tool',
  description: 'What this tool does',
  inputSchema: z.object({
    param: z.string().describe('Parameter description'),
  }),
  handler: withErrorHandling(async ({ param }) => {
    if (!param) {
      return createErrorResponse('Param is required');
    }

    const data = getComponentData();
    
    // Your logic here
    
    return createSuccessResponse('Result text');
  })
};
```

**2. Register in `src/index.ts`:**

```typescript
import { myTool } from './tools/my-tool.js';

const tools = [listComponentsTool, getComponentTool, getPageTemplateTool, myTool];
```

**3. Build:**
```bash
npm run build
```

## Tool Utilities (`src/utils/tool-helpers.ts`)

- **`withErrorHandling(handler)`** - Wraps handler with automatic error handling and data validation
- **`createSuccessResponse(text)`** - Returns `{ content: [{ type: 'text', text }] }`
- **`createErrorResponse(message)`** - Returns error response with `isError: true`
- **`getComponentData()`** - Returns `{ version, components, pageTemplate }`

## Error Handling Pattern

```typescript
handler: withErrorHandling(async (input) => {
  // Expected failures - return error response
  if (!input.valid) {
    return createErrorResponse('Validation failed');
  }
  
  // Unexpected failures - throw (caught by withErrorHandling)
  if (!data.critical) {
    throw new Error('Critical data missing');
  }
  
  return createSuccessResponse(result);
})
```

## Notes

- All imports must use `.js` extensions (ESM requirement)
- Component lookup needs type assertion: `data.components[name as keyof typeof data.components]`
- `components.json` is generated - run `npm run build:data` to regenerate
