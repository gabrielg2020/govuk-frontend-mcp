import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import componentData from '../src/data/components.json' with { type: 'json' };
import guidanceData from '../src/data/component-guidance.json' with { type: 'json' };
import patternData from '../src/data/patterns.json' with { type: 'json' };
import styleData from '../src/data/styles.json' with { type: 'json' };
import { handleComponentList } from '../src/resources/list-components.js';
import { handlePatternList } from '../src/resources/list-patterns.js';
import { handleStyleList } from '../src/resources/list-styles.js';

const LISTS = { components: handleComponentList, patterns: handlePatternList, styles: handleStyleList };
const VERSION_DETAILS: string[] = [
  componentData.version,
  guidanceData.branch,
  guidanceData.commit,
  patternData.branch,
  patternData.commit,
  styleData.branch,
  styleData.commit
];

describe('list resources', () => {
  for (const [kind, handler] of Object.entries(LISTS)) {
    it(`leaves version details out of the ${kind} list`, () => {
      const { contents: [{ text }] } = handler();
      // Descriptions are upstream prose, where a branch name such as "main" can be an ordinary word
      const ownText = text.split('\n').filter(line => !line.startsWith('- ')).join('\n');

      for (const detail of VERSION_DETAILS) {
        assert.ok(!ownText.includes(detail), `"${detail}" is shown in: ${ownText}`);
      }
    });
  }
});
