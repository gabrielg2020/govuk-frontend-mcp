import { getStyleData, getComponentData } from '../utils/tool-helpers.js';

const BLOCK_ANNOTATIONS: Record<string, string> = {
  head: 'Add custom <meta> tags, additional CSS, or other <head> content here',
  pageTitle: 'Override the full <title> element — defaults to "GOV.UK"',
  bodyStart: 'Insert content immediately after the opening <body> tag',
  skipLink: 'Override the skip to main content link — rarely needed',
  cookieBanner: 'Add a cookie banner above the header',
  header: 'Wraps the entire <header> element — prefer govukHeader for component-only changes',
  govukHeader: 'Override the govukHeader component only, without affecting the <header> element',
  govukServiceNavigation: 'Override the service navigation — set serviceName/serviceUrl variables instead if possible',
  main: 'Wraps the <main> element and the width container — prefer content block for page content',
  container: 'Wraps the govuk-width-container div — use instead of main when you need to control the container',
  beforeContent: 'Add back links, breadcrumbs, or phase banners before the main content area',
  content: 'Your page content goes here — this is the block you will use most',
  footer: 'Wraps the entire <footer> element — prefer govukFooter for component-only changes',
  govukFooter: 'Override the govukFooter component only',
  bodyEnd: 'Insert content immediately before the closing </body> tag — for analytics scripts etc',
};

const TEMPLATE_VARIABLES = `
{# ─── Template variables ────────────────────────────────────────────────────
   Set these with {% set %} in your extending template:

   serviceName    string   Displays the service name in the header and
                           automatically adds a Service Navigation component
   serviceUrl     string   URL for the service name link in the header
   htmlLang       string   Language of the page — defaults to "en"
   htmlClasses    string   Additional classes on the <html> element
   bodyClasses    string   Additional classes on the <body> element
   mainClasses    string   Additional classes on the <main> element
   containerClasses string Additional classes on the width container
   themeColor     string   Browser theme colour (meta name="theme-color")
   assetUrl       string   Base URL for GOV.UK Frontend assets
   cspNonce       string   CSP nonce for inline scripts
─────────────────────────────────────────────────────────────────────────── #}
`;

function annotateTemplate(template: string): string {
  let annotated = template;
  for (const [block, description] of Object.entries(BLOCK_ANNOTATIONS)) {
    annotated = annotated.replace(
      new RegExp(`(\\{%[-\\s]*block ${block}\\s*[-\\s]*%\\})`, 'g'),
      `{# ${description} #}\n$1`
    );
  }
  return annotated;
}

export function handleStyleGet(name: string) {
  if (!name || typeof name !== 'string') {
    throw new Error('Style name is required and must be a string');
  }

  const data = getStyleData();
  const normalised = name.toLowerCase().trim().replace(/\s+/g, '-');
  const style = data.styles[normalised as keyof typeof data.styles];

  if (!style) {
    const allStyles = Object.keys(data.styles);
    const close = allStyles
      .filter(k => k.includes(normalised) || normalised.includes(k));

    const message = close.length
      ? `Style "${name}" not found. Did you mean: ${close.join(', ')}?`
      : `Style "${name}" not found. Available styles: ${allStyles.join(', ')}`;

    throw new Error(message);
  }

  const parts = [
    `## ${style.title}`,
    style.description,
    '',
    'theme' in style && style.theme ? `Theme: ${style.theme}` : '',
    '',
    style.content
  ].filter(Boolean);

  if (normalised === 'page-template') {
    const componentData = getComponentData();

    if (componentData.pageTemplate) {
      const annotated = annotateTemplate(componentData.pageTemplate);
      parts.push(
        '',
        '### Annotated template',
        TEMPLATE_VARIABLES,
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
        uri: `govuk://style/${normalised}`,
        mimeType: 'text/plain',
        text: content
      }
    ]
  };
}
