---
title: Readable Inspector and explicit editing
status: implemented
---

# Accepted Inspector proposal

Source: the user's approval of the interactive Inspector proposal, 11 December 2026. Fetch baseline: origin/main `933469aaa845b65eddc43c2d4ad391f8085a86c6`. Intentional implementation base: existing PR branch `codex/add-menu-placement` at `755bc3b0503cb6e45ec926a9145feb655a47a680` (eleven ahead, none behind).

## Direction contract

**THESIS:** Inspect is a readable record first, with one explicit editing entry. Disabled form controls no longer stand in for consultation.

**OWN-WORLD:** Inherit DESIGN.md's paper/ink/copper palette, serif record titles, shared Nuxt UI controls and restrained separators. Light and dark themes serve the same campaign editor in variable room lighting.

**STORY:** Select an entity, read its facts, choose Edit, change values, then Apply or Discard. Current player visibility remains an independent guarded command.

**FIRST VIEWPORT:** Record name and Edit at the top; current visibility next; name, player description and private GM notes lead editing. Properties and placement disclose secondary controls. The footer retains completion and save recovery.

**FORM:** `seed: none (pinned)` — user: "OK pour faire ça", approving the conversation's Inspect record/edit example. Code-led extension of an established surface; no generated assets or replacement world.

**FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance".

## Acceptance

- Objects show actual read-only text and facts, including empty values, placement and private field masks. Edit is beside the name. Preserve object and route-object session behavior.
- The edit form prioritizes name, player text and GM notes. Secondary property and placement sections retain all existing controls, and open for validation/focus requests.
- Current player visibility remains outside Apply/Discard through the existing guarded publication command; use a labeled current value, preserving all four modes and blocked-parent explanation.
- Show a changed-field count without introducing another draft owner. Preserve error recovery, hidden-panel drafts, scroll/focus recovery and compact completion actions.
- Orbit consultation follows the same record/Edit pattern while retaining its geometry, host and attachment workflows. Existing Zone/Route fact views gain a consistent prominent editing entry without changing their commands.
- Then review lower dock/Add behavior separately and propose a coherent interaction model; do not silently implement unapproved broad dock changes.

## Verification

Use the maintained public editor journeys for consultation/edit, hidden drafts, validation and placement. Run focused files/typechecking during implementation, full suite once on the final candidate, independent Standards/Spec code review, and an Impeccable rendered finish review. Preserve existing source and UI conventions.

## Review outcome

The independent Impeccable finish review accepted the rendered record and editing layout after enlarging touch targets. Edge touch emulation at 320px verified Edit, Close, visibility, Apply and Discard at 44px or larger. Standards and Spec review identified ambiguous Station names in consultation, a missing accessible placement description, obsolete props and keyboard focus loss. The corrected browser journeys distinguish saved Stations, preserve drafts and validate focus after a real write; an additional delayed IndexedDB check held the write open until Edit was visibly disabled, released it, and verified keyboard focus returned to Edit.

The [lower dock and Add proposal](dock-add.md) is a separate design recommendation, not an implemented behavior change.

The full local run passed 877 of 881 tests initially. All four failed journeys subsequently passed with the original time budgets: restored campaign properties and encounter access used the new consultation semantics; presentation relaunch passed unchanged in isolation; a real coarse-pointer shortcut hint was intercepting Center, so the hint and its popper now pass through touch input. The final Orbit pinch / pan / polygon journey passed in 27.6 seconds. Nuxt typecheck and ESLint passed. This is full-run plus focused verification, not a second clean full-suite run.
