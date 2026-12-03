---
title: Publish annotations in player maps, documents, and links
status: closed
assignee: Codex
type: implementation
specification: ../spec.md
baseline: ef176ef570b436c07d518077fb90a212a884694d
triage_labels:
  - enhancement
  - ready-for-agent
---

# 06: Publish annotations in player maps, documents, and links

## Specification

[Map annotations on the Jump Cluster and Zone maps](../spec.md), user stories 15–16, 23, 26–29, 31, 36–39, and 41.

## What to build

Choose which annotations players can see, preview that choice, and share it through a player JSON document or link. Players can navigate normally through the published marks.

## Acceptance criteria

- [x] The annotation tool publishes and unpublishes any supported annotation explicitly. New marks start private. A change is saved and undoable. Complete restore and independent Zone copy preserve the setting for each annotation.
- [x] A published Cluster mark is eligible independently of Zones. A published local mark is eligible only while its owner Zone is Revealed. Reducing disclosure suppresses the mark and preserves its publication choice for a later Revealed state.
- [x] The Warden preview and detached reader consume the same allowed projection through the current player document and share-link workflows. A published Cluster annotation alone makes an otherwise empty player scene eligible to share. Older supported documents and links open with empty annotations.
- [x] The projection carries only eligible geometry, displayed text, color, and public positioning relationships. It uses document-local identities. Private marks and source identities stay outside player outputs. An earlier exported document or link keeps its snapshot contents.
- [x] On player maps, local marks appear at Zone detail, Cluster marks stay visible at every zoom, and neither kind captures normal map interaction.

## Blocked by

- [Anchor annotations to Zone detail and preserve them in Zone copies](02-anchor-annotations-to-zones.md)
- [Draw and edit circles, lines, and polygons](04-draw-circles-lines-and-polygons.md)
- [Place and edit standalone map text](05-place-standalone-text.md)

## Verification

Extend existing player projection, codec, and share-link coverage for eligibility, suppression and restoration, all geometry kinds, annotation-only scenes, and privacy. Reuse the maintained publication and isolated reader journeys for the end-to-end preview and sharing path.

## Resolution

Implemented in acfc467b and merged at 2983b8d2. The broad player checks passed 130 tests, and the final focused rerun passed 46. Lint, Vue type checking, and a Nuxt production build passed. Both Chrome journeys passed against that build, including publication, Undo/Redo, preview, isolated link reload, and an annotation-only player file. The initial development-server attempt timed out on first load.
