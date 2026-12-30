import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseMacroOptions } from '../scripts/component-options.js';

describe('parseMacroOptions', () => {
  it('returns the options unchanged', () => {
    const options = [{ name: 'text', type: 'string', required: true, description: 'Text', isComponent: false }];
    assert.deepEqual(parseMacroOptions(JSON.stringify(options)), options);
  });

  it('rejects invalid JSON', () => {
    assert.throws(() => parseMacroOptions('[{'), SyntaxError);
  });

  it('rejects options that are missing or not a list', () => {
    for (const source of ['[]', '{}', 'null']) {
      assert.throws(() => parseMacroOptions(source), /does not list any options/);
    }
  });

  it('rejects options without a name', () => {
    assert.throws(() => parseMacroOptions('[{ "type": "string" }]'), /option without a name/);
  });
});
