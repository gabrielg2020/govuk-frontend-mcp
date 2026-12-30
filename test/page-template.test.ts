import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import componentData from '../src/data/components.json' with { type: 'json' };
import { handleStyleGet } from '../src/resources/get-style.js';

const NOTE_LINE = /^ *\{# (\w+): (.*) #\}\n/gm;

const template = componentData.pageTemplate;
const templateCode = template.replace(/\{#.*?#\}/gs, '');
const { contents: [{ text }] } = handleStyleGet('page-template');
const fence = '```nunjucks\n';
const annotated = text.slice(text.lastIndexOf(fence) + fence.length, text.lastIndexOf('\n```'));
const notes = [...annotated.matchAll(NOTE_LINE)].map(([, block, note]) => ({ block, note }));

function blockNames(source: string): string[] {
  return [...source.matchAll(/\{%-?\s*block\s+(\w+)/g)].map(([, block]) => block);
}

describe('annotated page template', () => {
  it('gives every block exactly one note, in template order', () => {
    const blocks = blockNames(templateCode);
    assert.ok(blocks.length > 0, 'no blocks found');
    assert.deepEqual(notes.map(({ block }) => block), blocks);
  });

  it('puts each note directly above the line holding its block, at the same indentation', () => {
    const lines = annotated.split('\n');
    lines.forEach((line, index) => {
      const [, indent, block] = line.match(/^( *)\{# (\w+): /) ?? [];
      if (!block) return;

      const target = lines.slice(index + 1).find(candidate => !/^ *\{# \w+: /.test(candidate)) ?? '';
      assert.ok(blockNames(target).includes(block), `${block} is not on the line below its note`);
      assert.equal(target.match(/^ */)?.[0], indent, `${block} note is indented differently`);
    });
  });

  it('only mentions variables the template uses', () => {
    const variables = notes.flatMap(({ note }) => [...note.matchAll(/`(\w+)`/g)].map(([, name]) => name));
    assert.ok(variables.length > 0, 'no variables documented');
    for (const variable of variables) {
      assert.match(templateCode, new RegExp(`\\b${variable}\\b`));
    }
  });

  it('is the original template once the notes are removed', () => {
    assert.equal(annotated.replace(NOTE_LINE, ''), template);
  });
});
