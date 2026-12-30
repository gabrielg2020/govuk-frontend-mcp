import { getEntrySummaries } from '../services/catalogue.js';
import { getPatternData } from '../utils/tool-helpers.js';

export function handlePatternList() {
  const data = getPatternData();
  const summaries = getEntrySummaries('pattern');

  if (summaries.length === 0) {
    throw new Error('No patterns found. Run `npm run build:patterns` to generate pattern data.');
  }

  const grouped: Record<string, string[]> = {};

  for (const { name, description } of summaries) {
    const pattern = data.patterns[name as keyof typeof data.patterns];
    const theme = ('theme' in pattern ? pattern.theme : undefined) || 'Unthemed';
    if (!grouped[theme]) grouped[theme] = [];
    grouped[theme].push(`- ${name} — ${description}`);
  }

  const themed = Object.entries(grouped)
    .filter(([theme]) => theme !== 'Unthemed')
    .map(([theme, lines]) => `${theme}\n${lines.join('\n')}`)
    .join('\n\n');

  const unthemed = grouped['Unthemed']
    ? `\nUnthemed\n${grouped['Unthemed'].join('\n')}`
    : '';

  const content = [
    `GOV.UK Design System Patterns - ${summaries.length} patterns:`,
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
