const SITE_URL = 'https://design-system.service.gov.uk';

// Components whose guidance page has a different name in the design system
const RENAMED_PAGES: Record<string, string> = {
  input: 'text-input'
};

export function getGuidancePageName(componentName: string): string {
  return RENAMED_PAGES[componentName] ?? componentName;
}

export function formatSource(section: 'components' | 'patterns' | 'styles', pageName: string): string {
  return `Source: ${SITE_URL}/${section}/${pageName}/`;
}
