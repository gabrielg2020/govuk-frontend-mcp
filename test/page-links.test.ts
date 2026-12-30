import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import guidanceData from '../src/data/component-guidance.json' with { type: 'json' };
import componentData from '../src/data/components.json' with { type: 'json' };
import patternData from '../src/data/patterns.json' with { type: 'json' };
import styleData from '../src/data/styles.json' with { type: 'json' };
import { handleComponentGet } from '../src/resources/get-component.js';
import { handlePatternGet } from '../src/resources/get-pattern.js';
import { handleStyleGet } from '../src/resources/get-style.js';
import { isRetired } from '../src/utils/guidance-pages.js';

const SITE = 'https://design-system.service.gov.uk';

function getText(result: ReturnType<typeof handleComponentGet>): string {
  return result.contents[0].text;
}

function listSources(text: string): string[] {
  return text.split('\n').filter(line => line.startsWith('Source: '));
}

function assertSource(text: string, url: string): void {
  assert.equal(text.split('\n')[1], `Source: ${url}`);
  assert.equal(listSources(text).length, 1);
}

describe('page links', () => {
  for (const name of Object.keys(componentData.components)) {
    const page = name === 'input' ? 'text-input' : name;
    const hasPage = page in guidanceData.components;

    it(`${hasPage ? 'links' : 'does not link'} the ${name} component to a page`, () => {
      const text = getText(handleComponentGet(name));
      if (hasPage) assertSource(text, `${SITE}/components/${page}/`);
      else assert.deepEqual(listSources(text), []);
    });
  }

  for (const name of ['hint', 'label']) {
    it(`has no link for ${name}, which has no guidance page`, () => {
      assert.ok(!getText(handleComponentGet(name)).includes(`${SITE}/components/${name}/`));
    });
  }

  for (const [name, page] of Object.entries(patternData.patterns)) {
    it(`${isRetired(page) ? 'does not link' : 'links'} the ${name} pattern to a page`, () => {
      const text = getText(handlePatternGet(name));
      if (isRetired(page)) assert.deepEqual(listSources(text), []);
      else assertSource(text, `${SITE}/patterns/${name}/`);
    });
  }

  it('tells retired pages by their missing theme, not a missing description', () => {
    const page = { title: 'Page', description: '', content: 'Guidance' };
    assert.equal(isRetired(page), true);
    assert.equal(isRetired({ ...page, theme: 'Pages' }), false);
  });

  it('has no link for a retired pattern', () => {
    assert.ok(!getText(handlePatternGet('start-pages')).includes(`${SITE}/patterns/start-pages/`));
  });

  for (const name of Object.keys(styleData.styles)) {
    it(`links the ${name} style to its page`, () => {
      assertSource(getText(handleStyleGet(name)), `${SITE}/styles/${name}/`);
    });
  }
});
