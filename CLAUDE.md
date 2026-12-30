# govuk-frontend-mcp

MCP server exposing GOV.UK Frontend components, Design System patterns and styles as tools and resources.

## Structure

```
src/
├── index.ts                    # Server - registers resources and tools
├── resources/                  # Resource handlers, one file per resource
├── tools/                      # One file per tool - schema, handler, registration
├── services/
│   ├── catalogue.ts            # Name, title and description of every entry
│   └── search.ts               # Search and ranking, independent of the transport
├── utils/
│   ├── tool-helpers.ts         # Data access and tool responses
│   ├── lookup.ts               # Finds an entry by name, with not-found errors
│   ├── guidance-pages.ts       # Maps component names to guidance page names
│   └── markdown.ts             # Code block and heading helpers
└── data/                       # Generated JSON (don't edit)

test/                           # node:test tests, some run against the server over stdio

scripts/
├── build-data.ts               # Extracts components from the govuk-frontend package
├── build-patterns.ts           # Fetches patterns from GitHub (alphagov/govuk-design-system)
├── build-styles.ts             # Fetches styles from the same repository
├── build-component-guidance.ts # Fetches component guidance from the same repository
└── print-refresh-summary.ts    # Pull request summary for the scheduled data refresh
```

The other files in `scripts/` are modules used by these.

## Commands

```bash
npm run build                                # clean + compile TypeScript, using the committed data
npm run typecheck                            # Type-check src/, scripts/ and test/ without emitting
npm test                                     # Run the tests
npm run dev                                  # Run in development
npm run build:all-data                       # Refresh every file in src/data/ (takes no arguments)
npm run build:data -- <version>              # Components (optionally install govuk-frontend@<version> first, unsaved)
npm run build:patterns -- <branch>           # Patterns (defaults to main)
npm run build:styles -- <branch>             # Styles (defaults to main)
npm run build:component-guidance -- <branch> # Component guidance (defaults to main)
```

Note: the `--` separator before the argument is required — without it, npm swallows the argument and it never reaches the script.

CI (`.github/workflows/ci.yml`) runs `typecheck`, `test` and `build` on the minimum supported and current LTS Node versions. `prepublishOnly` runs the same three steps, so releases contain the committed data.

`.github/workflows/refresh-data.yml` refreshes the data weekly and opens or updates one pull request from `feat/refresh-design-system-data`. It owns `govuk-frontend` updates within the current major version, because the package and `components.json` must change together.

The data scripts send `GITHUB_TOKEN`, if set, to `api.github.com` only. They exit with an error that names every page or component that is missing, empty or invalid, and leave their data file unchanged.

## Available Resources

- `govuk://components` - List all available components
- `govuk://component/{name}` - Get specific component details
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
import type { ReadResourceResult } from '@modelcontextprotocol/sdk/types.js';
import { getComponentData } from '../utils/tool-helpers.js';

export function handleMyResource(): ReadResourceResult {
  const { version } = getComponentData();

  return {
    contents: [
      {
        uri: 'govuk://my-resource',
        mimeType: 'text/plain',
        text: `Built from govuk-frontend ${version}`
      }
    ]
  };
}
```

**2. Register it in `src/index.ts`, next to the other resources:**

```typescript
import { handleMyResource } from './resources/my-resource.js';

server.registerResource(
  'my-resource',
  'govuk://my-resource',
  {
    description: 'What this resource provides',
    mimeType: 'text/plain'
  },
  async () => handleMyResource()
);
```

For a resource with a `{name}` in its URI, see `registerEntries` in `src/index.ts`.

## Utilities (`src/utils/tool-helpers.ts`)

- **`getComponentData()`** - Returns `{ version, components, pageTemplate }`
- **`getComponentGuidanceData()`** - Returns `{ version, branch, commit, components }`
- **`getComponentGuidance(componentName)`** - Returns a component's guidance page, or `undefined` if it has none
- **`getPatternData()`** - Returns `{ version, branch, commit, patterns }`
- **`getStyleData()`** - Returns `{ version, branch, commit, styles }`
- **`createSuccessResponse(text)`** and **`createErrorResponse(message)`** - Build tool results

## Notes

- All imports must use `.js` extensions (ESM requirement)
- Look entries up by name with `findEntry` from `src/utils/lookup.ts`
- Every data script except `build:data` needs network access
- Component text shows guidance first. An example from the fixtures is only added if it uses an option that no example above it uses
- Guidance examples come from the design system's own example files. A repeated example is shown once, and one that is too long or has no code becomes a link. A failed example fetch fails the build
- Search ignores fenced code in guidance, so example code does not affect ranking
- `build:component-guidance` lists components without a guidance page and pages without a component; add renamed pages to `src/utils/guidance-pages.ts`
- Errors thrown in resource handlers are returned to the client automatically. `get_govuk` catches them and returns an error result
