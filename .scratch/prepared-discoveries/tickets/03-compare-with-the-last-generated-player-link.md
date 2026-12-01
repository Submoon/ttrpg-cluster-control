---
title: Compare a discovery with the last generated player link
status: closed
closed_on: 2026-12-01
type: implementation
label: wayfinder:implementation
parent: ../spec.md
triage_labels:
  - enhancement
  - ready-for-agent
---

# 03: Compare a discovery with the last generated player link

## What to build

Let the Warden see what the prospective player map changes since the last generated link in addition to the changes attributable to the selected discovery. Preserve that comparison reference through reopening and complete backup restoration, including after Undo.

## Blocked by

[Prepare and apply Zone discoveries](01-prepare-and-apply-zone-discoveries.md) supplies the review that displays the second comparison, the private persistence and restore path, and the projection comparison used for both views.

## Specification

[Prepare and review player discoveries before sharing](../spec.md) defines when the comparison reference advances, what backups carry, and which behaviors to verify.

## Acceptance criteria

- [x] The Warden can review a Zone discovery against the current applied player projection and the exact player document carried by the last generated link. The last-link comparison includes public edits made outside the discovery that survive in the proposed map. A Jump Cluster without a reference still gives a useful first-share review against the current applied projection.
- [x] The Warden's successful generation of a player link advances the reference to the exact player document in that link, including a public edit made since Apply. Copying, file exports, and failed or superseded generation leave the reference intact. A delayed result for a displaced workspace cannot change the active Jump Cluster's reference.
- [x] After applying a discovery and generating a link, Undo restores the visibility settings and pending discovery while keeping the generated snapshot as the review reference. Redo also preserves the reference. Each link continues to open its own snapshot.
- [x] The last generated player document and any private correspondence needed for meaningful comparison survive reopen and complete backup restoration in an independent workspace. Earlier valid data opens without a reference. Generated links and player exports retain their existing formats and exclude private correspondence and preparation data.
- [x] Extend the existing complete-backup browser journey to restore a pending Zone discovery and a previously generated snapshot in independent storage, then verify the review's cumulative changes. Focused tests cover exact reference capture, a post-Apply edit, failure, supersession, workspace replacement, history traversal, and snapshot-local public ID renumbering.

## Resolution

The review compares the proposed map with the actual document carried by the last generated link. The reference survives Undo, Redo, reopening, and complete backup restoration. The independent-storage Edge restoration journey passed. This workflow landed in `4d3fb62c`, with the review fixes in `29d3c33c`.
