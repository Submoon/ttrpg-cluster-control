---
title: Make map editing predictable and readable
status: closed
---

# Accepted UX corrections

Source: the user's approval of F1–F9 in [the UX review](report.md), 11 December 2026.
Baseline fetched before implementation: origin/main and local main at `933469aaa845b65eddc43c2d4ad391f8085a86c6`; intentional implementation base is the current PR branch `codex/add-menu-placement` at `942cbaf9e2e139a36edeb8376c80e2c0e092f417` (nine commits ahead, no missing main commits).

## Acceptance

- F1: successful object/Orbit placement immediately reveals its result; automatic zoom is explicitly permitted when needed. Preserve the existing two-click Orbit and Add catalogue.
- F2: lower controls remain reachable on narrow viewports with reduced motion and long playback notices.
- F3: Move/Placement names the actual target, distinguishing an object from its owning Zone.
- F4: separate current player visibility from the values form. Give the visibility action one clear immediate-apply contract; retain draft protection and committed-only player projection.
- F5: identify unapplied work, offer resume, mark the hidden Inspector, and acknowledge browser durability truthfully.
- F6: prioritize named commands, readable placement instructions and contextual first-object guidance; avoid mandatory onboarding.
- F7: a named Players entry connects preview, live presentation and snapshot sharing; Files owns private backup/import and exports. Preserve existing projection, export and focus workflows.
- F8: retain map identity and palettes while reducing repeated Inspector classifications, tiny metadata, nested chrome and heavy shadows.
- F9: retain current Jump Cluster identity on compact screens.

## Implementation and verification

Operate-mode refinement of the existing editor, not a replacement visual theme. Reuse existing controllers, publication guard, writer and map camera. No parallel draft or persistence owner.

Use the established public UI journeys and existing controller/domain seams from repository testing guidance. Extend the owning journeys for visible creation, immediate visibility versus value drafts, compact controls and player entry navigation; keep cosmetic checks temporary. Run focused files and typechecking during implementation, then the full suite once on the final candidate. Review Standards and Spec independently against the implementation base before committing on the current branch and updating PR 99.

## Additional Impeccable analysis

The user subsequently requested consistent controls across the application and explicitly confirmed retaining the paper/ink/copper cartographic identity. Impeccable's document workflow records the incumbent rules in `DESIGN.md` and `.impeccable/design.json`; product initialization was unnecessary because the task concerns established visual primitives. Shared Nuxt UI defaults and map-command CSS now own control shapes, text sizes and enabled cursors. Icon-only sizing no longer enlarges labelled commands; Search and Filters use the same command geometry. Long form explanations sit below their labels. Palette, editing owners and action states remain intact.

The engine was installed successfully after the user requested the missing automatic analysis. Source detector scanned `components` before edits and returned one advisory: `animation: ElasticFrameGrowthAnimation` in ContinuousWardenMap.vue. This is a TypeScript annotation, not CSS easing; the corresponding authored animations use ease-out, so it is a false positive.

A rendered scan used the engine's CDP mode on the isolated populated editor at 390×844, with reduced motion. It reported the cream/beige body palette and a generic bounce rule in the loaded CSS. The paper palette is intentionally retained as the accepted cartographic identity, not treated as an automatic defect. No active bounce was observed in the reduced-motion rendered state. These are detector signals, not usability measurements or a clean-scan claim. No project detector ignores or hooks were installed.

## Verification

- F2 reproduced in the owning compact browser journey after reload with reduced motion: Add was only 69.9% in the viewport. The same test passes after constraining the grid track and wrapping playback feedback.
- Focused launch/panel/history browser files: 6 passed, including automatic object reveal, compact header identity, retained drafts and history focus return.
- Publication command file: 14 passed, including route-object publication preserving values and existing draft/capacity guards.
- Player presentation/journal/publication selection: 6 passed before an obsolete Files focus expectation failed; corrected to Players. The complete mixed-discovery/link journey subsequently passed, including Stay/Apply protection for the separate current-visibility action.
- Lint, Nuxt typecheck, native-core typecheck, Markdown link checks and production compilation passed. The build retains the existing bundle-size and CSS sourcemap warnings.
- Visual checks used a public synthetic campaign import in isolated Edge contexts. Desktop/light, object/light, object/dark, hidden draft, compact and Players captures are retained under `test-results/ux-implementation/`. Disposable scripts were removed and their browsers closed.
- The first full run completed all 832 pure tests and the storage case, then was stopped during browser journeys after the user's control-consistency request. It does not qualify the final UI; the final run will cover the harmonized candidate.
- Shared-control measurements after harmonization: Tools, Players, Files, Search and Add all render 14px labels, 44px height, 2px corners and pointer cursors. Captures cover light/dark desktop, dark portrait and the Add catalogue at 320px width.
- Core text, muted-text and primary-action token pairs have contrast ratios from 6.11:1 to 14.72:1 across both themes. This is a token check, not an accessibility certification.
- The final broad run passed 876 cases, then reproduced a delayed Search focus takeover when opening Players. Trace focus events showed Players → menu → map; the existing Search invalidation now cancels its pending frame when Players/Files opens. The Search controller file passed all 49 cases, including the added supersession case, and the normal global Search browser journey passed.
- Resuming the three remaining presentation journeys exposed a second integration issue: Frame on view sampled the still-open menu as an obstruction, shifting the expected camera center by 128px. Framing actions now await the existing menu-close settlement and retain workspace/target ownership checks. Presentation startup remains synchronous. All three presentation journeys then passed with the original geometry assertions and time budgets. All projects are covered: 833 pure, 46 browser, and one development-storage case. No diagnostic instrumentation remains.

## Independent reviews

- Standards: the journal originally received an unmounted menu row as its focus opener. It now receives the persistent Tools trigger; the owning journal journey verifies focus return. Shared searchable selects now use the same field shape. Follow-up review found no remaining confirmed standards issues.
- Spec: route-object Move instructions were behind a Zone-only guard; they now name the object and its supported Route drag action. Empty draft names now fall back to the committed name, preserving Draft and Resume signals. Both owning browser journeys pass. The stale README route to Prepared discoveries was corrected to Players. Follow-up review found no remaining substantive scope issues.

Both review axes also inspected the final Search cancellation and presentation menu-settlement corrections and found no confirmed remaining issues.

## Resolution

Implemented F1–F9 and the subsequently approved shared-control harmonization on the existing PR branch. Retained the accepted Add catalogue, two-click Orbit, object hover details, edge tabs, palettes and existing draft/history/storage owners. The shared visual reference is `DESIGN.md`, with the Impeccable design-panel sidecar at `.impeccable/design.json`. No persistence schema or dependency changes. Local verification covers 880 distinct cases across all projects, using the broad run followed by the focused regression reruns documented above. Production build passed; temporary diagnostics and browser scripts were removed.
