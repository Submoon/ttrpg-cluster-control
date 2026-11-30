---
title: Anchor annotations to Zone detail and preserve them in Zone copies
status: closed
assignee: Codex
type: implementation
specification: ../spec.md
baseline: ef176ef570b436c07d518077fb90a212a884694d
triage_labels:
  - enhancement
  - ready-for-agent
---

# 02: Anchor annotations to Zone detail and preserve them in Zone copies

## Specification

[Map annotations on the Jump Cluster and Zone maps](../spec.md), user stories 9–16, 25, and 30–32.

## What to build

Start a rectangle inside a detailed Zone, keep its geometry attached to that Zone, and export and import the Zone with its local annotation. The same owner behavior applies to annotation types added later.

## Acceptance criteria

- [x] A first point inside a Zone shown in detail selects and displays that Zone as owner. A first point elsewhere selects the Jump Cluster. Subsequent points and zoom changes keep the original owner.
- [x] A local rectangle can extend outside its owner's frame and appears at its full extent when the Zone is shown in detail. Its geometry has no effect on frame dimensions or semantic zoom. A Cluster rectangle stays visible in detail and overview.
- [x] Moving the Zone moves its local geometry and label while Cluster annotations retain their world positions. Deleting the Zone removes its owned annotations in the same workspace action, and Undo restores the Zone and its annotations together.
- [x] A complete private backup restores both scopes. A standalone Zone JSON carries its own annotations, and a reviewed import makes independent annotations with fresh identities under the copied Zone. The imported marks retain their Zone-local geometry, content, appearance, and publication flags. Earlier supported Zone files open with empty annotations.

## Blocked by

- [Draw and restore labeled Jump Cluster rectangles](01-draw-and-restore-cluster-rectangles.md)

## Verification

Use the existing continuous-map geometry and edit-command tests for first-point ownership, cross-frame geometry, and Zone movement. Extend the history and reviewed Zone import coverage for cascade Undo, independent copies, and file round trips.

## Resolution

Implemented in b1fee02b, reconciled with editing at 5742004c, and merged at cbd44d69. The combined candidate passed 51 focused pure checks, two Chrome journeys, lint, and type checking. The standalone slice also passed 120 focused pure checks and three Chrome journeys covering Zone ownership, cross-frame rendering, and Zone deletion with Undo. The four environment-related failures from the initial broader pure run passed in an isolated escalated run.
