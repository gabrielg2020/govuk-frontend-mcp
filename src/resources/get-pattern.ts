import { formatSource } from '../utils/guidance-pages.js';
import { findEntry } from '../utils/lookup.js';
import { getPatternData } from '../utils/tool-helpers.js';

export function handlePatternGet(name: string) {
  if (!name || typeof name !== 'string') {
    throw new Error('Pattern name is required and must be a string');
  }

  const data = getPatternData();
  const { key, entry: pattern } = findEntry('Pattern', data.patterns, name);

  const content = [
    `## ${pattern.title}`,
    // Retired patterns have no description, and their pages no longer exist
    ...(pattern.description ? [formatSource('patterns', key)] : []),
    pattern.description,
    '',
    'theme' in pattern && pattern.theme ? `Theme: ${pattern.theme}` : '',
    '',
    pattern.content
  ].filter(Boolean).join('\n');

  return {
    contents: [
      {
        uri: `govuk://pattern/${key}`,
        mimeType: 'text/plain',
        text: content
      }
    ]
  };
}
