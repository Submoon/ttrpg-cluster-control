import type { EncounterEntry } from './workspace-model'

export function formatD100(value: number): string {
  return String(value).padStart(2, '0')
}

function isD100Value(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 99
}

export function encounterRangeError(entries: readonly EncounterEntry[]): string | null {
  const covered = new Set<number>()
  for (const [index, { rangeStart, rangeEnd }] of entries.entries()) {
    if (!isD100Value(rangeStart) || !isD100Value(rangeEnd) || rangeStart > rangeEnd) {
      return `Entry ${index + 1} needs an inclusive range from 00 to 99, with the lower number first.`
    }
    for (let roll = rangeStart; roll <= rangeEnd; roll++) {
      if (covered.has(roll)) return `Entry ${index + 1} overlaps another entry at ${formatD100(roll)}.`
      covered.add(roll)
    }
  }
  return null
}

/** Recognizes tables authored before entries had ranges. */
export function isUnrangedEncounterTable(entries: readonly EncounterEntry[]): boolean {
  return entries.every(({ rangeStart, rangeEnd }) => rangeStart === undefined && rangeEnd === undefined)
}

/** Fits older tables to the die when every entry can receive at least one result. */
export function withDefaultEncounterRanges(entries: readonly EncounterEntry[]): readonly EncounterEntry[] {
  if (entries.length > 100 || !isUnrangedEncounterTable(entries)) return entries
  return entries.map((entry, index) => ({
    ...entry,
    rangeStart: Math.floor(100 * index / entries.length),
    rangeEnd: Math.floor(100 * (index + 1) / entries.length) - 1,
  }))
}

export function encounterForRoll(entries: readonly EncounterEntry[], roll: number): EncounterEntry | undefined {
  if (!isD100Value(roll)) return undefined
  return entries.find(({ rangeStart, rangeEnd }) =>
    rangeStart !== undefined && rangeEnd !== undefined && roll >= rangeStart && roll <= rangeEnd)
}
