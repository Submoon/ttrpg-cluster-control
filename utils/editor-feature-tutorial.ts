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

export const contextualTutorials = {
  encounters: [
    { title: 'Encounter tables', description: 'Tables belong to the selected map element. Create a table, or choose an existing one. Edit table lets you name it and manage its entries.', targets: ['[data-tutorial="encounter-edit"]', '[data-tutorial="encounter-create"]', '[data-tutorial="encounter-table"]'] },
    { title: 'Entries and random draws', description: 'Each entry has a title and optional notes. Add d100 ranges to enable Draw at random, or use Choose to pick an entry yourself. Save table applies your edits.', targets: ['[data-tutorial="encounter-entries"]', '[data-tutorial="encounter-draw"]', '[data-tutorial="encounter-edit"]', '[data-tutorial="encounter-create"]'] },
    { title: 'Keep a record of encounters', description: 'Choosing or drawing an encounter records its result in the session journal. Show table journal displays this table’s results. The Encounter journal button on the map shows results across tables.', targets: ['[aria-label="Table journal"]', '[data-tutorial="encounter-journal"]', '[data-tutorial="encounter-save"]', '[data-tutorial="encounter-create"]'] },
  ],
  discoveries: [
    { title: 'Prepare discoveries', description: 'A discovery groups visibility changes to reveal together during play, such as a planet and its station. Add a change from Inspect or an item menu with Add to discovery.', targets: ['[data-tutorial="discovery-list"]', '[aria-label="Planned visibility changes"]', '[data-tutorial="discovery-stage"]'] },
    { title: 'Review, then reveal', description: 'Open a discovery to rename it, adjust each planned visibility or remove a change. Review player result shows what players will see; Apply discovery reveals every change at once, and Undo reverses it.', targets: ['[data-tutorial="discovery-apply"]', '[data-tutorial="discovery-review"]', '[data-tutorial="discovery-list"]'] },
  ],
  search: [
    { title: 'Find anything by name', description: 'Type part of a name to find the Jump Cluster, a Zone or any object, even in another Zone. Choose a result to select it and bring it into view.', targets: ['input[aria-label="Search workspace"]'] },
    { title: 'Narrow the results', description: 'Search filters keep only some types, visibilities or Field values. They are separate from Filters on the map toolbar, which dim what does not match on the map.', targets: ['[aria-label^="Search filters"]', 'input[aria-label="Search workspace"]'] },
  ],
  filters: [
    { title: 'Filter the map', description: 'Choose types, player visibility or Field values to dim everything else on the map. Nothing is hidden or changed. Clear all restores the full map; Search keeps its own filters.', targets: ['.map-type-filter-panel', '[aria-label^="Filters"]'] },
  ],
  fields: [
    { title: 'Configure Fields', description: 'Fields add structured information to objects. Select a native or custom field to inspect its definition and saved values.', targets: ['[aria-label="Field definitions"]', '[aria-label="Field definition editor"]'] },
    { title: 'Create or edit a Field', description: 'Choose New custom field to set a label and value type. Select a field and choose Edit definition to change its options, applicability or player sharing. Objects receive their values through Inspect.', targets: ['[data-tutorial="field-create"]', '[data-tutorial="new-field"]', '[aria-label="Edit field definition"]', '[aria-label="Field definition editor"]'] },
    { title: 'Apply and review Field changes', description: 'Use Add custom field or Apply field changes to save. Changes that affect existing values show a review before confirmation. Share with players controls whether the field can appear on published objects.', targets: ['[aria-label="Field change review"]', '[data-tutorial="field-apply"]', '[aria-label="Field actions"]', '[aria-label="Field definition editor"]'] },
  ],
} as const satisfies Record<string, readonly TutorialInstruction[]>
