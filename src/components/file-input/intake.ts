/**
 * The rules a `<a11y-file-input>` applies to files the user picks or drops:
 * pure functions of the files and the limits, with no DOM and no strings.
 */

const SIZE_UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte'] as const;
const SIZE_FACTORS: Record<string, number> = { b: 1, kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3 };

/** Why a file was turned down: its type (`accept`), its size (`max-size`), or one file too many (`max-files`). */
export type RejectReason = 'type' | 'size' | 'count';

export interface IntakeRules {
  /** With `multiple`, new files join the current ones; without, the first acceptable one replaces them. */
  multiple: boolean;
  maxFiles: number;
  /** In bytes; `null`: no limit. */
  maxSize: number | null;
  /** The input's `accept`. */
  accept: string;
}

export interface IntakeResult {
  /** The selection afterwards. */
  files: File[];
  added: File[];
  /** Files already in the selection, skipped. */
  duplicates: File[];
}

/**
 * Checks `incoming` against `rules`, calling `reject` for each file turned
 * down. With `multiple`, new files join `current` (skipping, as `duplicates`,
 * ones already there); without, the first acceptable one replaces it, and if
 * none is, `current` stays.
 */
export function intakeFiles(current: File[], incoming: File[], rules: IntakeRules, reject: (file: File, reason: RejectReason) => void): IntakeResult {
  const files = rules.multiple ? [...current] : [];
  const added: File[] = [];
  const duplicates: File[] = [];

  for (const file of incoming) {
    if (files.some((kept) => sameFile(kept, file))) duplicates.push(file);
    else if (!matchesAccept(file, rules.accept)) reject(file, 'type');
    else if (rules.maxSize != null && file.size > rules.maxSize) reject(file, 'size');
    else if (files.length >= rules.maxFiles) reject(file, 'count');
    else {
      files.push(file);
      added.push(file);
    }
  }
  return { files: rules.multiple || added.length ? files : [...current], added, duplicates };
}

export function sameFile(a: File, b: File): boolean {
  return a === b || (a.name === b.name && a.size === b.size && a.lastModified === b.lastModified && a.type === b.type);
}

export function sameFiles(a: File[], b: File[]): boolean {
  return a.length === b.length && a.every((file, i) => sameFile(file, b[i]!));
}

/** The `accept` attribute's rules: `.ext`, `type/*` or an exact MIME type. Empty accepts everything. */
export function matchesAccept(file: File, accept: string): boolean {
  const rules = accept
    .split(',')
    .map((rule) => rule.trim().toLowerCase())
    .filter(Boolean);
  if (!rules.length) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return rules.some((rule) => {
    if (rule.startsWith('.')) return name.endsWith(rule);
    if (rule.endsWith('/*')) return type.startsWith(rule.slice(0, -1));
    return type === rule;
  });
}

/** `5MB`, `500 KB`, `1.5gb` or plain bytes (binary units) → bytes; anything else → no limit. */
export function parseSize(value: string | null): number | null {
  const match = value?.trim().match(/^(\d+(?:\.\d+)?)\s*(b|kb|mb|gb)?$/i);
  if (!match) return null;
  return Math.round(Number(match[1]) * SIZE_FACTORS[(match[2] ?? 'b').toLowerCase()]!);
}

/** A size in the largest fitting unit, localized with `Intl` (`1.5 MB`, `1,5 Mo`, …). */
export function formatSize(bytes: number, lang?: string): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < SIZE_UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  const options: Intl.NumberFormatOptions = {
    style: 'unit',
    unit: SIZE_UNITS[unit],
    unitDisplay: unit === 0 ? 'long' : 'short', // "3 bytes", but "1.5 MB"
    maximumFractionDigits: unit === 0 ? 0 : 1,
  };
  try {
    return new Intl.NumberFormat(lang, options).format(value);
  } catch {
    return new Intl.NumberFormat(undefined, options).format(value); // an invalid `lang`
  }
}
