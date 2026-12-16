import type { TutorialInstruction } from './editor-tutorial'

const menu = (value: string) => `[role="menuitem"]:has([data-workspace-map-files-item="${value}"])`
const files = '.workspace-map-chrome [aria-label="Map files"]'
const players = '.workspace-map-chrome [aria-label="Players"]'
const hierarchyTab = '.workspace-panel-tab[aria-label="Hierarchy"]'
const inspectTab = '.workspace-panel-tab[aria-label="Inspect"]'
const inspector = '[aria-label="Object inspector"]'
const selectedObject = '#workspace-hierarchy-panel [role="treeitem"][aria-selected="true"][data-object-id]'

export const editorFeatureSteps = {
  'inspect-object': {
    title: 'Inspect and edit an object',
    description: 'Select an object on the map or in Hierarchy, then open Inspect. Expand its Zone in Hierarchy if needed. Choose Edit to change its name, details or Fields. Apply changes saves the edit. Discard changes cancels it.',
    targets: ['[aria-label="Edit map object"]', `${inspector} button[aria-label*="Save map object"]`, inspector, '#workspace-hierarchy-panel [role="treeitem"][data-object-id]', '.continuous-warden-object', hierarchyTab, inspectTab],
  },
  hierarchy: {
    title: 'Find the same selection in Hierarchy',
    description: 'Open Hierarchy. The object selected on the map is also selected in the tree. Expand its Zone and parent objects if needed. Selecting a tree row selects that same object on the map.',
    targets: [selectedObject, hierarchyTab],
    revealTarget: true,
  },
  'object-visibility': {
    title: 'Choose what players can see',
    description: 'In Inspect, choose Hidden, Unknown presence, Known type or Revealed under Player visibility. The change applies immediately, even while you edit other details. The parent Zone must also be Revealed. Player text is shared when revealed, while GM notes stay private.',
    targets: [`${inspector} [aria-label="Current player visibility"]`, inspectTab],
    revealTarget: true,
  },
  'hierarchy-visibility': {
    title: 'Change visibility from Hierarchy',
    description: 'Open the selected object’s actions menu in Hierarchy, then Change Visibility. This changes its saved visibility directly. The same visibility is shown in Inspect.',
    targets: ['[role="menuitem"]:has([data-tutorial="change-visibility"])', `${selectedObject} button[aria-haspopup="menu"]`, hierarchyTab],
  },
  backup: {
    title: 'Save and back up your map',
    description: 'Your edits save automatically in this browser. Open Map files → Download or back up → Download private Jump Cluster JSON to keep an editable backup of the whole map. Import or restore lets you reopen that backup.',
    targets: [menu('private-cluster-json'), menu('download'), files],
  },
  'player-preview': {
    title: 'Check the player view',
    description: 'Open Players → Preview player view. Review the published map and visibility, then close the preview to continue.',
    targets: ['[aria-label="Warden-side player preview"]', menu('preview-player-view'), players],
  },
  'player-link': {
    title: 'Share a player link',
    description: 'Close the preview, then open Players → Generate player link. Reveal at least one Zone first. Copy the generated link for your players. It is a snapshot: generate a new link after changing what you share. Anyone with the link can read and copy it.',
    targets: ['[data-tutorial="player-link"]', '[data-tutorial="player-link-error"]', '[aria-label="Close player preview"]', menu('generate'), menu('reopen'), players],
  },
  presentation: {
    title: 'Present live at the table',
    description: 'Close the link dialog, then open Players → Start presentation. A player window opens and follows your map as you edit; move it to the screen your players see. Select an element and choose Frame on element to show it to them.',
    targets: [menu('frame-element'), menu('start-presentation'), players],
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
