# govuk-frontend-mcp

MCP server exposing GOV.UK Frontend components and page templates as resources.

## Structure

```
src/
├── index.ts              # Server - registers resources
├── resources/            # Resource handlers
├── utils/tool-helpers.ts # Shared utilities
└── data/components.json  # Generated data (don't edit)

scripts/build-data.ts     # Extracts data from govuk-frontend package
```

## Commands

```bash
npm run build:data    # Extract component data
npm run build         # build:data + compile TypeScript
npm run dev           # Run in development
```

## Available Resources

- `govuk://components` - List all available components
- `govuk://component/{name}` - Get specific component details
- `govuk://page-template` - Get the base page template

## Adding a New Resource

**1. Create `src/resources/my-resource.ts`:**

```typescript
import { getComponentData } from '../utils/tool-helpers.js';

export function handleMyResource(param?: string) {
  const data = getComponentData();
  
  // Your logic here
  
  return {
    contents: [
      {
        uri: 'govuk://my-resource',
        mimeType: 'text/plain',
        text: 'Result text'
      }
    ]
  };
}
```

**2. Register in `src/index.ts`:**

```typescript
import { handleMyResource } from './resources/my-resource.js';

// Add to resource registration
server.registerResource(
  'govuk://my-resource',
  {
    description: 'What this resource provides',
    mimeType: 'text/plain'
  }
);

// Add to read handler
server.onReadResource(async (request) => {
  // ... existing cases
  
  if (request.uri === 'govuk://my-resource') {
    return handleMyResource();
  }
  
  throw new Error(`Unknown resource: ${request.uri}`);
});
```

**3. Build:**
```bash
npm run build
```

## Utilities (`src/utils/tool-helpers.ts`)

- **`getComponentData()`** - Returns `{ version, components, pageTemplate }`

## Notes

- All imports must use `.js` extensions (ESM requirement)
- Component lookup needs type assertion: `data.components[name as keyof typeof data.components]`
- `components.json` is generated - run `npm run build:data` to regenerate
- Errors thrown in handlers will be returned to the client automatically
