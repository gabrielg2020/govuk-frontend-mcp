import data from '../data/components.json' with { type: "json" }
import patternData from '../data/patterns.json' with { type: "json" }
import styleData from '../data/styles.json' with { type: "json" }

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
