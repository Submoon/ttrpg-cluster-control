# Placement follow-up and Inspector proposal

Mode: Operate. Retain the accepted paper/ink/copper identity and shared control styling.

Fetched baseline: `origin/main` at `933469aaa845b65eddc43c2d4ad391f8085a86c6`. Intentional implementation base: PR 99 branch `codex/add-menu-placement` at `84147a4c72aac7829e79114cd55f507bd68f16f4`, ten commits ahead and none behind main.

## Accepted behavior

- Creating an object or Orbit from an overview approaches the new mark progressively and more closely than the former minimum-detail reveal. Preserve sufficient existing zoom and honor reduced/off motion.
- Keep creation controls beside Add in the lower dock. The upper toolbar contains neither the active Add type nor Quit Add. The existing Add button displays the active type; Quit Add is adjacent and returns keyboard focus to Add when it disappears.
- Show one concise placement instruction on the map. Orbit guidance follows center/size steps; placement errors remain visible. Instructions fit between compact panel tabs.
- Preserve existing history and Search framing, creation controllers, draft guards and persistence.

## Implementation

Reuse the existing interruptible camera animation owner, distinguishing wheel accumulation from creation so fresh manual input takes over. A dedicated creation reveal uses the unobstructed canvas and a 1.5× semantic-detail floor, centers only when increasing zoom, and retains minimum pan at adequate zoom. Full motion uses a 380 ms decelerating transition; reduced/off motion reaches the same endpoint immediately.

## Inspector proposal only

Provide a readable record with Edit beside the name. Keep current player visibility separate. Editing prioritizes name, player description and private GM notes; properties and placement use secondary disclosure. Apply/Discard and a changed-field count remain visible at completion. Use the same interaction pattern for objects, Orbits, Zones and Routes. A conversation-only interactive example demonstrates Edit/Apply/Discard; production Inspector is unchanged pending the user's choice.

## Verification

Existing creation journey now checks progressive camera transforms, immediate reduced-motion framing, dock ownership and quit focus. Geometry tests protect current zoom and centering. Existing zoomed placement and touch takeover journeys cover neighboring controls and gestures. Temporary screenshots cover desktop light/dark and 390/320 px compact layouts.

Passed: 15 focused pure tests; five maintained browser journeys (launch/reload, animated and reduced-motion placement, zoomed placement, high-zoom selection, touch takeover); Nuxt typecheck; changed-file ESLint; diff whitespace check. The temporary capture journeys and Inspector Edit/Apply/Discard/320px checks also passed. The full suite and production build are not repeated for this follow-up; prior qualification remains recorded in the existing PR.

The Impeccable motion CLI could not resolve the application's setup selectors. Equivalent public-UI captures were made with Playwright, with before/intermediate/settled frames, filmstrips and camera samples in `test-results/placement-motion`. The fresh Impeccable motion reviewer returned **ship** for visible continuity and reduced-motion behavior, with no material fixes. Sparse screenshots do not certify GPU frame rate, exact easing or physical-device performance.
