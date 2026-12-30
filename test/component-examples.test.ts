import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatMacroCall, selectExamples } from '../scripts/component-examples.js';
import type { Fixture } from '../scripts/component-examples.js';
import componentData from '../src/data/components.json' with { type: 'json' };
import { formatExamples, handleComponentGet } from '../src/resources/get-component.js';

const FALLBACK = /No example is available for this component/;
const OLD_PLACEHOLDER = /(["'])\w+ value\1|\{# optional #\}/;

function fixture(name: string, options: Fixture['options'], extra: Partial<Fixture> = {}): Fixture {
  return { name, options, hidden: false, description: '', ...extra };
}

describe('component text', () => {
  for (const component of Object.values(componentData.components)) {
    it(`gives ${component.name} real examples or the fallback`, () => {
      const { contents: [{ text }] } = handleComponentGet(component.name);
      const section = text.slice(text.indexOf('### Examples'));
      assert.doesNotMatch(section, OLD_PLACEHOLDER);

      if (component.examples.length === 0) {
        assert.match(section, FALLBACK);
        return;
      }

      assert.ok(section.includes(`{% from "${component.importPath}" import ${component.macroName} %}`));
      for (const { name, code } of component.examples) {
        assert.ok(section.includes(`{# ${name} #}\n${code}`), `${name} is not shown`);
        assert.ok(code.startsWith(`{{ ${component.macroName}({`) && code.endsWith('}) }}'), code);
      }
    });
  }

  it('shows a real button example', () => {
    const { contents: [{ text }] } = handleComponentGet('button');
    assert.ok(text.includes('{{ govukButton({\n  text: "Save and continue"\n}) }}'), text);
  });

  it('says so when a component has no examples', () => {
    assert.match(formatExamples({ macroName: 'govukThing', importPath: 'thing/macro.njk', examples: [] }), FALLBACK);
  });
});

describe('formatMacroCall', () => {
  it('nests values, quotes keys only where needed and escapes strings', () => {
    const call = formatMacroCall('govukThing', {
      html: '<a href="#">It\'s</a>\n<p>C:\\</p>',
      items: [{ checked: true }, null],
      attributes: { 'data-foo': '"bar"' },
      empty: {}
    });

    assert.equal(call, String.raw`{{ govukThing({
  html: "<a href=\"#\">It's</a>
<p>C:\\</p>",
  items: [
    {
      checked: true
    },
    null
  ],
  attributes: {
    "data-foo": '"bar"'
  },
  empty: {}
}) }}`);
  });
});

describe('selectExamples', () => {
  it('puts the default first, then an error, then described variants', () => {
    const names = selectExamples('govukThing', [
      fixture('small', { text: 'a', classes: 'small' }),
      fixture('described', { text: 'a', classes: 'described' }, { description: 'A variant' }),
      fixture('error', { text: 'a', errorMessage: { text: 'b' } }),
      fixture('default', { text: 'a' })
    ]).map(({ name }) => name);

    assert.deepEqual(names, ['default', 'error', 'described', 'small']);
  });

  it('leaves out hidden, repeated, oversized and review-app-only fixtures', () => {
    const examples = selectExamples('govukThing', [
      fixture('default', { text: 'a' }),
      fixture('hidden', { html: 'a' }, { hidden: true }),
      fixture('repeated', { text: 'b' }),
      fixture('oversized', { html: 'a'.repeat(5000) }),
      fixture('hover', { classes: ':hover' })
    ]);

    assert.deepEqual(examples.map(({ name }) => name), ['default']);
  });
});
