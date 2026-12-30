// Components whose guidance page has a different name in the design system
const RENAMED_PAGES: Record<string, string> = {
  input: 'text-input'
};

export function getGuidancePageName(componentName: string): string {
  return RENAMED_PAGES[componentName] ?? componentName;
}
