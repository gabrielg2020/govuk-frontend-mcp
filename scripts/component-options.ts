export type MacroOption = {
  name: string;
  type: string;
  required: boolean;
  description: string;
  isComponent?: boolean;
  params?: MacroOption[];
};

function isMacroOption(value: unknown): value is MacroOption {
  return typeof value === 'object' && value !== null && 'name' in value && typeof value.name === 'string';
}

export function parseMacroOptions(source: string): MacroOption[] {
  const options: unknown = JSON.parse(source);
  if (!Array.isArray(options) || options.length === 0) {
    throw new Error('macro-options.json does not list any options');
  }
  if (!options.every(isMacroOption)) {
    throw new Error('macro-options.json has an option without a name');
  }
  return options;
}
