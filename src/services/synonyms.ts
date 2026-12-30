import type { EntryType } from './catalogue.js';

type EntryKey = `${EntryType}/${string}`;

// Common terms that upstream aliases miss. Only add a term if the entry's own guidance covers it
export const SYNONYMS: Record<EntryKey, string[]> = {
  'component/accordion': ['collapsible'],
  'component/details': ['collapsible'],
  'component/service-navigation': ['navbar'],
  'pattern/confirm-a-phone-number': ['text message', 'one-time passcode'],
  'pattern/dates': ['date picker'],
  'pattern/navigate-a-service': ['search box', 'search bar'],
  'pattern/page-not-found-pages': ['404 error'],
  'pattern/problem-with-the-service-pages': ['500 error'],
  // Its guidance recommends a simple step indicator and advises against a full stepper
  'pattern/question-pages': ['stepper'],
  'style/type-scale': ['font size']
};
