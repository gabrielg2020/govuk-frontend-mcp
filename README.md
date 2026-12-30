# govuk-frontend-mcp

[![npm version](https://img.shields.io/npm/v/govuk-frontend-mcp.svg)](https://www.npmjs.com/package/govuk-frontend-mcp)

An MCP server that exposes GOV.UK Frontend components and GOV.UK Design System patterns and styles as tools and resources.

> **Note:** This is an unofficial, third-party tool and is not affiliated with or endorsed by GOV.UK or the UK Government.

## Setup

You need Node.js 22.12 or later. There is nothing to clone or build: `npx` downloads the published package and runs it.

For Claude Code, run:

```bash
claude mcp add govuk-frontend -- npx -y govuk-frontend-mcp
```

For other MCP clients, add the server to the client's config file (for Claude Desktop this is `claude_desktop_config.json`; many other clients use the same shape), then restart the client:

```json
{
  "mcpServers": {
    "govuk-frontend": {
      "command": "npx",
      "args": ["-y", "govuk-frontend-mcp"]
    }
  }
}
```

Then try asking:

- "Build a GOV.UK page in Nunjucks that asks for a date of birth, with an error message."
- "Which GOV.UK Design System pattern should I use to ask for an address?"

## What's covered

Data is pulled from two independent sources, each with its own release cadence:

- **Component options and examples** come from the [`govuk-frontend`](https://www.npmjs.com/package/govuk-frontend) npm package.
- **Component guidance, patterns and styles** come from the [`alphagov/govuk-design-system`](https://github.com/alphagov/govuk-design-system) GitHub repository, from the `main` branch by default.

These are separate projects with separate versioning — do not expect a single version number to describe both.

## Available tools

Models can call these by themselves to look things up. The tools need version 0.2.0 or later; earlier versions only have resources.

- `search_govuk` — search components, patterns and styles by keyword. Takes a `query` and returns up to five matches, best first.
- `get_govuk` — get one component, pattern or style. Takes a `type` (`component`, `pattern` or `style`) and a `name`, and returns the same text as the matching resource.

## Available resources

- `govuk://components` — list all components
- `govuk://component/{name}` — get a specific component (guidance, macro import, options, examples)
- `govuk://patterns` — list all Design System patterns
- `govuk://pattern/{name}` — get a specific pattern
- `govuk://styles` — list all Design System styles
- `govuk://style/{name}` — get a specific style. `govuk://style/page-template` additionally includes the annotated GOV.UK Frontend Nunjucks page template.

## What's not covered

Sass design tokens, component JavaScript behaviours and GOV.UK Service Manual content are out of scope.

## Versioning

This project follows [Semantic Versioning](https://semver.org/). From 1.0.0, these only change in a major version:

- tool names and their inputs
- resource addresses, such as `govuk://component/{name}`
- the fields in `govuk://version`
- the minimum Node.js version

New tools, optional inputs and fields can arrive in a minor version.

These can change in any version, so do not write code that relies on them:

- the wording and layout of the text that tools and resources return
- the order of search results
- which components, patterns and styles exist, and their names, because these come from GOV.UK

## Development

To run the server from a checkout, using Node.js 22.12 or later:

```bash
git clone https://github.com/gabrielg2020/govuk-frontend-mcp.git
cd govuk-frontend-mcp
npm install
npm run build
```

The build step compiles TypeScript using the data committed in `src/data/`, so it needs no network access. Run it before starting the server.

To use your checkout in an MCP client, set `command` to `node` and `args` to the absolute path of the compiled server:

```json
{
  "mcpServers": {
    "govuk-frontend": {
      "command": "node",
      "args": ["/absolute/path/to/govuk-frontend-mcp/dist/index.js"]
    }
  }
}
```

### Other commands

```bash
npm run dev         # run the server with tsx, no build step
npm run start       # run the compiled server from dist/
npm run typecheck   # type-check src/, scripts/ and test/ without emitting
npm test            # run the tests, including a smoke test of the server over stdio
```

CI runs the type-check, tests and build on every pull request and push to `main`. Publishing to npm runs the same steps first. Both use the committed data rather than refetching it.

## Refreshing the data

```bash
npm run build:all-data   # refresh components, patterns, styles and component guidance in src/data/
```

This uses the `govuk-frontend` version in `node_modules` and the `main` branch of `govuk-design-system`, so run `npm ci` first. Everything except the components needs network access. Review and commit the changes to `src/data/`, then run `npm run build`.

If any page or component cannot be fetched or processed, the command stops with an error that names each one, and leaves that data file unchanged. Files refreshed earlier in the same run keep their new data.

GitHub limits anonymous API requests by IP address. If you hit that limit, set `GITHUB_TOKEN` and the scripts will use it for `api.github.com` only.

### Scheduled refresh

The [Refresh data](.github/workflows/refresh-data.yml) workflow runs every Tuesday morning, and on demand from the Actions tab. It updates `govuk-frontend` within its current major version, rebuilds the data, runs the checks, then opens or updates a single pull request from `feat/refresh-design-system-data`. It does nothing if only the upstream commit changed. If a check fails, the run fails and the pull request is left as it was.

- The workflow can only open pull requests if **Settings > Actions > General > Allow GitHub Actions to create and approve pull requests** is on.
- To run CI on the pull request, select **Approve workflows to run** on it.
- New major versions of `govuk-frontend` are mentioned in the pull request but need a manual upgrade.

### Using a different version or branch

`build:all-data` takes no arguments. To use another version or branch, run the individual scripts:

```bash
npm run build:data -- 6.1.0       # build components from govuk-frontend@6.1.0
npm run build:patterns -- v5      # fetch patterns from the v5 branch
npm run build:styles -- v5        # fetch styles from the v5 branch
npm run build:component-guidance -- v5   # fetch component guidance from the v5 branch
```

`build:data` installs the requested version with `npm install --no-save --no-package-lock`, so your `package.json` is not modified. Run `npm ci` afterwards to go back to the pinned version.

## Contributing

AI tools are allowed, but a human must check and test every change before it is merged. Read the [AI code of conduct](AI_CODE_OF_CONDUCT.md) before you open a pull request.

Instructions for coding agents are in [AGENTS.md](AGENTS.md).

## Licence

This project is licensed under the MIT License - see [LICENCE.md](LICENCE.md) for details.

It includes content from `govuk-frontend` and the GOV.UK Design System, which have their own licences - see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

---

Built with 💻 by Gabriel Guimaraes

