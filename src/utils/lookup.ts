type EntryLabel = 'Component' | 'Pattern' | 'Style';

export class EntryNotFoundError extends Error {}

export function decodeUriName(name: string): string {
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

export function findEntry<T extends object>(
  label: EntryLabel,
  entries: T,
  name: string,
  aliases: ReadonlyMap<string, string> = new Map()
): { key: string; entry: T[keyof T] } {
  const requested = name.toLowerCase().trim().replace(/\s+/g, '-');
  const key = aliases.get(requested) ?? requested;

  if (Object.prototype.hasOwnProperty.call(entries, key)) {
    return { key, entry: entries[key as keyof T] };
  }

  const allNames = Object.keys(entries);
  const close = allNames.filter(k => k.includes(key) || key.includes(k));

  throw new EntryNotFoundError(close.length
    ? `${label} "${name}" not found. Did you mean: ${close.join(', ')}?`
    : `${label} "${name}" not found. Available ${label.toLowerCase()}s: ${allNames.join(', ')}`);
}
