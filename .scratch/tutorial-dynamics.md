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
