# Dynamic tutorial implementation

## Baseline and scope

Continue PR #97 from `b5e8327a1d1b77bed3ddbc975e6bc01291b3baf2`. Origin fetched on 2026-12-11; main and origin/main are `933469aaa845b65eddc43c2d4ad391f8085a86c6`. Intentionally retain the existing PR base (two unrelated repository-link commits behind main).

The user accepted all six proposed improvements, explicitly requiring automatic camera framing/zoom and automatic gesture demonstrations.

## Acceptance

- Present one actionable instruction at a time, following the currently visible target, selection and editor state.
- Automatically frame and zoom to the relevant map entity when entering an action. Respect usable map space, and do not fight manual input or change selection, map data, drafts or saved geometry. Cancel stale pending framing when the guide changes or closes.
- Automatically demonstrate clicks, Orbit/Zone resizing, object movement and rectangle drawing with a noninteractive ghost cursor/trajectory. Never synthesize user input or mutate map data. Stop on real input, avoid replaying on unrelated DOM updates, clean up on close, and show static cues for reduced motion.
- Show chapter and within-chapter progress. Keep four main chapters (Build, Manipulate, Connect, Share), Back/manual Next and seamless chapter transitions, as requested for the second Zone. No persistent progress tracking.
- Give specific recovery instructions for Add mode, missing/wrong selection, hidden panels and player-link errors. Recognize completed actions from saved state.
- End the main guide with an optional independent challenge: add another Planet to a stellar Orbit; show success from saved state and offer a hint or Finish.

## Verification

Extend the already-used browser seams: the stellar-system journey, independent Help chapters, player sharing and compact modal interaction. Add deterministic tests for chapter transitions and the final challenge at the tutorial model boundary. Verify actual zoom, stable camera after manual input, gesture cancellation, reduced motion and unchanged saved data during demonstrations. Run typechecking, focused checks regularly, then the full suite and the two-axis code review required by the implement workflow before publication.

## Delivery evidence

- The progress assertion failed before implementation. Model checks cover chapter boundaries and a newly applied Planet on a stellar Orbit; existing Planets, free Planets and planetary Orbits cannot complete the challenge.
- Browser checks cover automatic zoom and unobstructed placement, retained manual zoom, valid SVG demonstration coordinates, real-input cancellation and reduced motion. Wrong-selection recovery includes objects in Zones and on Jump Routes.
- The full local run exercised 886 tests: 883 passed; three long browser workflows exceeded their unchanged 30-second budget. All three passed on the production bundle, alongside all ten tutorial journeys (13/13). The complete GitHub CI also passed at `d31f3a33`.
- Review identified a Driver refresh race that temporarily reparents a focused popover through `body`. A resize regression reproduced the lost Next-button focus. The fix restores only the actually focused control after positioning, while respecting explicit focus elsewhere; both behaviors pass in the final production checks.
- Both review axes have no residual hard findings. Small repeated entity-selector definitions were retained rather than adding an interface solely to share those strings.
- Final production build, TypeScript check and ESLint passed. Browser evidence is retained under `test-results/tutorial-dynamics-final`; full-run traces are under `test-results/local-test-1797003048145-40032-e497015f`.

## Rebase onto the reworked editor interface

Origin fetched on 2026-12-15; the branch now sits on origin/main `a3a6f5c5` (PR #99). The nine PR #97 commits were squashed into one before rebasing because every commit conflicted in the same files (BaselinePage, ObjectPalette, WorkspaceDock, WorkspaceMapHelp).

Adaptations to the new interface:

- Add catalogue: tutorial anchors moved onto the two-column catalogue, its Orbit/Cluster actions and the new `AnnotationPalette`. On phones the type column replaces the categories, so the guide re-evaluates its target after every click.
- Placement: Add ends with the dock's Done button (`Done, return to Select`), which now receives the cue; Star and Jump Point placement anchor on the target Zone instead of the placement status, which the tool guide may host.
- Panels: Hierarchy and Inspect are lateral tabs; popovers for side-panel targets open toward the map so they never cover the rows to select.
- Sharing: player preview and links live in the Players menu, not Map files.
- Inspector: object Player visibility applies immediately; the visibility step and tip no longer mention Apply changes.
- Annotations: the dock's Annotations toggle replaces Annotate map. Help lists Tutorials first, matching its position in the guide.

Verification: lint, typecheck, 840 pure tests, and the tutorial, panel and gesture-arbitration browser files pass locally. Desktop and phone tutorial starts were checked in the development app.

## Adapted and added tutorials

Accepted on 2026-12-15, same baseline (origin/main `a3a6f5c5`).

Adapted:

- Instructions are shorter and point to the tool guide (`?`) for the full gesture list.
- Touch screens: wording says Tap, and gesture demonstrations show a fingertip instead of a mouse cursor.
- The Undo tip mentions Tools → History.
- Orbit creation follows the two-click flow on main: a new `orbit-size` state asks to size the Orbit and confirm it after centering.
- The Share chapter keeps its visibility steps and backup step: player visibility exists only to shape what players see.

Added:

- Manipulate: select and move a group (Shift-click or long-press), then move a Zone.
- Connect: place an object on a Jump Route; it completes from saved route contents.
- Share: live presentation from the Players menu (Start presentation, Frame on…).
- Contextual guides that open the first time their surface appears: Prepared discoveries, Search and Filters. Guides for targets inside a dialog open beside it when there is room, so Search results stay visible.

Verification: lint, typecheck, 841 pure tests; tutorial (11), panel, gesture-arbitration and player-presentation browser files pass. The phone app shows Tap wording and the fingertip demonstration.

## Every guided step continues from a Warden action

Feedback on 2026-12-16: the Share steps only advanced with Next, Apply or Discard sent the guide back to its first instruction, the Hierarchy visibility submenu sat under the popover, and some targets were wrong.

- Share steps now complete from editor signals, not saved data alone: Apply or Discard after Edit, selecting another Hierarchy row, a visibility change (Inspect or Hierarchy), a backup download, closing the player preview after opening it, a generated player link, and a started presentation. Next stays available to skip.
- Inspect, save and share ends with Chapter complete, so its last action has somewhere to go.
- Targets: Apply changes carries `data-tutorial="object-apply"` (the old selector matched no label); the Hierarchy step points at another row; the visibility step targets the whole submenu, and popovers for targets inside a menu open beside it.
- The route recap step was folded into Place an object on a Jump Route, which opens with "Your Zones are connected."
- Audit of the other guides: Build, Manipulate, Connect, practice and annotations already completed from map data; only the final summaries use Finish.
- Feature tips (Inspect, Orbit, Visibility, playback, Encounters, Fields, Discoveries, Search, Filters) remain short explanations with Next or Done.

Verification: lint, typecheck, 842 pure tests; tutorial, panel and player-presentation browser files (20) pass.

## Feature tips continue from Warden actions

Decision on 2026-12-16 (baseline origin/main a3a6f5c5): feature tips also advance from actions; Next and Done only skip.

- Each tip step names a `TipSignal` (`utils/editor-feature-tutorial.ts`); `BaselinePage` reports its current value and the tip continues, or closes on its last step, once the value differs from when the step appeared.
- Inspect: Edit → change a visibility. Orbit: resize or rotate (layout radii and rotations) → Undo. Visibility: change a level or route sharing. Playback: change the speed (pausing still closes it).
- Encounters: Create or Edit table → Save table → choose or draw an encounter. Fields: select a field → New custom field or Edit definition → Add custom field or Apply field changes.
- Discoveries: open a discovery or save a change → apply (or discard) it, measured by the pending count because a discovery may change no visibility. The dialog reports its view through a `view` event.
- Search: type a name → change a Search filter. Filters: choose any criterion.
- Replaying Search, Filters or Prepared discoveries from Help now opens the dialog they explain, like Fields and Encounters.
- Search step 2 targets the whole filters row, so its popover opens beside the dialog instead of over the results.
