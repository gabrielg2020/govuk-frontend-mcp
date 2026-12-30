import { buildGuidance, cleanMarkdown } from './guidance-builder.js';

await buildGuidance({
  kind: 'patterns',
  outputFile: 'patterns.json',
  clean: cleanMarkdown,
  getExtraFields: ({ theme }) => theme ? { theme } : {}
});
