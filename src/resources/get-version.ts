import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { getComponentData, getComponentGuidanceData, getPatternData, getStyleData } from '../utils/tool-helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(
  readFileSync(join(__dirname, '../../package.json'), 'utf8')
) as { version: string };

export function handleVersionGet() {
  const componentData = getComponentData();
  const guidanceData = getComponentGuidanceData();
  const patternData = getPatternData() as { version?: string; branch?: string; commit?: string };
  const styleData = getStyleData() as { version?: string; branch?: string; commit?: string };

  const payload = {
    server: pkg.version,
    components: {
      source: 'govuk-frontend npm package',
      version: componentData.version
    },
    componentGuidance: {
      source: 'alphagov/govuk-design-system',
      branch: guidanceData.branch,
      commit: guidanceData.commit
    },
    patterns: {
      source: 'alphagov/govuk-design-system',
      branch: patternData.branch ?? patternData.version ?? 'unknown',
      commit: patternData.commit ?? 'unknown'
    },
    styles: {
      source: 'alphagov/govuk-design-system',
      branch: styleData.branch ?? styleData.version ?? 'unknown',
      commit: styleData.commit ?? 'unknown'
    }
  };

  return {
    contents: [
      {
        uri: 'govuk://version',
        mimeType: 'application/json',
        text: JSON.stringify(payload, null, 2)
      }
    ]
  };
}
