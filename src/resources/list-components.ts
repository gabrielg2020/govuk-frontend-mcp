import { getComponentData } from '../utils/tool-helpers.js';

export function handleComponentList() {
  const data = getComponentData();
  const names = Object.keys(data.components);

  if (names.length === 0) {
    throw new Error('No components found. Run `npm run build:data` to generate component data.');
  }

  const content = [
    `GOV.UK Frontend v${data.version} - ${names.length} components:`,
    '',
    names.map(n => `- ${n} (${data.components[n as keyof typeof data.components].macroName})`).join('\n')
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
