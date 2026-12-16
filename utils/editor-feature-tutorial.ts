import type { TutorialInstruction } from './editor-tutorial'

const menu = (value: string) => `[role="menuitem"]:has([data-workspace-map-files-item="${value}"])`
const files = '.workspace-map-chrome [aria-label="Map files"]'
const players = '.workspace-map-chrome [aria-label="Players"]'
const hierarchyTab = '.workspace-panel-tab[aria-label="Hierarchy"]'
const inspectTab = '.workspace-panel-tab[aria-label="Inspect"]'
const inspector = '[aria-label="Object inspector"]'
const selectedObject = '#workspace-hierarchy-panel [role="treeitem"][aria-selected="true"][data-object-id]'
const otherObject = '#workspace-hierarchy-panel [role="treeitem"][aria-selected="false"][data-object-id]'
const collapsedZone = '#workspace-hierarchy-panel [role="treeitem"][aria-expanded="false"]'

// Each step names the action that continues the guide; Next stays available to skip it.

export const editorFeatureSteps = {
  'inspect-object': {
    title: 'Inspect and edit an object',
    description: 'In Inspect, choose Edit to change the selected object’s name, details or Fields. Then choose Apply changes to save, or Discard changes to cancel. Either one continues the guide.',
    targets: ['[data-tutorial="object-apply"]', '[aria-label="Edit map object"]', inspector, inspectTab],
  },
  hierarchy: {
    title: 'Find the same selection in Hierarchy',
    description: 'Open Hierarchy: the selected object is highlighted in the tree. Select another object there to continue. The map and Inspect follow the tree selection. Expand a Zone if needed.',
    targets: [otherObject, collapsedZone, hierarchyTab],
    revealTarget: true,
  },
  'object-visibility': {
    title: 'Choose what players can see',
    description: 'Under Player visibility in Inspect, choose another level to continue: Hidden, Unknown presence, Known type or Revealed. It applies immediately. The parent Zone must also be Revealed. Player text is shared when revealed; GM notes stay private.',
    targets: [`${inspector} [aria-label="Current player visibility"]`, inspectTab],
    revealTarget: true,
  },
  'hierarchy-visibility': {
    title: 'Change visibility from Hierarchy',
    description: 'In Hierarchy, open the selected object’s actions menu, then Change Visibility, and choose another level to continue. Inspect shows the same visibility.',
    targets: ['[role="menu"]:has([role="menuitemcheckbox"])', '[role="menuitem"]:has([data-tutorial="change-visibility"])', `${selectedObject} button[aria-haspopup="menu"]`, hierarchyTab],
  },
  backup: {
    title: 'Save and back up your map',
    description: 'Edits save automatically in this browser. Download a backup to continue: Map files → Download or back up → Download private Jump Cluster JSON. Import or restore reopens it later.',
    targets: [menu('private-cluster-json'), menu('download'), files],
  },
  'player-preview': {
    title: 'Check the player view',
    description: 'Open Players → Preview player view to see what players receive. Close the preview to continue.',
    targets: ['[aria-label="Warden-side player preview"]', menu('preview-player-view'), players],
  },
  'player-link': {
    title: 'Share a player link',
    description: 'Open Players → Generate player link to continue. At least one Zone must be Revealed. The link is a snapshot: generate a new one after changing what you share. Anyone with it can read the map.',
    targets: ['[data-tutorial="player-link-error"]', '[aria-label="Close player preview"]', menu('generate'), menu('reopen'), players],
  },
  presentation: {
    title: 'Present live at the table',
    description: 'Copy the link for your players and close the dialog. Then open Players → Start presentation to continue: a player window follows your map; move it to the screen your players see. Frame on element shows them the selection.',
    targets: ['[data-tutorial="player-link"]', menu('start-presentation'), menu('frame-element'), players],
  },
} satisfies Record<string, TutorialInstruction>

export type EditorFeatureStep = keyof typeof editorFeatureSteps
export const editorBasics = Object.keys(editorFeatureSteps) as EditorFeatureStep[]

/** Editor values a tip watches: when the one named by a step changes, the Warden did that step. */
export type TipSignal =
  | 'editing' | 'visibility' | 'orbits' | 'playback'
  | 'encounter-choice' | 'encounter-tables' | 'encounter-records' | 'discoveries' | 'discovery-count'
  | 'search-query' | 'search-filters' | 'map-filters'
  | 'field-selection' | 'field-screen' | 'field-definitions'

export interface TipStep extends TutorialInstruction {
  /** The Warden action that continues the tip, or closes it on its last step. */
  continuesOn: TipSignal
}

export const contextualTutorials = {
  // Inside the dialog, Encounters targets span its width, so the guide opens beside it and leaves its controls clear.
  encounters: [
    { title: 'Encounter tables', description: 'Tables belong to the selected map element. Create a table or choose Edit table to continue. If there are several, you can also choose another one.', targets: ['[data-tutorial="encounter-edit"]', '[data-tutorial="encounter-create"]', '[data-tutorial="encounter-table"]'], continuesOn: 'encounter-choice' },
    { title: 'Entries and random draws', description: 'Each entry has a title and optional notes. Add d100 ranges to enable Draw at random; Choose picks an entry yourself. Choose Save table to continue.', targets: ['[data-tutorial="encounter-entries"]', '[data-tutorial="encounter-table"]', '[data-tutorial="encounter-edit"]', '[data-tutorial="encounter-create"]'], continuesOn: 'encounter-tables' },
    { title: 'Keep a record of encounters', description: 'Choose or draw an encounter to finish: its result is recorded in the session journal. Show table journal displays this table’s results; the Encounter journal button on the map shows results across tables.', targets: ['[data-tutorial="encounter-table"]', '[aria-label="Table journal"]', '[data-tutorial="encounter-create"]'], continuesOn: 'encounter-records' },
  ],
  discoveries: [
    { title: 'Prepare discoveries', description: 'A discovery groups visibility changes to reveal together during play, such as a planet and its station. Open a discovery, or save a change, to continue. Add changes from Inspect or an item menu with Add to discovery.', targets: ['[data-tutorial="discovery-stage"]', '[data-tutorial="discovery-list"]', '[aria-label="Planned visibility changes"]'], continuesOn: 'discoveries' },
    { title: 'Review, then reveal', description: 'In a discovery you can rename it, adjust each planned visibility or remove a change. Review player result shows what players will see; choose Apply discovery to finish. Undo reverses it.', targets: ['[data-tutorial="discovery-apply"]', '[data-tutorial="discovery-review"]', '[data-tutorial="discovery-list"]'], continuesOn: 'discovery-count' },
  ],
  // Search targets span the dialog, so the guide opens beside it and never covers the results.
  search: [
    { title: 'Find anything by name', description: 'Type part of a name to continue. Search finds the Jump Cluster, a Zone or any object, even in another Zone. Choose a result to select it and bring it into view.', targets: ['input[aria-label="Search workspace"]'], continuesOn: 'search-query' },
    { title: 'Narrow the results', description: 'Change a Search filter to finish: keep only some types, visibilities or Field values. They are separate from Filters on the map toolbar, which dim what does not match on the map.', targets: ['.workspace-search-filters', '[aria-label^="Search filters"]', 'input[aria-label="Search workspace"]'], continuesOn: 'search-filters' },
  ],
  filters: [
    { title: 'Filter the map', description: 'Choose a type, player visibility or Field value to finish: everything else on the map is dimmed. Nothing is hidden or changed. Clear all restores the full map; Search keeps its own filters.', targets: ['.map-type-filter-panel', '[aria-label^="Filters"]'], continuesOn: 'map-filters' },
  ],
  fields: [
    { title: 'Configure Fields', description: 'Fields add structured information to objects. Select a native or custom field to continue: it shows its definition and saved values.', targets: ['[aria-label="Field definitions"]', '[aria-label="Field definition editor"]'], continuesOn: 'field-selection' },
    { title: 'Create or edit a Field', description: 'Choose New custom field, or Edit definition on the selected field, to continue. A field has a label, a value type, options, applicability and player sharing. Objects receive their values through Inspect.', targets: ['[data-tutorial="field-create"]', '[data-tutorial="new-field"]', '[aria-label="Edit field definition"]', '[aria-label="Field definition editor"]'], continuesOn: 'field-screen' },
    { title: 'Apply and review Field changes', description: 'Choose Add custom field or Apply field changes to finish. Changes that affect existing values show a review before confirmation. Share with players controls whether the field can appear on published objects.', targets: ['[aria-label="Field change review"]', '[data-tutorial="field-apply"]', '[aria-label="Field actions"]', '[aria-label="Field definition editor"]'], continuesOn: 'field-definitions' },
  ],
} as const satisfies Record<string, readonly TipStep[]>
