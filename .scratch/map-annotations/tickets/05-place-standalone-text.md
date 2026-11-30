---
title: Place and edit standalone map text
status: closed
assignee: Codex
type: implementation
specification: ../spec.md
baseline: ef176ef570b436c07d518077fb90a212a884694d
triage_labels:
  - enhancement
  - ready-for-agent
---

# 05: Place and edit standalone map text

## Specification

[Map annotations on the Jump Cluster and Zone maps](../spec.md), user stories 6–7 and 17–24.

## What to build

Place a plain-text note directly on the map and manage it as an independent annotation with its own anchor, styling, and saved identity.

## Acceptance criteria

- [x] The text tool places a standalone annotation at one deliberate click or tap. Text and a default or selected palette color are editable without creating a shape. The anchor uses the active first-point ownership rule.
- [x] The annotation tool can move its anchor without changing its owner, edit its text and color, cancel pending changes, and delete it independently. Each completed change is undoable through the existing history flow.
- [x] The text stays readable and passive during normal navigation. Its position, text, and appearance survive reopening and the applicable private JSON workflows.
- [x] Standalone text starts private and retains its own publication setting independently of nearby shapes or labels.

## Blocked by

- [Edit annotation geometry, labels, and color](03-edit-annotation-geometry-text-and-color.md)

## Verification

Use existing geometry, workspace history, and private codec boundaries for placement, edit, cancellation, ownership, and round trips. Include a representative placement or edit in the maintained editor workflow.

## Resolution

Implemented at 17866f11 and merged at 7a897219. The focused pure suite passed 60 checks covering text history, privacy, legacy compatibility, and independent Zone copy. Lint, type checking, and the maintained Chrome placement and reload journey passed. The light desktop and dark compact captures confirmed readable text and unobstructed controls.
