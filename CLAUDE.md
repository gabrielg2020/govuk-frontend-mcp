# govuk-frontend-mcp

MCP server exposing GOV.UK Frontend components, Design System patterns and styles as tools and resources.

## Structure

```
src/
├── index.ts              # Server - registers resources and tools
├── resources/            # Resource handlers
├── tools/                # One file per tool - schema, handler, registration
├── services/search.ts    # Search and ranking, independent of the transport
├── utils/tool-helpers.ts # Shared utilities
├── utils/guidance-pages.ts # Maps components to guidance pages with a different name
├── utils/markdown.ts     # Code block and heading helpers for guidance
├── data/components.json  # Generated data (don't edit)
├── data/component-guidance.json # Generated data (don't edit)
├── data/patterns.json    # Generated data (don't edit)
└── data/styles.json      # Generated data (don't edit)

test/                     # node:test tests, run against the server over stdio

scripts/component-examples.ts # Selects and formats component examples from govuk-frontend fixtures
scripts/component-options.ts  # Parses and validates component macro options
scripts/guidance-content.ts   # Fetches and renders the examples, tables and notices in design system pages
scripts/guidance-builder.ts   # Shared fetch, parse and write flow for the three guidance scripts
scripts/refresh-summary.ts    # Compares two sets of data and describes the changes
scripts/print-refresh-summary.ts # Prints that summary for the refresh pull request, or nothing if there are no changes
scripts/build-data.ts     # Extracts data from govuk-frontend package
scripts/build-patterns.ts # Fetches pattern data from GitHub (alphagov/govuk-design-system, main branch)
scripts/build-styles.ts   # Fetches style data from GitHub (alphagov/govuk-design-system, main branch)
scripts/build-component-guidance.ts # Fetches component guidance from GitHub (alphagov/govuk-design-system, main branch)
```

## Commands

```bash
npm run clean                         # Remove the dist/ directory
npm run build:data -- <version>       # Extract component data from node_modules (optionally install govuk-frontend@<version> first, unsaved)
npm run build:patterns -- <branch>    # Fetch pattern data from GitHub (defaults to main)
npm run build:styles -- <branch>      # Fetch style data from GitHub (defaults to main)
npm run build:component-guidance -- <branch> # Fetch component guidance from GitHub (defaults to main)
npm run build:all-data                # Refresh all four data files (runs the four scripts above, takes no arguments)
npm run build                         # clean + compile TypeScript from the committed data, no network access
npm run typecheck                     # Type-check src/, scripts/ and test/ without emitting
npm test                              # Run the tests, including smoke tests of the server over stdio
npm run dev                           # Run in development
```

Note: the `--` separator before the branch argument is required — without it, npm swallows the argument and it never reaches the script.

CI (`.github/workflows/ci.yml`) runs `typecheck`, `test` and `build` on the minimum supported and current LTS Node versions. `prepublishOnly` runs the same three steps, so releases contain the committed data.

`.github/workflows/refresh-data.yml` refreshes the data weekly and opens or updates one pull request from `feat/refresh-design-system-data`. It owns `govuk-frontend` updates within the current major version, because the package and `components.json` must change together.

The data scripts send `GITHUB_TOKEN`, if set, to `api.github.com` only. They exit with an error that names every page or component that is missing, empty or invalid, and leave their data file unchanged.

## Available Resources

- `govuk://components` - List all available components
- `govuk://component/{name}` - Get a component's guidance, options and examples
- `govuk://patterns` - List all available Design System patterns
- `govuk://pattern/{name}` - Get specific pattern guidance
- `govuk://styles` - List all available Design System styles
- `govuk://style/{name}` - Get specific style guidance (`govuk://style/page-template` includes the annotated Nunjucks template)
- `govuk://version` - Version metadata for the server, components package and design-system branches and commits

## Available Tools

- `search_govuk` - Ranked keyword search across components, patterns and styles. Name and title matches always outrank description matches, which outrank body matches
- `get_govuk` - Get one component, pattern or style by `type` and `name`. Reuses the resource handlers, so change formatting there

Register new tools from `src/index.ts` with a `register...(server)` function exported from `src/tools/`.

## Releasing

Release Please keeps a release PR open with the next version and `CHANGELOG.md`. Merging it creates the tag and GitHub release, then publishes to npm through trusted publishing (`.github/workflows/release-please.yml`). Don't bump the version or edit `CHANGELOG.md` by hand.

- `feat`, `fix`, `perf`, `revert` and breaking changes appear in the changelog. Other types are hidden and don't trigger a release
- Below 1.0.0, features and breaking changes bump the minor version, and fixes the patch version
- To choose a version, such as 1.0.0, squash-merge a PR with exactly one commit whose message ends with a `Release-As: 1.0.0` footer. The footer is ignored in a PR with several commits
- If publishing fails, fix the cause and re-run only the `publish` job, within 30 days. Re-running all jobs skips publishing, because the release already exists
- npm matches the workflow filename, so renaming `release-please.yml` means adding a new trusted publisher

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
- **`getComponentGuidanceData()`** - Returns `{ version, branch, commit, components }`, keyed by guidance page name
- **`getComponentGuidance(name)`** - Returns the guidance page for a component, or `undefined` if it has none
- **`getPatternData()`** - Returns `{ version, patterns }`
- **`getStyleData()`** - Returns `{ version, styles }`

## Notes

- All imports must use `.js` extensions (ESM requirement)
- Component lookup needs type assertion: `data.components[name as keyof typeof data.components]`
- `components.json` is generated - run `npm run build:data` to regenerate
- `patterns.json` is generated - run `npm run build:patterns` to regenerate (requires network access)
- `component-guidance.json` is generated - run `npm run build:component-guidance` to regenerate (requires network access). It lists components without a guidance page and pages without a component; add renamed pages to `src/utils/guidance-pages.ts`
- Component guidance, pattern and style data is fetched from the `main` branch of `alphagov/govuk-design-system`
- `styles.json` is generated - run `npm run build:styles` to regenerate (requires network access)
- Component text shows guidance first. An example from the fixtures is only added if it uses an option that no example above it uses
- Guidance examples come from the design system's own example files. A repeated example is shown once, and one that is too long or has no code becomes a link. A failed example fetch fails the build
- Search ignores fenced code in guidance, so example code does not affect ranking
- Errors thrown in handlers will be returned to the client automatically
