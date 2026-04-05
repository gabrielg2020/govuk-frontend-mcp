import { getPatternData } from '../utils/tool-helpers.js';

export function handlePatternGet(name: string) {
  if (!name || typeof name !== 'string') {
    throw new Error('Pattern name is required and must be a string');
  }

  const data = getPatternData();
  const normalised = name.toLowerCase().trim().replace(/\s+/g, '-');
  const pattern = data.patterns[normalised as keyof typeof data.patterns];

  if (!pattern) {
    const allPatterns = Object.keys(data.patterns);
    const close = allPatterns
      .filter(k => k.includes(normalised) || normalised.includes(k));

    const message = close.length
      ? `Pattern "${name}" not found. Did you mean: ${close.join(', ')}?`
      : `Pattern "${name}" not found. Available patterns: ${allPatterns.join(', ')}`;

    throw new Error(message);
  }

  const content = [
    `## ${pattern.title}`,
    pattern.description,
    '',
    'theme' in pattern && pattern.theme ? `Theme: ${pattern.theme}` : '',
    '',
    pattern.content
  ].filter(Boolean).join('\n');

  return {
    contents: [
      {
        uri: `govuk://pattern/${normalised}`,
        mimeType: 'text/plain',
        text: content
      }
    ]
  };
}
