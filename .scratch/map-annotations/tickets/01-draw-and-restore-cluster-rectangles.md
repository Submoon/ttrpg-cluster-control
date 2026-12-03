---
title: Draw and restore labeled Jump Cluster rectangles
status: closed
assignee: Codex
type: implementation
specification: ../spec.md
baseline: ef176ef570b436c07d518077fb90a212a884694d
triage_labels:
  - enhancement
  - ready-for-agent
---

# 01: Draw and restore labeled Jump Cluster rectangles

## Specification

[Map annotations on the Jump Cluster and Zone maps](../spec.md), user stories 1, 5, 7–8, 10, 16–18, 21–24, 26, 30, and 32.

## What to build

Draw a rectangle with an optional label on the Jump Cluster map and recover it after reopening the workspace or restoring its complete private backup. This delivers the first full annotation workflow and provides the common save, history, and rendering behavior for later annotation types.

## Acceptance criteria

- [x] The annotation tool places the two corners by click or tap, shows a draft and its Jump Cluster owner, and allows the Warden to add an optional plain-text label. Pan and pinch do not place points. Cancelling an unfinished rectangle leaves the workspace and history as they were.
- [x] A completed rectangle is private by default and uses the default readable style. The rectangle and label remain at their map positions across zoom levels. Ordinary navigation and selection reach map content underneath them.
- [x] The annotation tool can delete one saved rectangle independently. Creation and deletion each create one Undo/Redo action and use the existing durable workspace save path.
- [x] Reopening the workspace or restoring a complete private Jump Cluster JSON preserves the rectangle, label, position, and private state. Supported earlier workspaces and backups open with an empty annotation collection. Malformed current annotation data follows existing validation.

## Blocked by

None (can start immediately).

## Verification

Extend the maintained Warden create-and-reopen and map-navigation journeys with the smallest assertions for creation, click-through, and durability. Use existing geometry, history, and private codec coverage for defining points, cancellation, Undo/Redo, and backup compatibility.


## Resolution

Implemented in 04530d37 and merged at 7665a38a. Chrome passed both maintained journeys, including touch placement, pan and pinch, click-through, and IndexedDB reopening. The pure suite passed 762 checks before the final validation guard. The final revision passed 40 focused pure checks, Vue type checking, and ESLint.
