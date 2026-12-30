import data from '../data/components.json' with { type: "json" }
import guidanceData from '../data/component-guidance.json' with { type: "json" }
import patternData from '../data/patterns.json' with { type: "json" }
import styleData from '../data/styles.json' with { type: "json" }
import { getGuidancePageName } from './guidance-pages.js';

export type ComponentOption = {
  name: string;
  description: string;
  params?: ComponentOption[];
};

export type ComponentGuidance = {
  title: string;
  description: string;
  content: string;
  aliases?: string;
};

type ToolResponse = {
  content: Array<{ type: 'text'; text: string }>;
  isError?: boolean;
};

export function createErrorResponse(message: string): ToolResponse {
  return {
    content: [{ type: 'text', text: message }],
    isError: true
  };
}

export function createSuccessResponse(text: string): ToolResponse {
  return {
    content: [{ type: 'text', text }]
  };
}

export function getComponentData() {
  return data;
}

export function getComponentGuidanceData() {
  return guidanceData;
}

export function getComponentGuidance(componentName: string): ComponentGuidance | undefined {
  const pages: Record<string, ComponentGuidance> = guidanceData.components;
  return pages[getGuidancePageName(componentName)];
}

export function getPatternData() {
  return patternData;
}

export function getStyleData() {
  return styleData;
}
