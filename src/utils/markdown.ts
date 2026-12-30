const CODE_BLOCK_PATTERN = /(^```[\s\S]*?^```)/gm;

export function stripCode(markdown: string): string {
  return markdown.replace(CODE_BLOCK_PATTERN, '');
}

export function extractCode(markdown: string): string {
  return (markdown.match(CODE_BLOCK_PATTERN) ?? []).join('\n');
}

// Moves headings down so that they sit below a level 3 heading, leaving code samples alone
export function nestHeadings(markdown: string): string {
  return markdown
    .split(CODE_BLOCK_PATTERN)
    .map((part, index) => index % 2 === 1 ? part : part.replace(/^(?=#{2,4} )/gm, '##'))
    .join('');
}
