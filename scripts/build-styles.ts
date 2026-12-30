import { buildGuidance, quoteInsetText, removeImports } from './guidance-builder.js';
import type { Frontmatter } from './guidance-builder.js';

function cleanMarkdown(body: string): string {
  // Keep the contents of {% raw %} blocks as they are: these are code samples
  return body
    .split(/\{%-?\s*raw\s*-?%\}\n?([\s\S]*?)\{%-?\s*endraw\s*-?%\}\n?/)
    .map((part, index) => index % 2 === 1 ? part : cleanNunjucks(part))
    .join('')
    .trim();
}

function cleanNunjucks(source: string): string {
  // 1. Remove {% from ... %} import lines
  let cleaned = removeImports(source);

  // 3. Extract text from simple Nunjucks component calls like {{ govukInsetText({ text: "..." }) }}
  cleaned = cleaned.replace(
    /\{\{\s*govukInsetText\(\s*\{[\s\S]*?text\s*:\s*"([^"]*)"[\s\S]*?\}\s*\)\s*\}\}/g,
    (_match, text: string) => `> ${text}`
  );

  // 3b. Convert {% call govukInsetText() %} blocks into blockquotes
  cleaned = quoteInsetText(cleaned);

  // 3c. Convert page template option groups and options into headings
  cleaned = cleaned.replace(
    /^\{%-?\s*call\(options\)\s*nunjucksOptions\("([^"]*)"\)\s*-?%\}\n?/gm,
    (_match, title: string) => `#### ${title}\n\n`
  );
  cleaned = cleaned.replace(
    /^\{%-?\s*call\s+addNunjucksOption\(options, '(\w+)', '(\w+)'\)\s*-?%\}\n?/gm,
    (_match, name: string, type: string) => `##### \`${name}\` (${type})\n\n`
  );
  cleaned = cleaned.replace(/^\{%-?\s*endcall\s*-?%\}\n?/gm, '');

  // 5. Strip {% set variableName %}...{% endset %} blocks (multiline)
  cleaned = cleaned.replace(/\{%-?\s*set\s+\w+\s*-?%\}[\s\S]*?\{%-?\s*endset\s*-?%\}\s*\n?/g, '');

  // 6. Strip {{ govukDetails(...) }} macro calls
  cleaned = cleaned.replace(
    /\{\{\s*govukDetails\([\s\S]*?\)\s*\}\}/g,
    '[Details: see Design System]'
  );

  // 7b. Strip HTML comments
  cleaned = cleaned.replace(/<!--[\s\S]*?-->\s*\n?/g, '');

  // 8. Strip any remaining {{ ... }} Nunjucks expressions
  cleaned = cleaned.replace(/\{\{[\s\S]*?\}\}/g, '');

  // 8b. Strip any remaining {% ... %} Nunjucks block tags
  cleaned = cleaned.replace(/^\{%-?[\s\S]*?-?%\}\s*\n?/gm, '');

  // 9. Clean up excessive blank lines (3+ newlines to 2)
  cleaned = cleaned.replace(/\n{3,}/g, '\n\n');

  return cleaned;
}

function getExtraFields({ theme, order }: Frontmatter): { theme?: string; order?: number } {
  const position = parseInt(order ?? '', 10);
  return {
    ...(theme && { theme }),
    ...(!isNaN(position) && { order: position })
  };
}

await buildGuidance({
  kind: 'styles',
  outputFile: 'styles.json',
  clean: cleanMarkdown,
  getExtraFields
});
