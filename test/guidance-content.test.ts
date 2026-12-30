import assert from 'node:assert/strict';
import { afterEach, describe, it, mock } from 'node:test';
import {
  assertComplete,
  fetchFiles,
  fetchSources,
  listSourcePaths,
  mapWithLimit,
  parseExample,
  parseMacroArgs,
  renderColourTable,
  renderHtmlTable,
  restoreContent
} from '../scripts/guidance-content.js';
import guidanceData from '../src/data/component-guidance.json' with { type: 'json' };
import patternData from '../src/data/patterns.json' with { type: 'json' };
import styleData from '../src/data/styles.json' with { type: 'json' };
import { searchGovuk } from '../src/services/search.js';

const EXAMPLE_CALL = '{{ example({ group: "patterns", item: "names", example: "default", html: true, nunjucks: true, open: false}) }}';
const EXAMPLE_PATH = 'src/patterns/names/default/index.njk';
const EXAMPLE_SOURCE = [
  '---',
  'title: "Default – Names"',
  'layout: layout-example.njk',
  '---',
  '',
  '{% extends "example-wrappers/full-page.njk" %}',
  '',
  '{% from "govuk/components/input/macro.njk" import govukInput %}',
  '',
  '{{ govukInput({',
  '  label: {',
  '    text: "Full name"',
  '  },',
  '  id: "full-name"',
  '}) }}',
  ''
].join('\n');

const unchanged = (page: string): string => page;

describe('generated guidance', () => {
  const pages = Object.entries({
    component: guidanceData.components,
    pattern: patternData.patterns,
    style: styleData.styles
  }).flatMap(([type, entries]) => Object.entries(entries).map(([name, { content }]) => ({ type, name, content })));

  for (const { type, name, content } of pages) {
    it(`has restored content and balanced fences in the ${name} ${type}`, () => {
      assert.doesNotMatch(content, /\[Table:|\[Details:|\[Example: |@@RESTORED/);

      const fences = content.match(/^```.*$/gm) ?? [];
      fences.forEach((fence, index) => assert.match(fence, index % 2 === 0 ? /^```\w+$/ : /^```$/));
      assert.equal(fences.length % 2, 0);

      for (const [pointer] of content.matchAll(/^\[(?:Visual example|Example too long)[^\n]*/gm)) {
        assert.match(pointer, /https:\/\/design-system\.service\.gov\.uk\/[\w/-]+\/\]$/);
      }
    });
  }

  it('keeps code samples out of the searched text', () => {
    assert.equal(searchGovuk('visually hidden')[0].type, 'component');
  });
});

describe('parseMacroArgs', () => {
  it('reads Nunjucks object literals', () => {
    assert.deepEqual(
      parseMacroArgs(`{ open: false, "size": 2, set: colours.functional, html: "<a href=\\"/a\\">x: y,\n</a>", items: ['it "is"',], }`),
      { open: false, size: 2, set: 'colours.functional', html: '<a href="/a">x: y,\n</a>', items: ['it "is"'] }
    );
  });

  it('rejects anything it cannot read', () => {
    assert.throws(() => parseMacroArgs('{ text: name | upper }'));
  });
});

describe('listSourcePaths', () => {
  it('finds examples, partials and colour data', () => {
    const page = [
      EXAMPLE_CALL,
      '{{ example({ group: "styles", item: "page-template", example: "custom", customCode: true }) }}',
      '{% include "_notice.njk" %}',
      '{{ colourTable({ colourSet: colours.palette })}}'
    ].join('\n');

    assert.deepEqual(listSourcePaths(page), [
      EXAMPLE_PATH,
      'src/styles/page-template/custom/code.njk',
      'views/partials/_notice.njk',
      'data/colours.json'
    ]);
  });

  it('ignores code samples', () => {
    assert.deepEqual(listSourcePaths(`\`\`\`njk\n${EXAMPLE_CALL}\n\`\`\``), []);
  });
});

describe('parseExample', () => {
  it('removes front matter and website layouts, and shortens simple objects', () => {
    assert.deepEqual(parseExample(EXAMPLE_SOURCE), {
      title: 'Default – Names',
      code: [
        '{% from "govuk/components/input/macro.njk" import govukInput %}',
        '',
        '{{ govukInput({',
        '  label: { text: "Full name" },',
        '  id: "full-name"',
        '}) }}'
      ].join('\n')
    });
  });

  it('keeps the GOV.UK Frontend template', () => {
    const code = '{% extends "govuk/template.njk" %}\n\n{% block content %}{% endblock %}';
    assert.equal(parseExample(`---\ntitle: Page\n---\n\n${code}\n`).code, code);
  });

  it('leaves long objects, scripts and CSS alone', () => {
    const code = [
      `{{ govukInput({\n  hint: "${'x'.repeat(100)}"\n}) }}`,
      'function run() {\n  initAll()\n}',
      'a {\n  color: red;\n}'
    ].join('\n');
    assert.equal(parseExample(code).code, code);
  });
});

describe('restoreContent', () => {
  const sources = new Map([[EXAMPLE_PATH, EXAMPLE_SOURCE]]);

  it('puts an example in place and protects it from cleaning', () => {
    const stripNunjucks = (page: string): string => page.replace(/\{[{%][\s\S]*?[%}]\}/g, '');
    const content = restoreContent(`Before\n${EXAMPLE_CALL}\nAfter {{ title }}`, sources, stripNunjucks);

    assert.match(content, /^Before\n\n```njk\n\{% from /);
    assert.match(content, /\}\) \}\}\n```\n\nAfter $/);
  });

  it('shows a repeated example once', () => {
    const content = restoreContent(`${EXAMPLE_CALL}\n${EXAMPLE_CALL}`, sources, unchanged);
    assert.equal(content.match(/```njk/g)?.length, 1);
    assert.match(content, /```\n\n\[Same example as above: Default – Names\]$/);
  });

  it('marks plain HTML as HTML', () => {
    const html = '<p class="govuk-body">Text</p>';
    assert.equal(restoreContent(EXAMPLE_CALL, new Map([[EXAMPLE_PATH, html]]), unchanged), `\`\`\`html\n${html}\n\`\`\``);
  });

  it('links to an example that is too long', () => {
    const long = new Map([[EXAMPLE_PATH, `---\ntitle: Long\n---\n${'<p>Text</p>\n'.repeat(1000)}`]]);
    assert.equal(
      restoreContent(EXAMPLE_CALL, long, unchanged),
      '[Example too long to include: Long, https://design-system.service.gov.uk/patterns/names/default/]'
    );
  });

  it('links to an example that the website shows without code', () => {
    const call = '{{ example({ group: "patterns", item: "names", example: "default", html: false }) }}';
    assert.equal(
      restoreContent(call, sources, unchanged),
      '[Visual example without code: Default – Names, https://design-system.service.gov.uk/patterns/names/default/]'
    );
  });

  it('turns a notice partial into a blockquote', () => {
    const partial = '{{- govukInsetText({\n  html: "<p>One</p>\n  <p><a href=\\"/two/\\">Two</a>.</p>"\n}) }}';
    assert.equal(
      restoreContent('{% include "_notice.njk" %}\n\nText', new Map([['views/partials/_notice.njk', partial]]), unchanged),
      '> One\n> \n> [Two](/two/).\n\nText'
    );
  });

  it('renders a govukTable call', () => {
    const table = '{{ govukTable({ caption: "Sizes", head: [{ text: "Class" }, { text: "Size" }], rows: [[{ html: "<code>a</code>" }, { text: "1|2" }]] }) }}';
    assert.equal(
      restoreContent(table, new Map(), unchanged),
      '**Sizes**\n\n| Class | Size |\n| --- | --- |\n| `a` | 1\\|2 |'
    );
  });

  it('fails when a source is missing', () => {
    assert.throws(() => restoreContent(EXAMPLE_CALL, new Map(), unchanged), /Missing design system source: src\/patterns\/names/);
  });
});

describe('tables', () => {
  it('converts an HTML table', () => {
    const html = '<table><thead><tr><th scope="col">Unit</th><th>Size</th></tr></thead><tbody><tr>\n<th scope="row">1</th>\n<td class="x">5px</td></tr></tbody></table>';
    assert.equal(renderHtmlTable(html), '| Unit | Size |\n| --- | --- |\n| 1 | 5px |');
  });

  it('rejects an HTML table with uneven rows', () => {
    assert.throws(() => renderHtmlTable('<table><tr><th>A</th></tr><tr><td>1</td><td>2</td></tr></table>'), /Unsupported HTML table/);
  });

  it('leaves out hidden colours and groups', () => {
    const colours = JSON.stringify({
      functional: {
        Text: [{ name: 'text', colour: '#111111', notes: 'For text' }, { name: 'old', colour: '#222222', hidden: true }],
        Print: [{ name: 'print', colour: '#000000' }]
      }
    });
    assert.equal(
      renderColourTable('{ colourSet: colours.functional, hiddenGroups: ["Print"] }', colours),
      '| Group | Name | Colour | Notes |\n| --- | --- | --- | --- |\n| Text | `text` | `#111111` | For text |'
    );
    assert.throws(() => renderColourTable('{ colourSet: colours.other }', colours), /Unknown colour set/);
  });
});

describe('fetching', () => {
  afterEach(() => mock.restoreAll());

  it('keeps results in order within the concurrency limit', async () => {
    let active = 0;
    let highest = 0;
    const results = await mapWithLimit([3, 1, 2, 0], 2, async delay => {
      highest = Math.max(highest, ++active);
      await new Promise(resolve => setTimeout(resolve, delay));
      active--;
      return delay * 10;
    });

    assert.deepEqual(results, [30, 10, 20, 0]);
    assert.equal(highest, 2);
  });

  it('fetches each source once at the given commit', async () => {
    const fetchMock = mock.method(globalThis, 'fetch', async () => new Response('code'));
    const sources = await fetchSources('abc123', [EXAMPLE_CALL, EXAMPLE_CALL]);

    assert.deepEqual([...sources], [[EXAMPLE_PATH, 'code']]);
    assert.deepEqual(fetchMock.mock.calls.map(call => call.arguments), [
      [`https://raw.githubusercontent.com/alphagov/govuk-design-system/abc123/${EXAMPLE_PATH}`]
    ]);
  });

  it('fails when an example cannot be fetched', async () => {
    mock.method(globalThis, 'fetch', async () => new Response('', { status: 404 }));
    await assert.rejects(fetchSources('abc123', [EXAMPLE_CALL]), /src\/patterns\/names\/default\/index\.njk: HTTP 404/);
  });

  it('names every file that is missing, empty or unreachable', async () => {
    mock.method(globalThis, 'fetch', async (url: string) => {
      if (url.endsWith('missing.md')) return new Response('', { status: 404 });
      if (url.endsWith('empty.md')) return new Response(' \n');
      if (url.endsWith('offline.md')) throw new TypeError('fetch failed');
      return new Response('content');
    });

    await assert.rejects(fetchFiles('abc123', ['missing.md', 'fine.md', 'empty.md', 'offline.md']), {
      message: [
        '3 of 4 files could not be fetched at abc123:',
        '- empty.md: file is empty',
        '- missing.md: HTTP 404',
        '- offline.md: fetch failed'
      ].join('\n')
    });
  });
});

describe('assertComplete', () => {
  const page = { title: 'Names', content: 'Ask for names' };

  it('accepts pages with a title and content', () => {
    assert.doesNotThrow(() => assertComplete('patterns', { names: page }));
  });

  it('rejects an empty collection', () => {
    assert.throws(() => assertComplete('patterns', {}), /No patterns found/);
  });

  it('names every page without a title or content', () => {
    assert.throws(
      () => assertComplete('styles', { names: page, colour: { ...page, title: '' }, layout: { ...page, content: ' ' } }),
      /Missing title or content in styles: colour, layout$/
    );
  });
});
