import { z } from 'zod';
import { withErrorHandling, getComponentData, createSuccessResponse } from '../utils/tool-helpers.js';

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

export const getPageTemplateTool = {
  name: 'get_page_template',
  description: [
    'Get the GOV.UK Frontend base Nunjucks page template with all available blocks',
    'and template variables annotated. Always use this before building a new page',
    'or setting up a new view. Use this to understand how to structure a full GOV.UK',
    'page including header, footer, and service navigation.',
  ].join(' '),
  inputSchema: z.object({}),
  handler: withErrorHandling(async () => {
    const data = getComponentData();

    if (!data.pageTemplate) {
      throw new Error('Page template not found in component data');
    }

    const annotated = annotateTemplate(data.pageTemplate);

    return createSuccessResponse([
      `## GOV.UK Frontend Page Template (v${data.version})`,
      '',
      '### How to use',
      '```nunjucks',
      '{% extends "govuk/template.njk" %}',
      '',
      '{# Set template variables #}',
      '{% set serviceName = "My Service" %}',
      '{% set serviceUrl = "/" %}',
      '',
      '{# Add your page content #}',
      '{% block content %}',
      '  <h1 class="govuk-heading-l">Page heading</h1>',
      '{% endblock %}',
      '```',
      '',
      '### Available blocks and variables',
      TEMPLATE_VARIABLES,
      '',
      '### Full template with annotations',
      '```nunjucks',
      annotated,
      '```',
    ].join('\n'));
  }),
};
