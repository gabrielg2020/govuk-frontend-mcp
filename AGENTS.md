# govuk-frontend-mcp

MCP server exposing GOV.UK Frontend components and GOV.UK Design System patterns and styles as tools and resources. It is published to npm. [README.md](README.md) describes the tools and resources for users, except `govuk://version`, which returns version metadata as JSON.

## Human checks

Follow the [AI code of conduct](AI_CODE_OF_CONDUCT.md). A human must check and test every change before it is merged.

You are not that human. You can run commands and report the results, but you cannot do the human check or the human test. Never say or imply that either was done, including in commit messages and pull requests. Tell the person what they still need to check and test. Leave the checkboxes in the pull request template unticked.

## Before you finish

Run `npm run typecheck`, `npm test` and `npm run build`, and report any failure.

## Conventions

- Use conventional commits for commit messages and pull request titles, such as `fix: correct the page template notes`
- Name branches after the type of change, such as `feat/component-guidance` or `fix/page-template-notes`
- Use British English in code, comments and documentation
- Indent with 2 spaces
- Use `.js` extensions in relative imports, except for JSON files. ESM needs them
- Do not use `any`
- Do not add dependencies without asking
- Never edit `src/data/` by hand. Regenerate it with the data scripts

## Structure

```
src/
├── index.ts                    # Server - registers resources and tools
├── resources/                  # Resource handlers, one file per resource
├── tools/                      # One file per tool - schema, handler, registration
├── services/
│   ├── catalogue.ts            # Name, title and description of every entry
│   ├── search.ts               # Search and ranking, independent of the transport
│   └── synonyms.ts             # Hand-written search terms that upstream aliases miss
├── utils/
│   ├── tool-helpers.ts         # Data access and tool responses
│   ├── lookup.ts               # Finds an entry by name, with not-found errors
│   ├── guidance-pages.ts       # Guidance page names and links, and which pages are retired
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
npm run typecheck                            # type-check src/, scripts/ and test/ without emitting
npm test                                     # run the tests
npm run dev                                  # run the server with tsx, no build step
npm run build:all-data                       # refresh every file in src/data/ (takes no arguments)
npm run build:data -- <version>              # components (installs govuk-frontend@<version> first if given, unsaved)
npm run build:patterns -- <branch>           # patterns (defaults to main)
npm run build:styles -- <branch>             # styles (defaults to main)
npm run build:component-guidance -- <branch> # component guidance (defaults to main)
```

After `build:data` with a version, run `npm ci` to go back to the pinned version.

## Data scripts

- They need network access, except `build:data` without a version
- They send `GITHUB_TOKEN`, if set, to `api.github.com` only
- If a page, example or component cannot be fetched or processed, they exit with an error that names it and leave their data file unchanged
- `build:component-guidance` lists components without a guidance page and pages without a component. Add renamed pages to `src/utils/guidance-pages.ts`

## Server behaviour

- `serveStdio` supports clients on the 2026-07-28 MCP specification and on older versions. `createServer` runs once as a startup check, then again when a client connects, so keep it free of side effects
- `registerEntries` turns the not-found errors from `findEntry` into the invalid params error (`-32602`) that the specification requires. Any other error in a resource handler becomes an internal error
- The server instructions in `src/index.ts` say when to look things up, because some clients show the model only these and the tool names at first. Keep them short, with the most important sentence first
- `get_govuk` reuses the resource handlers, so change formatting there
- Look entries up by name with `findEntry` from `src/utils/lookup.ts`. Components can also be found by the name of their guidance page, such as `text-input` for `input`
- Errors thrown in resource handlers are returned to the client automatically. `get_govuk` catches them and returns an error result
- In search, name and title matches outrank description matches, which outrank body matches. A whole alias ranks just below a name or title that matches as many words
- Retired pattern pages, which only point to a replacement, rank last unless the query is their exact name or title. Their replacements are also found by the old title. `isRetired` in `src/utils/guidance-pages.ts` identifies them by their missing theme
- Only add a term to `src/services/synonyms.ts` if the entry's own guidance covers it
- Search ignores fenced code in guidance, so example code does not affect ranking
- Component text shows guidance first. If there is guidance, an example from the fixtures is only added if it uses an option that no example above it uses
- Guidance examples come from the design system's own example files. A repeated example is shown once. One that is too long or has no code becomes a link

## Adding a tool

Export a `register...(server)` function from a new file in `src/tools/`, and call it from `createServer` in `src/index.ts`.

## Adding a resource

**1. Create `src/resources/my-resource.ts`:**

```typescript
import type { ReadResourceResult } from '@modelcontextprotocol/server';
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

**2. Register it in `createServer` in `src/index.ts`, next to the other resources:**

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

## CI and the weekly refresh

`.github/workflows/ci.yml` runs `typecheck`, `test` and `build` on the minimum supported and current LTS Node versions, then runs `test/protocol.test.ts` against the compiled server, by setting `SERVER_ENTRY`. `prepublishOnly` runs the same three scripts, so releases contain the committed data.

`.github/workflows/refresh-data.yml` refreshes the data weekly and opens or updates one pull request from `feat/refresh-design-system-data`. Each refresh rebuilds that branch, so do not add commits to it. The workflow owns `govuk-frontend` updates within the current major version, because the package and `components.json` must change together.

## Releasing

The [Versioning](README.md#versioning) section of the README says what counts as a breaking change.

Release Please keeps a release PR open with the next version and `CHANGELOG.md`. Merging it creates the tag and GitHub release, then publishes to npm through trusted publishing (`.github/workflows/release-please.yml`). Don't bump the version or edit `CHANGELOG.md` by hand.

- `feat`, `fix`, `perf`, `revert` and breaking changes appear in the changelog. Other types are hidden and don't trigger a release
- Below 1.0.0, features and breaking changes bump the minor version, and fixes the patch version
- To choose a version, such as 1.0.0, squash-merge a PR with exactly one commit whose message ends with a `Release-As: 1.0.0` footer. The footer is ignored in a PR with several commits
- If publishing fails, fix the cause and re-run only the `publish` job, within 30 days. Re-running all jobs skips publishing, because the release already exists
- npm matches the workflow filename, so renaming `release-please.yml` means adding a new trusted publisher
