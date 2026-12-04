import type { EncounterTable, EncounterTableData } from './workspace-model'

/** Presents an older single table with a stable identity scoped to its map element. */
export function encounterTablesFor(owner: EncounterTableData): readonly EncounterTable[] {
  if (owner.encounterTables) return owner.encounterTables
  return owner.encounterTable ? [{ id: 'legacy', name: 'Encounters', entries: owner.encounterTable }] : []
}

/** Detaches private authored tables when importing an independent copy of their owner. */
export function copyEncounterTableData(owner: EncounterTableData): EncounterTableData {
  return {
    ...(owner.encounterTable && { encounterTable: owner.encounterTable.map(entry => ({ ...entry })) }),
    ...(owner.encounterTables && {
      encounterTables: owner.encounterTables.map(table => ({
        ...table,
        entries: table.entries.map(entry => ({ ...entry })),
      })),
    }),
  }
}
