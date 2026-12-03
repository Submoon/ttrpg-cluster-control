---
title: Export player PNG and SVG with published annotations
status: closed
assignee: Codex
type: implementation
specification: ../spec.md
baseline: ef176ef570b436c07d518077fb90a212a884694d
triage_labels:
  - enhancement
  - ready-for-agent
---

# 08: Export player PNG and SVG with published annotations

## Specification

[Map annotations on the Jump Cluster and Zone maps](../spec.md), user stories 29, 36, and 40.

## What to build

Download player images from the same public scene used by the player preview and reader. The selected map scope controls which eligible published annotations appear.

## Acceptance criteria

- [x] Entire Cluster includes eligible Cluster annotations. Selected Zone includes the eligible local annotations of the selected Revealed Zone. Current Viewport includes both levels when visible inside the captured crop.
- [x] The public scene is the sole source for annotation geometry, text, color, ownership, and image bounds. Private and suppressed annotations have no effect on exported content or framing.
- [x] Auto-framed images include the complete displayed geometry and text for the chosen scope, including local marks beyond their Zone frame. An otherwise empty Cluster with an eligible public annotation can produce an image.
- [x] The existing player download flows use the same eligible scene for readable SVG and PNG across preview and reader, including all supported annotation kinds.

## Blocked by

- [Publish annotations in player maps, documents, and links](06-publish-annotations-to-player-maps.md)

## Verification

Extend existing player scene and image serialization coverage for all scopes, annotation-only scenes, and private geometry that would otherwise change bounds. Reuse the maintained player reader and download journey for a representative real artifact.

## Resolution

Implemented in 8be9bdfd and merged at 87668f51. The slice passed 45 focused pure checks, ESLint, Vue type checking, and the maintained Chrome reader journey against a local development server. Chrome downloaded and verified the SVG and PNG, including escaped annotation text and rendered annotation stroke pixels.
