---
title: Edit annotation geometry, labels, and color
status: closed
assignee: Codex
type: implementation
specification: ../spec.md
baseline: ef176ef570b436c07d518077fb90a212a884694d
triage_labels:
  - enhancement
  - ready-for-agent
---

# 03: Edit annotation geometry, labels, and color

## Specification

[Map annotations on the Jump Cluster and Zone maps](../spec.md), user stories 5, 18–21, 23–24, and 30.

## What to build

Select a saved rectangle in the annotation tool, correct its shape or label, and distinguish it using a palette color. This establishes an edit flow that is shared by the other annotation types.

## Acceptance criteria

- [x] The annotation tool can select a saved rectangle and change its defining geometry, add, change, or remove its label, and choose a palette color or the default style.
- [x] While editing, changes are visible as a draft. Cancelling restores the saved annotation without an additional history entry. Applying creates one Undo/Redo action and preserves the annotation's identity and owner.
- [x] The chosen geometry, plain-text label, and palette setting survive reopening and a complete private backup round trip. Labels and marks remain readable with the editor's light and dark palettes.
- [x] Selection and editing are confined to the annotation tool. A saved rectangle and its label remain passive during ordinary navigation.

## Blocked by

- [Draw and restore labeled Jump Cluster rectangles](01-draw-and-restore-cluster-rectangles.md)

## Verification

Use the existing editor save, cancellation, and history seams to check committed and cancelled changes. Reuse a maintained desktop or compact editor journey for reaching and using the editing controls, and verify saved appearance through the existing private codec.

## Resolution

Implemented in 65864a08 and merged at 52f45a16. The controller, history and codec checks passed 33 targeted cases. ESLint, Nuxt type checking and the Chrome navigation journey passed. The browser edit workflow confirmed geometry, label and color in the saved map after reopening. The full integrated suite will repeat the maintained journey.
