---
title: Prepare and apply Zone discoveries
status: closed
closed_on: 2026-12-01
type: implementation
label: wayfinder:implementation
parent: ../spec.md
triage_labels:
  - enhancement
  - ready-for-agent
---

# 01: Prepare and apply Zone discoveries

## What to build

Let the Warden prepare several named discoveries from the existing Zone visibility actions, keep them between sessions, and manage them in a dedicated list. The Warden can review the actual player map for a discovery, apply its Zone changes together, and undo the application.

## Blocked by

None. Start from the [specified repository baseline](../spec.md#repository-baseline).

## Specification

[Prepare and review player discoveries before sharing](../spec.md) defines the approved workflow, disclosure boundary, and verification strategy.

## Acceptance criteria

- [x] The Warden can add a Zone publication setting to a named discovery from the existing visibility actions. The dedicated list supports several pending discoveries per Jump Cluster and lets the Warden find, rename, adjust, review, and discard them. Ordinary immediate visibility actions remain available.
- [x] Pending discoveries survive reopening the workspace and restoring a complete Jump Cluster backup in an independent workspace. Earlier valid workspaces and backups open with an empty pending list. Ordinary player previews and exports continue to show the applied map and exclude private preparation data.
- [x] The review renders the proposed player projection and shows additions, removals, and changed content compared with the current applied projection, including on first share. For example, revealing a Zone shows the name, permitted player text, and Fields of a station that becomes visible indirectly. Matching entities across projections prevents public ID renumbering from appearing as a content change. Any source correspondence stays private.
- [x] The review follows changes to the current map. It identifies disappeared Zone targets before confirmation. The Warden can apply remaining valid changes after the warning. When every target is unavailable, the discovery stays available to adjust or discard.
- [x] One confirmation applies the valid Zone settings to the current map and consumes the pending discovery in one accepted workspace action. Undo restores the previous settings and the pending entry together. Redo reinstates the applied settings and consumes the entry again. The existing editor guards reject an operation that has lost its workspace context.
- [x] The ordinary player preview shows the applied result. With the map unchanged after Apply, it agrees with the proposed projection shown in the review. The Warden can generate a link explicitly through the existing sharing action.
- [x] Verify preparation and application through the Warden workflow. Use focused projection and command tests for indirect disclosure, changed inputs, invalid targets, one-action history, and public ID renumbering. Exercise versioned persistence and a complete-backup round trip at the existing codec and restore boundaries.

## Resolution

The Warden can prepare, manage, review, apply, undo, and redo named Zone discoveries. Pending entries survive complete backup restoration and stay private until application. The Zone workflow landed in `d4750174`, with the review fixes in `29d3c33c`.
