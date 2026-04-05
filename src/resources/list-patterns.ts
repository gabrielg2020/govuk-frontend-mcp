import { getPatternData } from '../utils/tool-helpers.js';

export function handlePatternList() {
  const data = getPatternData();
  const names = Object.keys(data.patterns);

  if (names.length === 0) {
    throw new Error('No patterns found. Run `npm run build:patterns` to generate pattern data.');
  }

  const grouped: Record<string, string[]> = {};

  for (const name of names) {
    const pattern = data.patterns[name as keyof typeof data.patterns];
    const theme = ('theme' in pattern ? pattern.theme : undefined) || 'Unthemed';
    if (!grouped[theme]) grouped[theme] = [];
    grouped[theme].push(`- ${name} — ${pattern.description}`);
  }

  const themed = Object.entries(grouped)
    .filter(([theme]) => theme !== 'Unthemed')
    .map(([theme, lines]) => `${theme}\n${lines.join('\n')}`)
    .join('\n\n');

  const unthemed = grouped['Unthemed']
    ? `\nUnthemed\n${grouped['Unthemed'].join('\n')}`
    : '';

  const content = [
    `GOV.UK Design System Patterns (${data.version}) - ${names.length} patterns:`,
    '',
    themed + unthemed
  ].join('\n');

  return {
    contents: [
      {
        uri: 'govuk://patterns',
        mimeType: 'text/plain',
        text: content
      }
    ]
  };
}
