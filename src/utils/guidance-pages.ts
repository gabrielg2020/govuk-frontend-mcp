export type GuidancePage = { content: string; theme?: string };

const SITE_URL = 'https://design-system.service.gov.uk';

// Components whose guidance page has a different name in the design system
const RENAMED_PAGES: Record<string, string> = {
  input: 'text-input'
};

export function getGuidancePageName(componentName: string): string {
  return RENAMED_PAGES[componentName] ?? componentName;
}

// Upstream leaves retired pages, which only point to their replacements, out of its themed navigation.
// A missing theme is a safer sign than a missing description, which could be an oversight on a live page
export function isRetired({ theme }: GuidancePage): boolean {
  return !theme;
}

export function formatSource(section: 'components' | 'patterns' | 'styles', pageName: string): string {
  return `Source: ${SITE_URL}/${section}/${pageName}/`;
}
