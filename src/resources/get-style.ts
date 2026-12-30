import { formatSource } from '../utils/guidance-pages.js';
import { findEntry } from '../utils/lookup.js';
import { getStyleData, getComponentData } from '../utils/tool-helpers.js';

const BLOCK_ANNOTATIONS: Record<string, string> = {
  pageTitle: 'Text inside <title>, not the element itself; set `pageTitleLang` for its lang attribute',
  head: 'Extra <head> content, such as stylesheets and <meta> tags',
  headIcons: 'Replaces all the icon links and the web manifest link',
  bodyStart: 'Before the skip link and header; use for a cookie banner',
  govukSkipLink: 'Replaces the skip link, which targets #main-content',
  skipLink: 'Deprecated, use govukSkipLink',
  header: 'Replaces the whole <header> element and the blocks inside it',
  headerStart: 'Start of <header>, before the GOV.UK header',
  govukHeader: 'Replaces only the GOV.UK header component',
  govukServiceNavigation: 'Rendered only if `serviceName` is set, linked if `serviceUrl` is too; override to add navigation items',
  headerEnd: 'End of <header>, after the service navigation; use for a phase banner',
  container: 'Replaces the width container and everything in it, including <main>',
  containerStart: 'Inside the width container, before <main>; use for back links and breadcrumbs',
  beforeContent: 'Deprecated, use containerStart',
  main: 'Replaces the <main> element but not its width container; keep id="main-content" for the skip link',
  content: 'Page content, inside <main>; the block most pages need',
  containerEnd: 'Inside the width container, after <main>',
  footer: 'Replaces the whole <footer> element and the blocks inside it',
  footerStart: 'Start of <footer>, before the GOV.UK footer',
  govukFooter: 'Replaces only the GOV.UK footer component',
  footerEnd: 'End of <footer>, after the GOV.UK footer',
  bodyEnd: 'Just before </body>; use for scripts'
};

// Notes go on their own line above the block's line: a block can start mid-line, as pageTitle does inside <title>.
function annotateTemplate(template: string): string {
  return template
    .split('\n')
    .flatMap((line: string): string[] => {
      const indent = line.slice(0, line.length - line.trimStart().length);
      const notes = [...line.matchAll(/\{%-?\s*block\s+(\w+)/g)]
        .map(([, block]) => block)
        .filter(block => block in BLOCK_ANNOTATIONS)
        .map(block => `${indent}{# ${block}: ${BLOCK_ANNOTATIONS[block]} #}`);
      return [...notes, line];
    })
    .join('\n');
}

export function handleStyleGet(name: string) {
  if (!name || typeof name !== 'string') {
    throw new Error('Style name is required and must be a string');
  }

  const data = getStyleData();
  const { key, entry: style } = findEntry('Style', data.styles, name);

  const parts = [
    `## ${style.title}`,
    formatSource('styles', key),
    style.description,
    '',
    'theme' in style && style.theme ? `Theme: ${style.theme}` : '',
    '',
    style.content
  ].filter(Boolean);

  if (key === 'page-template') {
    const componentData = getComponentData();

    if (componentData.pageTemplate) {
      const annotated = annotateTemplate(componentData.pageTemplate);
      parts.push(
        '',
        '### Annotated template',
        '',
        '```nunjucks',
        annotated,
        '```'
      );
    }
  }

  const content = parts.join('\n');

  return {
    contents: [
      {
        uri: `govuk://style/${key}`,
        mimeType: 'text/plain',
        text: content
      }
    ]
  };
}
