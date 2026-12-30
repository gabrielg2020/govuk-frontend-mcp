import { getEntrySummaries } from '../services/catalogue.js';
import { getComponentData } from '../utils/tool-helpers.js';

export function handleComponentList() {
  const components: Record<string, { macroName: string }> = getComponentData().components;
  const summaries = getEntrySummaries('component');

  if (summaries.length === 0) {
    throw new Error('No components found. Run `npm run build:data` to generate component data.');
  }

  const content = [
    `GOV.UK Frontend - ${summaries.length} components:`,
    '',
    ...summaries.map(({ name, description }) =>
      `- ${name} (${components[name].macroName}) — ${description}`
    )
  ].join('\n');

  return {
    contents: [
      {
        uri: 'govuk://components',
        mimeType: 'text/plain',
        text: content
      }
    ]
  };
}
