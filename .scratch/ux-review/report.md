Method: dual-agent (A: /root/ux_application_review · B: /root/impeccable_evidence)

# UX and design review — TTRPG Cluster Control

**Conclusion:** the strongest explanation for “not intuitive” is incomplete feedback and ambiguous editing context. A successful first placement can leave no visible object; the selected object and Move instructions can name different targets; applied, draft, local-save and player-sharing states require interpretation. The visual identity already has character, but its dense small labels, equal-weight controls and repeated framed sections compete with the map. Improve those contracts before changing the visual theme.

**Assessment A:** independent expert review by `/root/ux_application_review`, completed before seeing Assessment B. Applied the research skill and Impeccable 4.13.8 critique/Operate guidance. This is a heuristic assessment, not participant research, an accessibility certification, or proof of how frequently users fail. Scores are directional judgments about the inspected journeys.

## Scope and provenance

- Reviewed revision: `942cbaf9e2e139a36edeb8376c80e2c0e092f417`, branch `codex/add-menu-placement`, draft [PR 99](https://github.com/Submoon/ttrpg-cluster-control/pull/99).
- Fetched baseline supplied by the coordinating agent: `origin/main` at `933469aaa845b65eddc43c2d4ad391f8085a86c6`. The reviewed branch contains that baseline and is intentionally the PR candidate, not main.
- Rendered application: `http://127.0.0.1:3101`, 11 December 2026; warm Nuxt development server. Edge/Chromium `158.0.4370.61`, isolated Playwright context, desktop `1440×900`, portrait `390×844`, short landscape `844×390`, CSS pixels.
- Inspected dark and light appearances. Reduced-motion preference was initially enabled; the compact failure was compared with no preference and reproduced after reload.
- Created an isolated “The Kepler Verge” workspace through the welcome form. Added a Star, Planet and unoccupied-center Orbit using the public Add flow, selected and edited a Star, hid/reopened its draft, applied it, and zoomed to reveal detail. Imported the repository's [campaign baseline](../../tests/fixtures/workspace-data-campaign-baseline.json) through the public restore review, then reloaded, searched, centered a result, inspected Move/Placement, opened player preview and compact panels/menus.
- No production/source changes, commits, pushes or PR modifications. The existing untracked `.codex/` was preserved. Screenshots are retained under `test-results/ux-review/`; the disposable browser script was removed.

Capture paths below identify local verification artifacts, which are not versioned. The implementation and subsequent automatic Impeccable analysis are recorded separately in [the accepted correction specification](spec.md).

Accepted choices remain the starting point: the two-column Add category/type chooser with its separate Orbit/Cluster actions, direct two-click Orbit creation, placement cursor, object hover information, and edge tabs for Hierarchy/Inspect. None needs replacement to address the findings below.

## What should be retained

1. **The new Add chooser is a useful, concrete entry point.** Category/type grouping, type descriptions and the explicit placement hint give a much better basis for discovery. The portrait chooser fits the viewport. Escape returns focus to Add after the close transition. Desktop: `test-results/ux-review/03-add-desktop.png`, portrait: `test-results/ux-review/16-compact-add.png`.
2. **The editing safety mechanisms are substantive.** The object draft survived hide/reopen; Apply and Discard remain in the Inspector footer; the restore review names both Clusters and offers a current-backup download. Imported committed data survived reload. Keep these safeguards while making their state more apparent.
3. **The product has a credible cartographic identity and useful depth.** Named Zones, nested Orbits, player visibility, hierarchy, search and an independent player preview fit the domain. Warm paper/ink and dark chart appearances can support that identity without a wholesale redesign. Populated light overview: `test-results/ux-review/11-campaign-overview-light.png`.

## Findings, ordered by priority

P1 means a major obstacle to understanding or access. P2 means a meaningful friction with a usable workaround. Confidence separates a directly observed condition from an inferred user consequence. No P0 was established.

### F1 · P1 — Successful first placement is invisible at the initial overview zoom

**Observed, high confidence.** Creating the first workspace opened at 39.2% with both panels visible. Adding a Star, Planet and Orbit changed history and hierarchy counts, but the canvas continued to show only the Zone. Selecting the Star in Hierarchy populated Inspect without revealing its map mark. Two Zoom in activations reached 56.4% and exposed all three creations. This is not a failed save or missing object. The overview intentionally suppresses detail; it fails to communicate the result of an editing action at that scale.

**Evidence:** first map: `test-results/ux-review/02-first-map-dark.png`, Star placement: `test-results/ux-review/04-star-placement.png`, selected but invisible Star: `test-results/ux-review/06-selected-star.png`, objects revealed: `test-results/ux-review/09-details-revealed.png`. The default detail floor and semantic-size conditions live in [continuous-map-projection.ts](../../utils/continuous-map-projection.ts).

**User cost:** a novice can reasonably conclude that the click did nothing, click again, or look in the wrong panel. This directly undermines confidence in the new Add workflow.

**Correction:** make a newly created or explicitly located target visible at its exact placed position. Prefer a temporary detail reveal or placement marker that preserves the camera; offer an explicit “Zoom to object” when a useful result needs a camera change. For an empty first Zone, start with a useful working view and a short “Add your first object” cue. Retain the current category/type and Orbit interactions.

**Verification:** at the default first-run zoom and at a populated overview, place exactly one object and one Orbit; immediately identify their result without opening Hierarchy or clicking twice. In a novice task, ask the participant to point to what they just created. NN/g's visibility-of-status heuristic supports timely, intelligible feedback; the specific reveal strategy is a product proposal to test. [Nielsen's heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/).

### F2 · P1 — Reduced-motion feedback pushes essential compact controls off screen

**Observed, high confidence; conditional.** At 390×844 with the campaign baseline and `prefers-reduced-motion: reduce`, the orbital playback message “Motion is disabled by display preferences.” expands the lower control composition. Add ends at x=411.78; Zoom in, Fit and navigation can lie wholly beyond the 390px viewport. The furthest navigation control ends at x=517.64. Document scroll width remains 390px, so horizontal scrolling does not recover them. The failure reproduced after reload. With no reduced-motion preference and reload, the same off-screen-button check returned none.

**Evidence:** settled portrait: `test-results/ux-review/18-compact-map-settled.png`, reproduced after reload: `test-results/ux-review/22-compact-reduced-motion-reloaded.png`, comparison without reduced motion: `test-results/ux-review/21-compact-no-reduced-motion.png`. Relevant composition: [MapEditorLayout.vue](../../components/MapEditorLayout.vue), [bottom-control CSS](../../assets/css/map-workspace.css), [OrbitalPlaybackControls.vue](../../components/maps/OrbitalPlaybackControls.vue). The expanding layout mechanism is a source-supported diagnosis candidate, not a fully isolated CSS root cause.

**User cost:** a supported accessibility preference makes navigation and part of the main creation control unreachable. This is the first compact fix to make.

**Correction:** constrain the entire lower-control group to the available width; wrap the unavailability explanation onto its own row or disclose it from a compact status. Ensure animation controls cannot enlarge the dock/zoom grid. Preserve reduced-motion behavior.

**Verification:** use a populated map at 390px and 320px widths, with and without reduced motion, selected and unselected objects, and long feedback. Every required control must remain entirely visible, hit-testable and keyboard reachable. W3C's reflow guidance allows two-dimensional map content, but loss of surrounding control functionality is not a useful map affordance; this review does not certify WCAG conformance. [W3C Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html).

### F3 · P2 — Move instructions name the owning Zone while the object is selected

**Observed wording/state, high confidence; confusion risk, medium confidence.** After finding Iria, Hierarchy and Inspect identified Iria. Switching to Move displayed “MOVE Vesper Prime · Choose Move selected Zone on map, or drag the Zone.” The dock exposed both “Move selected Zone on map” and the generic “Placement”; the latter opened an Object placement dialog for Iria's Orbit.

**Evidence:** Move state: `test-results/ux-review/25-move-mode.png`, Object placement alongside Zone instructions: `test-results/ux-review/26-move-placement-options.png`; status rendering in [WorkspaceMapChrome.vue](../../components/WorkspaceMapChrome.vue).

**User cost:** the user must distinguish selected object from owning Zone before knowing what the next gesture will affect. Selection, editing and movement appear less predictable than the underlying commands are.

**Correction:** make the active operation name its actual target: “Move Iria” and “Object placement”. Keep “Move Zone Vesper Prime” as an explicitly separate owner-level action. Provide a short mode instruction next to the relevant controls; maintain one visible target identity across selection, mode and placement review.

**Verification:** select a nested object, switch mode, and ask which item will move before any pointer gesture. The answer should be unambiguous. Test the same sequence for Zone, Orbit and route object. Actual dragging was not executed in this review; see limitations.

### F4 · P2 — Visibility buttons change their commit behavior between consultation and editing

**Observed availability and source-confirmed behavior, high confidence; surprise risk, medium confidence.** The consultation Inspector looks like a disabled edit form, but its visibility buttons remain active. Source confirms those buttons immediately dispatch a publication command outside a session; inside Edit they update the draft until Apply. The label changes from “Configured visibility” to “Draft visibility”, but icon shape and placement remain the same.

**Evidence:** consultation: `test-results/ux-review/09-details-revealed.png`, editing: `test-results/ux-review/07-object-draft.png`, [setObjectPublication](../../components/inspector/MapObjectInspector.vue). No unintended public disclosure was observed.

**User cost:** a Warden may expect all settings in that form to wait for Apply, or expect a draft visibility change to affect players immediately. Both are plausible because the same control has two lifetimes.

**Correction:** retain fast publication changes, but separate them visibly from the read-only information. Label the quick action as current player visibility and say that it applies immediately; in Edit, identify the staged value explicitly and keep it within the draft action boundary. Present consultation text as readable values rather than a long bank of disabled inputs, with an obvious Edit action.

**Verification:** ask a user to predict whether changing visibility takes effect now or on Apply, first outside Edit and then inside it. Verify the resulting player preview agrees with the stated contract. Clear action wording should describe the action's actual consequence. [GOV.UK button guidance](https://design-system.service.gov.uk/components/button/).

### F5 · P2 — Saved versus unapplied work is difficult to identify away from the editor footer

**Observed, high confidence.** Renaming the Star to Helios updated its Hierarchy label before Apply. Hiding Inspect preserved the draft correctly, but the edge tab still read only “Inspect”; the visible warning beneath history said to apply or discard the modified Inspector draft without naming the item or offering a direct resume action. Normal successful browser saving has no persistent visible acknowledgement; [WorkspaceFeedback.vue](../../components/WorkspaceFeedback.vue) deliberately exposes recovery and chart-draft states, not routine saved status.

**Evidence:** hidden Helios draft: `test-results/ux-review/08-hidden-draft.png`, draft footer: `test-results/ux-review/07-object-draft.png`, [WorkspaceFeedback.vue](../../components/WorkspaceFeedback.vue). Persistence worked for the imported committed workspace; this is a communication finding, not a storage failure.

**User cost:** the displayed name looks accepted while Undo is blocked. Returning users must remember whether they applied the edit and whether “saved” means browser data or an independent backup.

**Correction:** expose one compact, truthful lifecycle status: “Editing Helios · not applied” with Resume/Discard while the panel is hidden; “Saved in this browser” after durable acknowledgement. Add a draft marker to the Inspect tab or affected Hierarchy row. Keep browser save and independent backup separate in the wording. Avoid repeated success toasts.

**Verification:** edit, hide Inspect, leave and return within the app, then ask what is saved and how to finish. Test Apply acknowledgement and an actual save failure separately. If status messages are introduced, expose them programmatically without stealing focus. [W3C Status Messages](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html).

### F6 · P2 — The first editor screen gives equal weight to eight unexplained commands

**Observed composition, high confidence; discoverability impact, medium confidence.** The first screen shows an eight-button icon strip for journal, undo, redo, history, presentation, filters, search and files. The lower dock adds two category icons and two mode icons. Add is text-labelled, but its placement instruction appears at the opposite edge of the screen in 10px monospace. Both side panels start open: Cluster statistics and publication details occupy a prominent surface before an object exists.

**Evidence:** first screen: `test-results/ux-review/02-first-map-dark.png`, creation instruction: `test-results/ux-review/04-star-placement.png`. Tooltips and accessible names exist; the issue is immediate visible recognition, not universally missing labels.

**User cost:** newcomers must decode the interface before taking the first useful action. Less frequent session/presentation controls compete with finding, adding and inspecting.

**Correction:** retain the edge tabs and Add architecture. Label the small set of primary commands visibly on desktop, group secondary actions under a named menu, and give the empty Zone a contextual next step. Keep mode and placement feedback near the dock/cursor as well as accessible status. Introduce Cluster statistics only where useful to the current task. Do not solve this with a mandatory multi-screen tutorial.

**Verification:** give an unfamiliar user “add a planet, rename it, then find it again” without explanation. Record first-action hesitation, wrong commands and help use. Icon meaning depends on learned conventions; visible labels reduce ambiguity. [NN/g Icon Usability](https://www.nngroup.com/articles/icon-usability/).

### F7 · P2 — Sharing is organized as files although the Warden's task is an audience decision

**Observed structure, high confidence; mental-model risk, medium confidence.** Player preview, prepared discoveries, player JSON, the reader and generated links sit under Map files → Share with players. Live Player presentation is a separate icon in the top strip. The submenu says “Published Jump Cluster” even before this isolated session has distributed anything. The inspected fixture's preview was empty because its locations were Hidden; that empty result is expected, not a defect.

**Evidence:** sharing submenu: `test-results/ux-review/12-share-menu-light.png`, player preview: `test-results/ux-review/13-player-preview.png`, [menu definitions](../../components/workspace-map-files/WorkspaceMapFilesMenu.vue), [domain meanings](../../CONTEXT.md).

**User cost:** “make a safe player view”, “show it live”, “send a snapshot”, and “protect my editable campaign” require learning separate locations and formats. “Published” can be read as already sent rather than configured for a projection.

**Correction:** provide a named Players entry with a short task sequence: review visibility → preview → present live or create a snapshot. Label the two delivery modes and their update behavior. Keep Backup/import and image exports in a distinct Files area, with private/public audience explicit. Reuse existing commands; this is navigation and explanation, not a new publishing engine. Prefer a neutral submenu heading such as “Player view” until an external sharing outcome exists.

**Verification:** ask a Warden to back up all editable private data, then send a player-safe snapshot and explain whether later edits update it. Success requires choosing the correct outputs and explaining the difference without opening general Help. Consistent, user-focused terminology is a product-writing practice, not proof that any proposed label will succeed. [IBM Carbon content guidance](https://www.carbondesignsystem.com/building-blocks/foundations/content).

### F8 · P2 — Decorative hierarchy is stronger than task hierarchy

**Observed traits, high confidence; aesthetic interpretation, subjective.** Both themes mix Georgia display headings, sans-serif controls and tiny monospace metadata; section kickers measured 9.6px, while placement status is authored at 10px. “Celestial body / Star / Map object / Object details / Built-in / Configured visibility” repeat classification above the first editable content. Repeated borders and raised panels make tertiary metadata look as deliberate as important state. In the light theme, substantial panel shadows compete with a large, mostly empty canvas.

**Evidence:** selected populated map: `test-results/ux-review/24-campaign-selected-centered.png`, light overview: `test-results/ux-review/11-campaign-overview-light.png`, dark Inspector: `test-results/ux-review/09-details-revealed.png`, [typography and panel rules](../../assets/css/map-workspace.css), [Hierarchy styles](../../components/MapHierarchy.vue).

**User cost:** scanning an object's name, relationship and next action takes more effort than the amount of information warrants. The visual result can feel assembled from decorated component sections, which is a plausible contributor to “AI-looking”. It is not evidence that any particular font, border or color is inherently AI-generated.

**Correction:** use a restrained operational type scale for chrome and forms, retain the distinctive serif for map names/brand if desired, and reduce duplicate kickers/badges. Establish three clear levels: selected target and action, properties, supplementary metadata. Keep accents for active selection, action and state; use fewer nested surfaces and quieter panel shadows. Maintain both theme palettes and meaningful map geometry.

**Verification:** compare the same populated screenshot before/after. Ask users to locate name, current player visibility and next action in a brief exposure; then assess subjective fit separately. Impeccable's [Operate guidance](C:/Users/fbal-fontaine/.agents/skills/impeccable/reference/operate.md) supports familiar controls and restrained product typography; it does not prescribe a universal visual style.

## Impeccable heuristic assessment

**25/40, provisional.** This is an expert calibration for the inspected candidate, not a quantitative usability measurement or a release gate. All ten heuristics apply to this operational editor. H9 has lower confidence because failure/recovery behavior was source-reviewed rather than fault-injected. The “next point” column names the findings most directly blocking improvement; fixes require reinspection and do not automatically earn a point.

| # | Heuristic | Score / 4 | Evidence and next point |
|---|---|---:|---|
| 1 | Visibility of system status | 2 | Creation, draft and durability feedback gaps. F1, F5 → 3. |
| 2 | Match with the user's world | 2 | Domain concepts are coherent, but active target and delivery terms need interpretation. F3, F7 → 3. |
| 3 | User control and freedom | 3 | Quit Add, Escape, retained drafts and restore review work; compact navigation can disappear. F2 → 4, subject to broader verification. |
| 4 | Consistency and standards | 2 | Current/draft publication and object/Zone movement cues diverge. F3, F4 → 3. |
| 5 | Error prevention | 3 | Review and draft guards are present; commit ambiguity still invites mistaken expectations. F4, F5 → 4. |
| 6 | Recognition rather than recall | 2 | Many icon-only controls and sharing paths must be learned. F6, F7 → 3. |
| 7 | Flexibility and efficiency | 3 | Search, hierarchy, shortcuts and placement alternatives exist; target ambiguity interrupts them. F2, F3 → 4. |
| 8 | Aesthetic and minimalist design | 2 | Distinct identity, excessive secondary chrome and repetition. F6, F8 → 3. |
| 9 | Error diagnosis and recovery | 3 | Restore names the consequence; draft warning is actionable in principle but weakly connected to its target. F5 → 4; fault injection still required. |
| 10 | Help and documentation | 3 | Substantial task-oriented Help and tooltips; first-use guidance is too remote from the action. F1, F6 → 4. |

The cognitive-load checklist indicates four concerns: first-task focus, hierarchy, working-memory demands, and progressive disclosure. Grouping and sequential category/type selection are strengths. The top strip has eight commands, Add has seven category choices, and the sharing submenu has five outcomes. These counts are inspection prompts, **not evidence that a menu above four choices is intrinsically unusable**. The meaningful issue is that several actions require decoding or remembering state; adding arbitrary submenu depth would make that worse.

## Personas and emotional journey

- **First-time map maker:** can create a workspace, but a successful first Star placement appears to do nothing (F1); the large initial Inspector discusses routes and publication before that task (F6).
- **Experienced editor user:** can use search and keyboard accelerators, but selected-object versus owner-Zone movement cues interrupt a familiar workflow (F3). Persisted draft behavior is useful; status should make it safe to exploit (F5).
- **User with reduced-motion needs on a narrow screen:** the preference itself triggers unreachable controls (F2). Labels and ARIA structure were inspected, but a screen-reader journey was not performed.

No additional research personas were invented: there is no PRODUCT.md with validated user descriptions. The repository's Warden/player roles supplied domain context, not interview evidence.

The welcome screen establishes a private campaign and has a clear creation form. The principal emotional valley follows the first placement: effort succeeds technically but its result disappears. Confidence improves once a detailed map and Inspector agree. At the end of editing, the absence of routine durable-save acknowledgement and the split player-delivery paths weaken the feeling of a completed task. These are expert interpretations to validate with participants.

## Coherent direction and sequencing

**Recommended direction: a cartographer's workbench.** Keep warm paper/ink, the dark chart alternative, the map's distinctive names and marks, and the accepted Add/Orbit/panel mechanics. Make operational controls quieter and more familiar: a compact named command structure, clear target identity, readable property values, and one explicit draft/save status. The map should carry the personality; surrounding controls should make its manipulation predictable.

A more austere “operations console” direction could use a single sans-serif throughout and flatter surfaces. It would improve consistency, but replacing the established editorial identity is a larger aesthetic decision. Do not start there merely to avoid an “AI” label. First test the retained-identity direction on one populated map and its Inspector.

| Sequence | Work | Why now | Candidate Impeccable playbook |
|---|---|---|---|
| 1 | F1 visible result; F2 compact containment | Removes demonstrated comprehension/access failures | harden, adapt |
| 2 | F3 target naming; F4 current/draft visibility; F5 lifecycle status | Makes each action and its consequence predictable | clarify, shape |
| 3 | F6 named command priorities and first-task cue; F7 Players workflow | Reduces navigation learning without discarding capability | onboard, distill, shape |
| 4 | F8 typography, hierarchy, repeated chrome | Improves legibility and perceived coherence after workflows are clear | typeset, quieter, polish |

Quick work can include the compact layout fix, target-specific labels, a visible draft marker, durable-save wording, and less repetitive Inspector headings. The coherent Players entry and consultation/edit presentation deserve a small workflow design pass. Validate the first-use and returning-use journeys with representative Wardens before extending the visual treatment across every feature. Proposed test criteria above are future checks; no participant success rate is claimed.

## Coverage limits and run notes

- This assessment prioritizes representative journeys. Encounter editing, annotation creation, large/deep maps, full exports, OAuth backups, live player-window delivery, mobile OS keyboards, screen readers and storage failure injection were not exhaustively exercised.
- A planned drag of Iria was rejected by automatic approval review because it would change placement under a review request. It was not retried or bypassed. Move/Placement findings concern observed controls, instructions and source behavior; actual drag behavior is unverified. All earlier creation/import/editing used isolated synthetic browser data, never the user's real campaign.
- The app was inspected through screenshots and public UI actions, not source alone. Desktop and compact screenshots, status changes, reload behavior and measured off-screen bounds support the observations. Browser emulation does not certify physical touch or assistive technology behavior. Reduced-motion screenshots are explicitly identified so their disabled-playback notices are not mistaken for the default experience.
- Source/reference documents read include project UI/conventions/testing/editor guidance, domain context, research SKILL, and Impeccable SKILL/critique/rubric/Operate. No PRODUCT.md, DESIGN.md or Impeccable ignore file was present, as confirmed by the coordinating agent.
- The coordinating agent's one Impeccable `context` attempt failed because engine 0.1.42 was absent and its cache directory could not be created in the sandbox. It was not retried. Automatic slug, detector overlay, snapshot storage and trend facilities were unavailable for this assessment. This report makes no “detector clean” claim and does not invent a slug or trend. Separate Assessment B is coordinated independently and is not included in these design judgments.
- The live app server pre-existed the assessment and remains owned by the coordinating agent. Browser close was requested and its owned runner was stopped; the temporary browser script was removed. The requested Markdown report and retained screenshots are the review artifacts, not production edits.

## Independent evidence assessment and synthesis

Assessment B used a separate fresh Edge context, public synthetic campaign import, source inspection, desktop 1440×1000 and portrait 390×844. Neither assessor received the other's findings before completing its assessment. The 25/40 heuristic score above is Assessment A's unanchored judgment; it was not recalculated from B.

B independently confirmed F2: the compact zoom/playback region measured 507.9px against 374px available, and Add ended at x=417.9 in a 390px viewport. It also confirmed F6/F8's 10px active-placement instruction. Differences from A's exact bounds reflect different inspected states; both independently observed inaccessible horizontal overflow. B did not independently verify F1 or every other A finding.

Positive evidence also agreed: the Add palette itself fits compact screens and exposes named buttons and category pressed states. Resizing an open Inspector produces a named modal dialog with focus contained and a visible close action. B captured no browser warning, error or page-error messages; this is not a full application health certification.

### F9 · P2 — Compact chrome hides the current Jump Cluster identity

**Observed, high confidence; product impact, medium confidence.** On compact screens the ordinary header and its accessibility snapshot retain only the application name. The current Jump Cluster name is inside the workspace menu. Visible Zone names do not identify the campaign as a whole. A returning Warden must open a menu to confirm which campaign is being edited.

**Correction:** retain a concise current-cluster name in compact chrome, with the full name available on activation. Preserve the existing workspace switcher and avoid taking space from essential map controls.

**Verification:** open two distinct synthetic Clusters on a narrow screen and ask the user to identify the active campaign before editing, without opening a menu. This recommendation is a product judgment to validate, not evidence that users have edited the wrong campaign.

**Evidence:** compact editor: `test-results/impeccable-evidence/04-phone-editor.png`, compact accessibility snapshot: `test-results/impeccable-evidence/phone-accessibility.txt`, [WorkspaceHeader.vue](../../components/WorkspaceHeader.vue).

The combined review retains **9 findings: 2 P1 and 7 P2**. B1 overlaps F2 and B2 overlaps F6/F8, so they are not counted twice. B3 becomes F9. No detector-specific findings or detector false positives can be reported because the engine was unavailable.

| ID | Priority | Heuristic | Surface | Correction |
| --- | --- | --- | --- | --- |
| F1 | P1 | H1, H10 | Map creation | Immediately reveal the successful placement result. |
| F2 | P1 | H3, H7 | Compact controls | Contain playback feedback and keep all controls reachable. |
| F3 | P2 | H2, H4, H7 | Move and Placement | Name the actual operation target consistently. |
| F4 | P2 | H4, H5 | Visibility controls | Distinguish immediate publication from staged draft changes. |
| F5 | P2 | H1, H5, H9 | Draft and save feedback | Name unapplied work and acknowledge durable browser saving. |
| F6 | P2 | H6, H8, H10 | First-use chrome | Prioritize named actions and place readable guidance near them. |
| F7 | P2 | H2, H6 | Player delivery | Organize preview and delivery around the audience's task. |
| F8 | P2 | H8 | Typography and surfaces | Reduce repeated metadata and decorative hierarchy. |
| F9 | P2 | H1, H6 | Compact header | Keep the current campaign identity visible. |

## Combined execution limitations

No deterministic scan, visual overlay, target slug, automatic Impeccable snapshot or trend was available: the context launcher failed because the engine was missing and its cache could not be created. The required no-retry fallback was followed. No ignore list was present. B used a headless browser, not a user-visible overlay; its screenshots and geometry are retained in the evidence directory: `test-results/impeccable-evidence/`. Both disposable browser scripts were removed and both isolated browser sessions closed. The coordinating agent stopped the local Nuxt review server after both assessments finished. No Impeccable live server was started. This Markdown file is the research artifact, not an automatic Impeccable snapshot. Application source and the PR were not changed by the review.

Questions skipped: delegated read-only review.
