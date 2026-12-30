import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { EntryType } from '../src/services/catalogue.js';
import { searchGovuk } from '../src/services/search.js';
import { SYNONYMS } from '../src/services/synonyms.js';
import { isRetired } from '../src/utils/guidance-pages.js';
import { getComponentData, getComponentGuidance, getPatternData } from '../src/utils/tool-helpers.js';

function findRank(query: string, type: EntryType, name: string): number {
  const index = searchGovuk(query).findIndex(result => result.type === type && result.name === name);
  return index === -1 ? Infinity : index + 1;
}

function assertRank(query: string, type: EntryType, name: string, worstRank: number): void {
  const rank = findRank(query, type, name);
  const found = searchGovuk(query).map(result => `${result.type} ${result.name}`).join(', ');
  assert.ok(rank <= worstRank, `Expected ${type} ${name} in the top ${worstRank} for "${query}", got: ${found || 'nothing'}`);
}

// Use a worst rank of 3 where other entries are also good answers
const EXPECTATIONS: [query: string, type: EntryType, name: string, worstRank: number][] = [
  ['multi-line text box', 'component', 'textarea', 1],
  ['list box', 'component', 'select', 1],
  ['combobox', 'component', 'select', 1],
  ['radio button group', 'component', 'radios', 1],
  ['show and hide text', 'component', 'details', 3],
  ['success message', 'component', 'notification-banner', 1],
  ['warning', 'component', 'warning-text', 1],
  ['cookie consent', 'component', 'cookie-banner', 3],
  ['task list', 'component', 'task-list', 1],
  ['upload a document', 'component', 'file-upload', 1],
  ['summary card', 'component', 'summary-list', 1],
  ['date', 'component', 'date-input', 3],
  ['date of birth', 'component', 'date-input', 3],
  ['datepicker', 'pattern', 'dates', 1],
  ['stepper', 'pattern', 'question-pages', 1],
  ['progress bar', 'pattern', 'question-pages', 3],
  ['start page', 'pattern', 'start-using-a-service', 3],
  ['404 page', 'pattern', 'page-not-found-pages', 1],
  ['500 error', 'pattern', 'problem-with-the-service-pages', 3],
  ['form validation', 'pattern', 'validation', 1],
  ['postcode lookup', 'pattern', 'addresses', 1],
  ['credit card payment', 'pattern', 'payment-card-details', 1],
  ['ask for gender', 'pattern', 'equality-information', 1],
  ['security code by text message', 'pattern', 'confirm-a-phone-number', 3],
  ['leave a page quickly', 'pattern', 'exit-a-page-quickly', 1],
  ['color', 'style', 'colour', 1],
  ['font size', 'style', 'type-scale', 3],
  ['two column layout', 'style', 'layout', 1]
];

describe('search relevance', () => {
  for (const [query, type, name, worstRank] of EXPECTATIONS) {
    it(`finds the ${name} ${type} for "${query}"`, () => {
      assertRank(query, type, name, worstRank);
    });
  }

  it('finds every component by its upstream aliases', () => {
    for (const name of Object.keys(getComponentData().components)) {
      const aliases = getComponentGuidance(name)?.aliases?.split(',') ?? [];
      for (const alias of aliases) assertRank(alias.trim(), 'component', name, 3);
    }
  });

  it('finds every entry with synonyms by those synonyms', () => {
    for (const [key, synonyms] of Object.entries(SYNONYMS)) {
      const [type, name] = key.split('/') as [EntryType, string];
      for (const synonym of synonyms) assertRank(synonym, type, name, 3);
    }
  });

  it('finds retired pages first by name', () => {
    for (const [name, page] of Object.entries(getPatternData().patterns)) {
      if (isRetired(page)) assertRank(name, 'pattern', name, 1);
    }
  });
});
