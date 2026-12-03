---
title: Map annotations
status: open
framing_status: approved
---

# Map annotations

The user approved this framing on 2026-11-30. It provides the decisions for the implementation specification and ticket breakdown.

## Source issue

[Annotations and schematic zones](https://github.com/Submoon/ttrpg-cluster-control/issues/11), fetched on 2026-11-30. The issue is open, labelled `enhancement` and `priority:P2`, and has no comments. It requests visual reference marks, with tools for rectangles, circles, polygons, lines, and text. Shapes can carry labels. Individual annotations can be deleted, persist with the workspace, and survive a data export and import. The issue cites the completed [interface revamp](https://github.com/Submoon/ttrpg-cluster-control/issues/3).

## Baseline

Framing uses fetched `origin/main` at `ef176ef570b436c07d518077fb90a212a884694d`. Local `main` and the detached worktree match that revision. The baseline includes the named local-map meaning of [Zone](../../CONTEXT.md), introduced by [Zones and catalogue objects on routes](https://github.com/Submoon/ttrpg-cluster-control/pull/79).

## Confirmed decisions

### Drawing and editing

- The Warden can draw a rectangle, circle, polygon, or line, and can place standalone text. Each shape or line can carry an optional text label that follows it. Standalone text is an annotation with its own position and publication setting.
- Drawing uses clicks or taps to place points. An explicit Finish action closes a polygon.
- The annotation tool can edit each annotation's geometry, text, color, and publication, and delete annotations individually. The first release provides a default style and a per-annotation color palette. During normal navigation, annotations pass pointer and touch input through to the map.

### Map ownership and visibility

- The first release supports annotations on both the Jump Cluster map and local Zone maps.
- The first point fixes the owner for the whole drawing and displays the chosen scope. A point inside a Zone shown in detail selects that Zone. A point elsewhere selects the Jump Cluster. Later points can cross a Zone envelope without changing ownership. [ADR 0006](../../docs/adr/0006-anchor-map-annotations-to-their-owner.md) records the durable ownership rule.
- Zone annotations use Zone-local positions, follow their Zone when it moves, and appear at its detail level on Warden and player maps. They retain their full extent across the Zone boundary. Zone envelope sizing is independent of annotation geometry.
- Jump Cluster annotations remain visible at their map positions at every zoom level, including Zone detail.

### Publication, backups and exports

- Each new annotation is private until the Warden explicitly publishes it. The player projection includes the appearance and text of a published annotation. A local annotation is eligible only while its Zone is Revealed. Jump Cluster annotations are eligible independently of Zone publication. The Warden preview, player document, player link, reader, and player images use the same rules.
- A complete private Jump Cluster backup preserves its Cluster and Zone annotations and their publication settings. A standalone private Zone JSON file carries the Zone's own annotations. Import creates them with the independent copy at their original local positions and retains their publication settings. The destination Zone's disclosure still governs what players can see.
- Warden and player images include annotations in both PNG and SVG. Entire Cluster includes Cluster annotations. Selected Zone includes that Zone's local annotations. Current Viewport captures annotations visible at both levels in the exported viewport. Each player image includes only eligible public annotations.

## Editor and compatibility behavior

- One completed create, edit, publication change, or delete uses the editor's normal save and Undo/Redo path. Cancelling a draft leaves the saved annotation intact. Deleting a Zone removes the annotations it owns as part of the same operation.
- Older supported private backups and player documents open with an empty annotation collection. A published Cluster annotation can appear in an otherwise empty player document.
