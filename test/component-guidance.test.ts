import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { cleanMarkdown, parseFrontmatter } from '../scripts/guidance-builder.js';
import componentData from '../src/data/components.json' with { type: 'json' };
import { handleComponentGet, selectExtraExamples } from '../src/resources/get-component.js';
import { searchGovuk } from '../src/services/search.js';
import { nestHeadings, stripCode } from '../src/utils/markdown.js';
import { getComponentGuidance } from '../src/utils/tool-helpers.js';

const NO_GUIDANCE = 'The GOV.UK Design System has no guidance page for this component.';

function getText(name: string): string {
  return handleComponentGet(name).contents[0].text;
}

describe('parseFrontmatter', () => {
  it('keeps colons in values, skips empty values and keeps rules in the body', () => {
    assert.deepEqual(parseFrontmatter('---\ntitle: Dates: a guide\naliases:\n---\n\nBefore\n\n---\n\nAfter\n'), {
      frontmatter: { title: 'Dates: a guide' },
      body: 'Before\n\n---\n\nAfter'
    });
  });

  it('treats a page without frontmatter as body only', () => {
    assert.deepEqual(parseFrontmatter('Only prose'), { frontmatter: {}, body: 'Only prose' });
  });
});

describe('cleanMarkdown', () => {
  it('removes imports and quotes inset text', () => {
    const page = '{% from "_example.njk" import example %}\n\n{% call govukInsetText() %}\nOne\n\nTwo\n{% endcall %}\n';
    assert.equal(cleanMarkdown(page), '> One\n> \n> Two');
  });
});

describe('nestHeadings', () => {
  it('moves headings down two levels but leaves code alone', () => {
    const page = '## How it works\n\n```njk\n## not a heading\n```\n\n#### Detail\n\n#hashtag';
    assert.equal(nestHeadings(page), '#### How it works\n\n```njk\n## not a heading\n```\n\n###### Detail\n\n#hashtag');
  });
});

describe('selectExtraExamples', () => {
  const options = [
    { name: 'text', description: '' },
    { name: 'label', description: '', params: [{ name: 'isPageHeading', description: '' }] }
  ];
  const plain = { name: 'plain', code: '{{ govukThing({\n  text: "Other"\n}) }}' };
  const nested = { name: 'nested', code: '{{ govukThing({\n  label: {\n    isPageHeading: true\n  }\n}) }}' };

  it('keeps only examples with an option that has not been shown', () => {
    const guidance = 'Set isPageHeading: true.\n\n```njk\n{{ govukThing({ text: "One", label: {} }) }}\n```';
    assert.deepEqual(selectExtraExamples([plain, nested], options, guidance), [nested]);
    assert.deepEqual(selectExtraExamples([nested, { ...nested, name: 'repeat' }], options, guidance), [nested]);
  });

  it('keeps every example when guidance has no code', () => {
    assert.deepEqual(selectExtraExamples([plain, nested], options, 'Prose'), [plain, nested]);
  });
});

describe('component text', () => {
  for (const name of Object.keys(componentData.components)) {
    const guidance = getComponentGuidance(name);

    it(`${guidance ? 'shows the guidance' : 'says there is no guidance'} for ${name}`, () => {
      const text = getText(name);
      assert.equal(text.includes(NO_GUIDANCE), !guidance);
      assert.equal(text.includes('\n### Guidance\n'), Boolean(guidance));
      if (guidance) assert.ok(text.indexOf('\n### Guidance\n') < text.indexOf('\n### Options\n'));

      const sections = stripCode(text).match(/^#{1,3} .*/gm) ?? [];
      const expected = [`## ${componentData.components[name as keyof typeof componentData.components].macroName}`];
      if (guidance) expected.push('### Guidance');
      expected.push('### Options');
      const [last] = sections.slice(expected.length);
      assert.deepEqual(sections.slice(0, expected.length), expected);
      assert.equal(sections.length - expected.length, last ? 1 : 0);
      if (last) assert.equal(last, guidance ? '### More examples' : '### Examples');
    });
  }

  it('finds guidance published under a different name', () => {
    assert.equal(getComponentGuidance('input')?.title, 'Text input');
  });
});

describe('component search', () => {
  for (const [name, { macroName }] of Object.entries(componentData.components)) {
    it(`puts ${name} first for its own names`, () => {
      for (const query of [name, macroName, getComponentGuidance(name)?.title ?? name]) {
        const [first] = searchGovuk(query);
        assert.deepEqual([first.type, first.name], ['component', name], query);
      }
    });
  }

  it('shows the upstream description, or the macro when there is no guidance', () => {
    assert.equal(searchGovuk('radios')[0].description, getComponentGuidance('radios')?.description);
    assert.equal(searchGovuk('hint')[0].description, 'GOV.UK Frontend component (govukHint Nunjucks macro)');
  });
});
