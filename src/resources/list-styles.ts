import { getStyleData } from '../utils/tool-helpers.js';

export function handleStyleList() {
  const data = getStyleData();
  const names = Object.keys(data.styles);

  if (names.length === 0) {
    throw new Error('No styles found. Run `npm run build:styles` to generate style data.');
  }

  const grouped: Record<string, { name: string; description: string; order?: number }[]> = {};

  for (const name of names) {
    const style = data.styles[name as keyof typeof data.styles];
    const theme = ('theme' in style ? style.theme : undefined) || 'Unthemed';
    if (!grouped[theme]) grouped[theme] = [];
    grouped[theme].push({
      name,
      description: style.description,
      order: 'order' in style ? style.order : undefined
    });
  }

  for (const entries of Object.values(grouped)) {
    entries.sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity));
  }

  const themed = Object.entries(grouped)
    .filter(([theme]) => theme !== 'Unthemed')
    .map(([theme, entries]) => {
      const lines = entries.map(e => `- ${e.name} — ${e.description}`);
      return `${theme}\n${lines.join('\n')}`;
    })
    .join('\n\n');

  const unthemed = grouped['Unthemed']
    ? `\nUnthemed\n${grouped['Unthemed'].map(e => `- ${e.name} — ${e.description}`).join('\n')}`
    : '';

  const content = [
    `GOV.UK Design System Styles (${data.version}) - ${names.length} styles:`,
    '',
    themed + unthemed
  ].join('\n');

  return {
    contents: [
      {
        uri: 'govuk://styles',
        mimeType: 'text/plain',
        text: content
      }
    ]
  };
}
