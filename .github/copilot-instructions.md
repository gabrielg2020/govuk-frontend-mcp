# Copilot instructions

This is a TypeScript MCP server for GOV.UK Frontend components and GOV.UK Design System patterns and styles.

Read [AGENTS.md](../AGENTS.md) for the full instructions. The most important rules are:

- Never edit `src/data/` by hand. The scripts in `scripts/` generate it.
- Never edit `CHANGELOG.md` or the version by hand. Release Please updates them.
- Use `.js` extensions in relative imports, except for JSON files.
- Do not use `any`.
- Do not add dependencies without asking.
- Use British English and 2-space indentation.
- Use conventional commits for commit messages and pull request titles.
- Run `npm run typecheck`, `npm test` and `npm run build` before finishing.
- A human must check and test every change before it is merged. You cannot do this for them, so never claim that it was done.
