import componentData from '../src/data/components.json' with { type: 'json' };
import { getGuidancePageName } from '../src/utils/guidance-pages.js';
import { buildGuidance, cleanMarkdown } from './guidance-builder.js';

const pageNames = await buildGuidance({
  kind: 'components',
  outputFile: 'component-guidance.json',
  clean: cleanMarkdown,
  getExtraFields: ({ aliases }) => aliases ? { aliases } : {}
});

const componentNames = Object.keys(componentData.components);
const expectedPages = componentNames.map(getGuidancePageName);
const withoutPage = componentNames.filter(name => !pageNames.includes(getGuidancePageName(name)));
const withoutComponent = pageNames.filter(name => !expectedPages.includes(name));

if (withoutPage.length > 0) console.log('Components without a guidance page:', withoutPage.join(', '));
if (withoutComponent.length > 0) console.log('Guidance pages without a component:', withoutComponent.join(', '));
