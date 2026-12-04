import { computed, onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import { encounterForRoll, formatD100, withDefaultEncounterRanges } from '../../domain/encounter-ranges'
import { encounterTablesFor } from '../../domain/encounter-tables'
import { replaceEncounterTable, resolveEncounterOwner, type EncounterTarget } from '../../domain/workspace-encounters'
import type { EncounterEntry, JumpRoute, LocalWorkspace } from '../../domain/workspace-model'
import type { useEditorTransitions } from './useEditorTransitions'
import type { WorkspaceMutationExecutor } from './workspace-mutations'

export interface EncounterResult extends EncounterEntry {
  owner: EncounterTarget
  ownerName: string
  tableId: string
  tableName: string
  method: 'manual' | 'random'
  roll?: number
}

type DraftRow = Pick<EncounterEntry, 'title' | 'notes'> & { key: number; rangeStart: string; rangeEnd: string }
export type EncounterTableDraft = { id: string; name: string; original: string | undefined } & (
  | { kind: 'edit'; rows: DraftRow[] }
  | { kind: 'remove' }
)

/** Owns the Warden dialog and journal for a single open workspace. Only saved tables enter the workspace writer. */
export function useEncounterTables({ workspace, hydrationState, mutations, resolveTransition, routeSummary }: {
  workspace: Ref<LocalWorkspace | null>
  hydrationState: Readonly<Ref<string>>
  mutations: WorkspaceMutationExecutor
  resolveTransition: ReturnType<typeof useEditorTransitions>['resolveTransition']
  routeSummary: (route: JumpRoute) => string
}) {
  type Dialog = { kind: 'table'; target: EncounterTarget } | { kind: 'journal' }
  const dialog = shallowRef<Dialog | null>(null)
  const opener = shallowRef<HTMLElement | null>(null)
  const journal = shallowRef<readonly EncounterResult[]>([])
  const draft = ref<EncounterTableDraft | null>(null)
  const selectedTableId = ref<string | null>(null)
  const busy = ref(false)
  const error = ref('')
  let epoch = 0
  let nextRowKey = 0

  function reset(): void {
    epoch++
    dialog.value = null
    opener.value = null
    journal.value = []
    draft.value = null
    selectedTableId.value = null
    busy.value = false
    error.value = ''
  }

  watch([() => workspace.value?.id, () => workspace.value?.cluster.id, hydrationState], reset, { flush: 'sync' })
  onScopeDispose(reset)

  const resolved = computed(() => workspace.value && dialog.value?.kind === 'table'
    ? resolveEncounterOwner(workspace.value, dialog.value.target)
    : null)
  const ownerName = computed(() => {
    const owner = resolved.value?.owner
    return owner && 'jumpLevel' in owner ? owner.name || routeSummary(owner) : owner?.name ?? ''
  })
  const tables = computed(() => resolved.value ? encounterTablesFor(resolved.value.owner) : [])
  const savedTable = computed(() => tables.value.find(table => table.id === selectedTableId.value) ?? tables.value[0])
  const table = computed(() => savedTable.value && withDefaultEncounterRanges(savedTable.value.entries))
  const canRoll = computed(() => table.value?.[0]?.rangeStart !== undefined)
  const records = computed(() => {
    const current = dialog.value
    if (current?.kind !== 'table') return journal.value
    return journal.value.filter(entry => entry.tableId === savedTable.value?.id
      && entry.owner.id === current.target.id && entry.owner.kind === current.target.kind)
  })

  async function open(next: Dialog, origin: EventTarget | null): Promise<void> {
    if (!workspace.value || busy.value || dialog.value) return
    const started = epoch
    const isCurrent = () => epoch === started && (next.kind === 'journal'
      || Boolean(workspace.value && resolveEncounterOwner(workspace.value, next.target)))
    busy.value = true
    try {
      if (next.kind === 'table' && (!await resolveTransition({}, isCurrent) || !isCurrent())) return
      opener.value = origin instanceof HTMLElement ? origin : null
      error.value = ''
      selectedTableId.value = null
      dialog.value = next
    } finally {
      if (epoch === started) busy.value = false
    }
  }

  function close(): void {
    if (!busy.value && !draft.value) dialog.value = null
  }

  function selectTable(id: string): void {
    if (!busy.value && !draft.value && tables.value.some(table => table.id === id)) selectedTableId.value = id
  }

  function beginCreate(): void {
    if (!resolved.value || busy.value || draft.value) return
    error.value = ''
    draft.value = { kind: 'edit', id: crypto.randomUUID(), name: '', original: undefined, rows: [] }
  }

  function beginEdit(): void {
    const saved = savedTable.value
    if (!saved || busy.value || draft.value) return
    error.value = ''
    draft.value = {
      kind: 'edit',
      id: saved.id,
      name: saved.name,
      original: JSON.stringify(saved),
      rows: table.value?.map(({ title, notes, rangeStart, rangeEnd }) => ({
        title,
        notes,
        rangeStart: rangeStart === undefined ? '' : formatD100(rangeStart),
        rangeEnd: rangeEnd === undefined ? '' : formatD100(rangeEnd),
        key: ++nextRowKey,
      })) ?? [],
    }
  }

  function beginRemoval(): void {
    const saved = savedTable.value
    if (!saved || busy.value || draft.value) return
    error.value = ''
    draft.value = { kind: 'remove', id: saved.id, name: saved.name, original: JSON.stringify(saved) }
  }

  function setTableName(name: string): void {
    if (draft.value?.kind === 'edit' && !busy.value) draft.value.name = name
  }

  function addEntry(): void {
    if (draft.value?.kind === 'edit' && !busy.value) {
      const first = draft.value.rows.length === 0
      draft.value.rows.push({ title: '', notes: '', rangeStart: first ? '00' : '', rangeEnd: first ? '99' : '', key: ++nextRowKey })
    }
  }

  function removeEntry(key: number): void {
    if (draft.value?.kind === 'edit' && !busy.value) {
      draft.value.rows = draft.value.rows.filter(row => row.key !== key)
    }
  }

  function cancelEdit(): void {
    if (busy.value) return
    draft.value = null
    error.value = ''
  }

  async function save(): Promise<void> {
    const current = dialog.value
    const existing = resolved.value
    const pending = draft.value
    if (current?.kind !== 'table' || !pending || busy.value) return
    const tableSignature = () => JSON.stringify(tables.value.find(table => table.id === pending.id))
    if (!existing || tableSignature() !== pending.original) {
      error.value = 'The encounter table changed while you were editing. Cancel and reopen the editor to see its current state.'
      return
    }
    const started = epoch
    const isCurrent = () => epoch === started && dialog.value === current && resolved.value !== null
      && draft.value === pending && tableSignature() === pending.original
    const entries = pending.kind === 'edit' ? pending.rows.map(({ title, notes, rangeStart, rangeEnd }) => ({
      title,
      notes,
      rangeStart: parseD100(rangeStart),
      rangeEnd: parseD100(rangeEnd),
    })) : undefined
    const kind = entries === undefined ? 'delete' : pending.original === undefined ? 'create' : 'update'
    const title = kind === 'delete' ? 'Remove encounter table' : kind === 'create' ? 'Create encounter table' : 'Edit encounter table'
    busy.value = true
    error.value = ''
    try {
      const result = await mutations.execute({
        action: { kind, label: title, target: existing.target },
        isCurrent,
        prepare: latest => replaceEncounterTable(latest, current.target, pending.id, entries && { name: pending.name, entries }),
      })
      if (result.status === 'applied') void result.durable.catch(() => undefined)
      if (epoch !== started) return
      if (result.status === 'rejected') error.value = result.message
      else {
        selectedTableId.value = entries === undefined ? null : pending.id
        draft.value = null
      }
    } finally {
      if (epoch === started) busy.value = false
    }
  }

  function record(index?: number): void {
    const current = dialog.value
    const entries = table.value
    const saved = savedTable.value
    if (current?.kind !== 'table' || !saved || !entries?.length || busy.value || draft.value) return
    if (index === undefined && !canRoll.value) return
    const roll = index === undefined ? Math.floor(Math.random() * 100) : undefined
    const entry = roll === undefined ? entries[index!] : encounterForRoll(entries, roll)
    if (!entry && roll === undefined) return
    journal.value = [{
      title: entry?.title ?? 'No encounter',
      notes: entry?.notes ?? '',
      owner: current.target,
      ownerName: ownerName.value,
      tableId: saved.id,
      tableName: saved.name,
      method: index === undefined ? 'random' : 'manual',
      roll,
    }, ...journal.value]
  }

  return {
    dialog, opener, ownerName, tables, savedTable, table, canRoll, records, draft, busy, error,
    open, close, selectTable, beginCreate, beginEdit, beginRemoval, setTableName, addEntry, removeEntry, cancelEdit, save, record,
  }
}

function parseD100(value: string): number | undefined {
  return /^\d{1,2}$/.test(value) ? Number(value) : undefined
}
