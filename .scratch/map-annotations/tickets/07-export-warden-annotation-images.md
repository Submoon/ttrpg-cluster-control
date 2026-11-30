---
title: Export Warden PNG and SVG with annotations
status: in-progress
assignee: Codex
type: implementation
specification: ../spec.md
baseline: ef176ef570b436c07d518077fb90a212a884694d
triage_labels:
  - enhancement
  - ready-for-agent
---

# 07: Export Warden PNG and SVG with annotations

## Specification

[Map annotations on the Jump Cluster and Zone maps](../spec.md), user stories 33–35.

## What to build

Download Warden images that include saved annotations at the appropriate map scale, with their full readable geometry and text.

## Acceptance criteria

- [ ] Entire Cluster includes Cluster annotations. Selected Zone includes that Zone's local annotations. Current Viewport preserves the visible Cluster and detailed Zone annotations within the captured crop.
- [ ] Warden images include eligible private and published annotations and show only applied data. The export uses the same annotation appearance for PNG and SVG with the existing active and print palettes.
- [ ] For automatically framed scopes, the bounds include eligible marks and text. A Zone annotation extending past its frame appears in full in its Selected Zone export. Viewport exports retain the requested crop.
- [ ] All supported geometry kinds, labels, standalone text, and palette colors survive the export and retain readability.

## Blocked by

- [Anchor annotations to Zone detail and preserve them in Zone copies](02-anchor-annotations-to-zones.md)
- [Draw and edit circles, lines, and polygons](04-draw-circles-lines-and-polygons.md)
- [Place and edit standalone map text](05-place-standalone-text.md)

## Verification

Extend the existing Warden scene and image tests with scope, bounds and content assertions, then reuse a maintained download journey for a representative SVG and PNG.
