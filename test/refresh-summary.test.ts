import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { summariseRefresh } from '../scripts/refresh-summary.js';
import type { DataSnapshot } from '../scripts/refresh-summary.js';

const OLD_COMMIT = 'a'.repeat(40);
const NEW_COMMIT = 'b'.repeat(40);

function createSnapshot(commit: string, overrides: Partial<DataSnapshot> = {}): DataSnapshot {
  return {
    'components.json': { version: '6.6.0', components: { button: { options: [] } }, pageTemplate: 'template' },
    'component-guidance.json': { version: 'main', commit, components: { button: { content: 'Button' } } },
    'patterns.json': { version: 'main', commit, patterns: { names: { content: 'Names' }, dates: { content: 'Dates' } } },
    'styles.json': { version: 'main', commit, styles: { colour: { content: 'Colour' } } },
    ...overrides
  };
}

const before = createSnapshot(OLD_COMMIT);

describe('summariseRefresh', () => {
  it('is empty when nothing or only the commit changed', () => {
    assert.equal(summariseRefresh(before, createSnapshot(OLD_COMMIT), '6.6.0'), '');
    assert.equal(summariseRefresh(before, createSnapshot(NEW_COMMIT), '7.0.0'), '');
  });

  it('names added, removed and changed entries and links to the upstream changes', () => {
    const summary = summariseRefresh(before, createSnapshot(NEW_COMMIT, {
      'patterns.json': { version: 'main', commit: NEW_COMMIT, patterns: { names: { content: 'New' }, emails: { content: 'Emails' } } }
    }), '6.6.0');

    assert.match(summary, /### `src\/data\/patterns\.json`\n\n- Added: `emails`\n- Removed: `dates`\n- Changed: `names`\n/);
    assert.match(summary, /No content changes in `components\.json`, `component-guidance\.json`, `styles\.json`\./);
    assert.equal(summary.split(`/compare/${OLD_COMMIT}...${NEW_COMMIT}`).length, 2);
    assert.match(summary, /`govuk-frontend`: 6\.6\.0 \(no change\)/);
    assert.doesNotMatch(summary, /New major version/);
  });

  it('reports a new govuk-frontend version even when its components are the same', () => {
    const summary = summariseRefresh(before, createSnapshot(OLD_COMMIT, {
      'components.json': { ...before['components.json'], version: '6.10.0', pageTemplate: 'new' }
    }), '10.0.0');

    assert.match(summary, /`govuk-frontend`: 6\.6\.0 to 6\.10\.0/);
    assert.match(summary, /- The page template changed/);
    assert.match(summary, /`govuk-frontend` 10\.0\.0 is available/);
    assert.match(summary, /`govuk-design-system`: aaaaaaa \(no change\)/);
  });
});
