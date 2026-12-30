# AI code of conduct

You can use AI tools to contribute to this project. A human must check and test every change before it is merged.

The person who opens a pull request is responsible for everything in it, however it was written.

## Checked by a human

Someone who understands the change must read it. They must:

- read the whole diff, not a summary of it
- be able to explain what the change does and why it is needed

## Tested by a human

A person must run the change and look at the result. They must:

- run `npm run typecheck`, `npm test` and `npm run build`
- if the server's behaviour changes, [run the server from the checkout in an MCP client](README.md#development) and try the change

Passing automated tests or an AI review does not replace either step. An AI tool cannot do these steps for you.

## Automated pull requests

The same rules apply to the weekly data refresh and Dependabot pull requests. No person opens these, so the person who merges one is responsible for it.

- **Data refresh:** read the changes to `src/data/`, then look up some of the changed entries in an MCP client.
- **Dependabot:** read the diff and the release notes for each update, then run the checks above.
