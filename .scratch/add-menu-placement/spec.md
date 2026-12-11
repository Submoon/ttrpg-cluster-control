---
title: Clear Add menu and click-based Orbit placement
status: closed
---

# Clear Add menu and click-based Orbit placement

## Baseline

User-approved chat mockup: `toolbar-add-popover.html`, 2026-12-11. Implementation starts at fetched `origin/main` `933469aa` on `codex/add-menu-placement`; the original detached checkout was `32b8a08c`. Local main already equals this baseline. Preserve the untracked `.codex/` directory.

## Accepted behavior

- Keep the toolbar Add entry and upward Nuxt UI popover. Open the catalogue immediately, with category/type columns and a neighboring Add Orbit action. Preserve Zone, Jump Route and annotation entry points.
- Orbit activation closes the chooser and enters map placement directly. First click fixes a host or free center; moving previews size; second click commits the displayed geometry. No preliminary host/center or shape choice. Keep drag and touch navigation and advanced Placement controls.
- A crosshair and pointer-following type indicator identify an armed placement tool. Ordinary object inspection remains a selection, not an Add intent.
- Reuse circular Orbit preview, clearance and duplicate-geometry rules; existing handles support later ellipse edits. Existing maps, neighbors, zoom, persistence and history stay unchanged. One accepted Orbit is one history action; cancellation publishes nothing.

## Verification

Candidate: the working-tree implementation on `codex/add-menu-placement`, based on `933469aa`, verified on 2026-12-11. No dependencies or persistence schema changed. The existing mounted Orbit input owner retains one controller reservation across the two contacts; completion still uses the existing history and persistence command.

| Check | Result |
| --- | --- |
| `npm run lint` | Passed. |
| `npm run typecheck` | Passed. |
| `npm run build` | Passed; existing bundle-size and CSS sourcemap warnings remain. |
| `node scripts/playwright-pure.mjs` | 830 passed; the remaining Windows junction test was blocked by sandbox permissions, then passed unchanged outside the sandbox. All 831 cases are covered by these runs. |
| Focused Orbit pointer/touch browser journeys | 2 passed against the production build, including Enter confirmation, exact displayed geometry, cancellation, Undo, compatibility-event suppression, and pinch/resume. |
| Browser preview smoke selection | 5 passed. |
| Full browser project | 43 passed, one worker, zero retries, 11.1 minutes. |
| Development storage project | 1 passed, including aborted IndexedDB writes preserving both snapshots. |
| Desktop, portrait and landscape visual review | Passed at 1440 × 960, 390 × 844 and 844 × 390. Catalogue and cluster actions remain reachable; keyboard opening focuses the selected category's first type and Escape returns focus to the map. |
| `git diff --check` | Passed. |

Browser commands used `PLAYWRIGHT_CHANNEL=msedge` and the installed Playwright 1.65.2 runner through `node node_modules/@playwright/test/cli.js test`. The production build ran on port 3100; the development-only storage regression used a separate server on port 3101. Integrated browser commands used `--timeout=90000 --max-failures=1`, without changing repository test timeouts. Responsive and touch checks use browser emulation; they do not certify physical devices or assistive technology.

### Retained evidence and corrections

- Pure suite: `test-results/playwright-1796986945810-18608-5c264c37/`; unchanged junction case rerun: `test-results/playwright-1796987130929-15976-f462d4dc/`.
- Focused final browser journeys: `test-results/playwright-1796987254364-48060-1b383846/`.
- Preview smoke: `test-results/playwright-1796987313628-40252-c3bea54f/`.
- Full browser project: `test-results/playwright-1796987418608-51252-1755861c/`.
- Development storage: `test-results/playwright-1796988113606-15280-1dded75c/`.
- Reviewed screenshots: `test-results/add-menu-review/{desktop,menu,compact,landscape}.png`. The disposable capture script was removed after review.
- Initial browser evidence at `test-results/playwright-1796986510907-13560-e98a9cc0/` showed that treating every editing gesture as an overlay hid the placement cursor during sizing. The cursor now follows the armed creation intent, and keyboard confirmation checks actual popup ownership. The final focused and full browser runs cover the correction.
- The first broader touch run at `test-results/playwright-1796986727635-52952-524c940a/` reached its final single-tap expectation after successfully exercising pinch/resume. That assertion was updated to the accepted two-contact contract, with an explicit unpublished preview after the first tap.
- A Nuxt development watcher error involving mixed BigInt/number timestamps interrupted an earlier visual capture. Production-browser qualification avoided that watcher; the final development storage check also passed. No dependency workaround was introduced.

## Follow-up wording review — 2026-12-11

At `eb3b4a37`, with fetched `origin/main` unchanged at `933469aa`, clarify the placement hint to “Choose a type, then place it in a Zone or a Route.” Remove the repeated selected-category heading above the type list, keeping the accessible group name. The user requested four alternative arrangements for Objects, Orbits and Cluster actions; those remain chat proposals pending selection.

This copy-only follow-up passed focused ESLint, `git diff --check`, and a disposable browser check of the actual catalogue at desktop and 390px portrait widths. Screenshots are retained as `test-results/add-menu-review/revised-desktop.png` and `revised-compact.png`. No behavior tests were added and the prior full-suite results above belong to the initial implementation.

## Accepted action-column layout — 2026-12-11

The user selected “Colonne d’actions” from the four chat proposals. Starting at `3894fdcf`, with fetched `origin/main` unchanged at `933469aa`, replace the tab-like Object/Orbit heading with a plain Objects heading. Keep categories and types in the main catalogue; put the direct Orbit action and Cluster actions in a separate right-hand column. At widths of 600px or less, move those two action groups below the catalogue. Retain the toolbar Add entry, corrected placement hint and existing keyboard focus behavior.

ObjectPalette owns this presentation and exposes a Cluster slot. BaselinePage retains the existing guarded Zone and Jump Route commands and close callback. The annotation palette keeps its previous width. No creation, history, gesture, domain or persistence logic changes.

Validation for this layout follow-up: focused ESLint, Nuxt typecheck and `git diff --check` passed. The existing Orbit creation/resize and two-click placement browser journeys both passed (Edge, one worker, zero retries; `test-results/playwright-1796998287029-6776-0815ffb6/`). A disposable browser review passed at 1440×960, 390×844, 320×740 and 844×390, including reachable action groups, no horizontal clipping, keyboard opening/return, and Zone/Route activation. Reviewed captures are `test-results/add-menu-review/action-column-{desktop,compact,narrow,landscape}.png`; the temporary script was removed. Its first startup attempt failed before workspace creation because Nuxt could not fetch the page module; the endpoint subsequently returned HTTP 200 and the unchanged review passed. The earlier full qualification above is retained for unchanged logic; CI qualifies the updated PR head.

## Object hover details — 2026-12-11

Baseline: `ec77b0c4`, with fetched `origin/main` unchanged at `933469aa`. The Warden's continuous-map object groups had no SVG title, so a native hover inherited the map title. Route objects only supplied their name/type title at detail zoom. Add a shared Warden-only tooltip containing Name, readable Type and configured Visibility, available on both kinds of object at every zoom where the mark is rendered. Preserve existing accessible names and use the existing administrative marker so private visibility is excluded from image exports. Detached export renderers retain their own ordinary name/type labels.

The existing zoom/Add browser journey was extended before the fix. On the stable production renderer it failed because the hovered object's direct title was absent (`test-results/playwright-1796999133370-43184-380ed972/`). That renderer was unchanged from the current branch; earlier development attempts failed at startup, before the reproduction, with a missing dynamically imported page module. The direct DOM failure identified the missing tooltip boundary without needing instrumentation or bisection.

After the fix, focused ESLint, Nuxt typecheck, production build and four existing browser journeys passed: object hover, hosted branch transfer into a Route (including hidden captions at low zoom), changed publication state, and SVG/PNG exports (`test-results/playwright-1796999455904-3436-a8e38353/`). Assertions cover the object-specific native title and its content; they do not capture the operating system's native tooltip window. No temporary debug instrumentation remains.

## Accepted lateral panel tabs — 2026-12-11

The user selected “Languettes latérales” and requested implementation and an update to PR #99. Baseline: `f72ec09d3b0fc416836d26115b309a59138ccf18`; fetched `origin/main` remains `933469aaa845b65eddc43c2d4ad391f8085a86c6`, with no upstream commits missing from this branch. Retain the current PR branch and all preceding changes.

- Remove Hierarchy and Inspect toggles from the map toolbar. A closed panel exposes a labelled vertical tab on its own map edge, with the appropriate icon and inward chevron.
- Opening a tab reveals its existing panel and transfers keyboard focus to a usable panel control. The existing header/entity close action restores focus to the tab when focus was inside the closed panel. Keep both panels independent on desktop.
- Preserve mounted panel trees, draft/session ownership, selection, hierarchy expansion, scroll and resize state. Reuse the viewport owner's commands. No persisted data or domain changes.
- On compact screens retain the existing full-screen panel and focus containment/recovery behavior, showing one panel at a time. Close it before choosing the other edge tab. The map toolbar and bottom controls keep their measured clearances; tabs are map obstructions with touch-sized widths. At viewport heights of 450px or less, use horizontal labels so the tabs do not overlap the lower controls.
- Use Nuxt UI Button with its supported default slot, icon and trailing-icon props. Custom edge positioning belongs to MapEditorLayout because it depends on map chrome clearances and retained panel state; a modal/drawer replacement would remount the existing trees.

Verification uses existing public browser journeys, updated to close panels through their own controls, plus a focused panel journey for independent hide/reopen, retained edits, focus return and responsive recovery. No new controller seam is introduced. Review scope is the diff from the baseline above.

Two independent code-review axes found no confirmed standards or specification defects. The optional duplicated focus helper was consolidated. Responsive review at 1440×960, 390×844, 320×740 and 844×390 led to the short-screen horizontal treatment; reviewed captures remain in `test-results/add-menu-review/lateral-{tabs,panel}-*.png`. The disposable capture test was removed. Focused panel tests pass, including retained object notes across independent close/reopen and desktop/portrait/landscape transitions. Earlier test attempts incorrectly assumed a responsive close would override the pre-compact focus owner, and matched Discard without its screen-reader suffix; those test assumptions were corrected without changing the existing behavior.

Final qualification: lint, Nuxt typecheck and production build passed. All 831 pure tests passed in `test-results/playwright-1797000948767-30012-96b89d21/`; the development-storage case passed in `test-results/playwright-1797001255355-44044-af36360f/`. Browser qualification covered all 44 journeys: 18 passed before stopping to replace an obsolete toolbar-toggle cleanup in the hosted-branch test; 23 further journeys passed in `test-results/playwright-1797001697039-48628-bef42994/`; the remaining touch and two zoom journeys passed after the touch test explicitly revealed its saved selection.

The touch failure reproduced twice: the saved polygon and the primary Star were both absent from the DOM at overview scale after a pinch. A temporary probe confirmed that the public Center selected target command changed camera scale from 6.3943 to 8.3516 and revealed both marks. The existing semantic-detail rule intentionally hides Zone annotations with its objects at overview scale. The test now uses that public reveal action before testing the saved polygon's drag; no map behavior, thresholds, gesture assertions or persisted geometry changed. Diagnostic logs were removed. The full suite was resumed at remaining cases rather than repeating already successful journeys on unchanged application source.

## Add pointer and placement hint — 2026-12-11

Baseline: `36d76406`, with fetched `origin/main` unchanged at `933469aa`. Enabled buttons within the Add palettes now use a pointer cursor, including category, object type, Orbit and Cluster actions; disabled controls retain their existing disabled cursor. The hint is now exactly “Choose a type, then place it by clicking in a Zone or on a Route.” Focused ESLint and a disposable browser check passed, including computed cursors on the actual buttons and their text, category switching, and the complete hint at 1440×960 and 390×844. Reviewed captures are `test-results/add-menu-review/add-pointer-{desktop,compact}.png`; the temporary check was removed. No logic or type changes required rerunning the earlier full qualification.
