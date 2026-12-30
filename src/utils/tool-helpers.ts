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

export function validateComponentData(): void {
  if (!data || !data.components) {
    throw new Error('Component data not loaded or invalid');
  }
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

export function validatePatternData(): void {
  if (!patternData || !patternData.patterns) {
    throw new Error('Pattern data not loaded or invalid');
  }
}

export function getPatternData() {
  return patternData;
}

export function validateStyleData(): void {
  if (!styleData || !styleData.styles) {
    throw new Error('Style data not loaded or invalid');
  }
}

export function getStyleData() {
  return styleData;
}

export function withErrorHandling<T extends any[], R>(
  handler: (...args: T) => Promise<ToolResponse>
): (...args: T) => Promise<ToolResponse> {
  return async (...args: T): Promise<ToolResponse> => {
    try {
      validateComponentData();
      return await handler(...args);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return createErrorResponse(`Error: ${message}`);
    }
  };
}
