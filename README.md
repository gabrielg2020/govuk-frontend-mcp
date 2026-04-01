# govuk-frontend-mcp

MCP server exposing GOV.UK Frontend components and page templates.

> **Note:** This is an unofficial, third-party tool and is not affiliated with or endorsed by GOV.UK or the UK Government.

## Setup

```bash
npm install
npm run build
```

## Commands

```bash
npm run dev          # Run in development mode
npm run build        # Build the project
npm start            # Start the MCP server
```

## Available MCP Tools

### `list_components`
List all available GOV.UK Frontend components with their macro names.

### `get_component`
Get the Nunjucks macro signature, all options, and a working example for a specific component.

**Parameters:**
- `name` (string): Component name, e.g. "button", "header", "error-summary"

### `get_page_template`
Get the GOV.UK Frontend base Nunjucks page template with all available blocks and template variables annotated.

---

Built with 💻 by Gabriel Guimaraes
