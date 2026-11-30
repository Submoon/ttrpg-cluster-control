---
title: Draw and edit circles, lines, and polygons
status: in-progress
assignee: Codex
type: implementation
specification: ../spec.md
baseline: ef176ef570b436c07d518077fb90a212a884694d
triage_labels:
  - enhancement
  - ready-for-agent
---

# 04: Draw and edit circles, lines, and polygons

## Specification

[Map annotations on the Jump Cluster and Zone maps](../spec.md), user stories 2–5, 7–8, 12, and 18–24.

## What to build

Add three shape tools. The Warden can mark a radius, a boundary, or an irregular area with the same editing, labeling, and save behavior as a rectangle.

## Acceptance criteria

- [ ] Create a circle with a center and a radius point, or a line with two endpoints. Create a polygon by placing at least three vertices and invoking Finish to close it. Use the same click and tap model for all three.
- [ ] The Finish action is usable on touch and in compact layouts. Pan and pinch add no vertices. Cancelling a partial shape discards the draft. Invalid or incomplete geometry cannot enter committed workspace data.
- [ ] Every shape supports an optional plain-text label, its default style or palette color, geometry edits, individual deletion, and one Undo/Redo action per completed change. Its owner is fixed by the first point under the active ownership rule.
- [ ] Each new shape and its label, owner, and appearance survive reopening and the applicable private JSON workflows. Normal map input passes through all three shapes.

## Blocked by

- [Edit annotation geometry, labels, and color](03-edit-annotation-geometry-text-and-color.md)

## Verification

Use the existing geometry and codec tests for all shape kinds, invalid inputs, and round trips. Extend the maintained touch takeover or map-navigation journey with one polygon that adds points by tap and finishes explicitly without turning navigation gestures into points.
