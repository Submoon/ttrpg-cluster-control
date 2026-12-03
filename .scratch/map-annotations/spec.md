---
title: Map annotations on the Jump Cluster and Zone maps
status: closed
triage_labels:
  - enhancement
  - ready-for-agent
---

# Map annotations on the Jump Cluster and Zone maps

## Problem Statement

A Warden preparing a campaign needs to outline areas, trace lines, and leave notes on a schematic map. The editor provides Zones, catalogue objects, Orbits, and Jump Routes for the campaign's actual map entities. Those entities carry relationships and rules that a visual reference does not need. The Warden needs a way to draw and label references at both map scales, keep them with the campaign, and choose which ones players can see.

## Solution

Add an annotation tool to the continuous Warden map. The Warden can draw rectangles, circles, polygons, and lines with optional labels, or place standalone text. The first point determines which map owns the annotation and the tool shows that choice. Annotations can be edited, colored, published, or deleted individually from the tool. During ordinary navigation they leave map gestures and entity selection available.

Saved annotations travel with the private data that owns them. Explicitly published annotations appear consistently in player maps, documents, links, and images. A local annotation appears to players only when its Zone is Revealed.

## User Stories

1. As a Warden, I want to draw a rectangle, so that I can mark the extent of a region.
2. As a Warden, I want to draw a circle, so that I can indicate an area around a point.
3. As a Warden, I want to draw a polygon and choose when to finish it, so that I can mark an irregular area using deliberate point placement.
4. As a Warden, I want to draw a line, so that I can mark a boundary or direction on the map.
5. As a Warden, I want to label a shape or line, so that its meaning stays with it when I change its geometry or move its Zone.
6. As a Warden, I want to place standalone text, so that I can leave a note where a shape would add clutter.
7. As a Warden, I want to place points by click or tap, so that I can use the same drawing model on a desktop or touchscreen.
8. As a Warden, I want ordinary pan and pinch gestures to remain available, so that I can reposition the view without placing accidental points.
9. As a Warden, I want a drawing to belong to a Zone when I start inside its frame while it is shown in detail, so that I can annotate the local map directly.
10. As a Warden, I want other starting points to create Jump Cluster annotations, so that I can mark space between Zones and draw across their overview.
11. As a Warden, I want the tool to show the owner after the first point, so that I can tell where the drawing will be saved.
12. As a Warden, I want a drawing to keep its first owner when I place later points across a frame or change the zoom, so that the canvas does not reassign it mid-drawing.
13. As a Warden, I want a Zone annotation to keep its full shape past the frame without resizing the Zone, so that I can draw a reference that crosses the boundary.
14. As a Warden, I want local annotations to move with their Zone and Jump Cluster annotations to stay at their map positions, so that moving Zones preserves the placement I intended.
15. As a Warden, I want local annotations to appear with their Zone detail, so that the overview remains readable.
16. As a Warden, I want Jump Cluster annotations to stay visible as I zoom into a Zone, so that regional references remain available while I consult local detail.
17. As a Warden, I want annotations to pass through clicks and gestures in normal map modes, so that I can navigate and select map entities even where marks overlap them.
18. As a Warden, I want a readable default style, so that I can add an annotation without first choosing its appearance.
19. As a Warden, I want a color palette per annotation, so that I can distinguish nearby references.
20. As a Warden, I want to change an annotation's geometry and text in the annotation tool, so that I can correct a drawing or note in place.
21. As a Warden, I want to cancel a draft, so that I can abandon a new drawing or undo my uncommitted changes to an existing one.
22. As a Warden, I want to delete one annotation from the annotation tool, so that I can remove an obsolete reference independently.
23. As a Warden, I want completed annotation changes to use Undo and Redo, so that a mistaken edit, publication change, or deletion is recoverable in the usual way.
24. As a Warden, I want to find my saved annotations when I reopen the workspace, so that my visual preparation survives a reload.
25. As a Warden, I want a Zone deletion to remove its associated annotations in the same operation, so that the deleted map leaves no orphaned references and Undo restores them together.
26. As a Warden, I want new annotations to start private and to publish each one explicitly, so that I can prepare secrets alongside public references.
27. As a Warden, I want to change the publication of an existing annotation, so that subsequent previews and shares reflect my current choice.
28. As a Warden, I want local annotations to respect their Zone's Revealed state, so that a published local note cannot expose a non-Revealed Zone.
29. As a Warden, I want to publish a Jump Cluster annotation independently of Zone disclosure, so that a standalone public reference can be shared even in an otherwise empty player document.
30. As a Warden, I want a complete private backup to restore both levels of annotations and their publication settings, so that I recover the map as I prepared it.
31. As a Warden, I want to export a standalone Zone and import it as an independent copy with its local annotations and publication settings, so that I can reuse the Zone in another Jump Cluster.
32. As a Warden, I want older supported private backups to open with no annotations, so that existing campaigns remain usable.
33. As a Warden, I want an Entire Cluster PNG or SVG to include the Cluster annotations, so that I can export the overview references at the appropriate scale.
34. As a Warden, I want a Selected Zone PNG or SVG to include that Zone's local annotations, so that I can export a self-contained view of the selected Zone.
35. As a Warden, I want a Current Viewport PNG or SVG to capture the annotations visible at both scales, so that I can take a snapshot of what I see.
36. As a Warden, I want player previews, documents, links, and images to apply the same publication rules, so that I can check what a player will see before sharing.
37. As a player, I want a player document or link to show the published annotations with their labels and colors, so that I can interpret the shared map.
38. As a player, I want local annotations to appear with their Zone detail and Cluster annotations to stay visible across zoom levels, so that each reference appears in the expected map context.
39. As a player, I want annotations to leave navigation available, so that I can inspect other map content through them.
40. As a player, I want PNG and SVG exports to carry the eligible annotations for the chosen map area, so that I can refer to the same public marks offline.
41. As a player, I want older supported player documents and links to open without annotations, so that earlier shares remain usable.

## Implementation Decisions

### Annotation tool and geometry

- Integrate the annotation tool with the existing continuous map and its desktop and compact tool surfaces. Provide one drawing interaction for click and tap point placement, with a visible draft and an explicit Finish action for polygons. A completed annotation is a single editor action. Pan, pinch, and other navigation gestures do not place points.
- Use the defining points for each geometry. Rectangles use opposite corners, circles use a center and a radius point, lines use two endpoints, polygons use a closed sequence of at least three vertices, and standalone text uses one anchor and text. Optional labels on shapes and lines move with their geometry. Use plain text for both labels and standalone text.
- Keep drawing and editing state in the editor's transient tool and draft lifecycle. The tool offers selection, geometry and text editing, a default style and per-annotation color, publication, and individual deletion. Cancellation discards only the pending changes. In normal Warden and player navigation, annotation marks are passive and leave existing map hit targets and gestures available.
- Resolve the owner from the first deliberate point using the map's semantic detail state. A point inside the frame of a Zone shown in detail chooses that Zone. Every other starting point chooses the Jump Cluster. Show the chosen owner after the first point and retain it through subsequent points, zoom changes, and edits.
- Maintain one owner and one stable identity per saved annotation. Use Zone-local coordinates for local marks and Jump Cluster map coordinates for Cluster marks. A local mark moves with its Zone and retains its full extent outside the Zone frame. The frame and semantic detail calculations are independent of annotation geometry. On Warden and player maps, display local annotations with their Zone's detail and Cluster annotations at all zoom levels.

### Workspace, backup, and import

- Persist geometry, text, color, and explicit publication in the editable workspace. Create, edit, publish, unpublish, and delete through the existing validated workspace mutation, Undo/Redo, and durable save path. Incomplete shapes and previews have no committed side effects. Deleting a Zone includes its annotations in the same undoable change.
- Keep the existing private file workflows. Complete Jump Cluster backup and restore preserve annotations on both levels and their publication state. Standalone Zone JSON carries that Zone's local annotations. Import recreates them with fresh identities under the copied Zone, retaining local geometry, text, color, and publication state. A copied Zone's current disclosure governs its visibility to players.
- Extend the existing private and public format contracts independently. Supported earlier source workspaces, backups, Zone files, player documents, and links open with empty annotation collections through the compatibility path. Validate annotation data and its owner at the appropriate admission boundary and reject malformed current-format data through the existing validation flow.

### Player publication and images

- Create annotations private by default. Only explicit publication admits an annotation to the allowlisted player projection. A Zone annotation additionally requires a Revealed owner. Lowering a Zone's disclosure suppresses the local annotation without changing its publication choice. A published Jump Cluster annotation is eligible independently of other published entities and is sufficient for an otherwise empty player scene.
- Project only the public annotation content and the relationships needed to position it, using document-local identifiers. Geometry, displayed text, and appearance are published together. The Warden's player preview, downloadable player JSON, shared link, reader, and player PNG/SVG use this projection. Generated player documents and links follow the existing snapshot behavior.
- Apply the same annotation scopes to Warden and player PNG/SVG. Entire Cluster uses Cluster annotations. Selected Zone uses local annotations of the selected Zone. Current Viewport uses the captured camera, visible detail levels, and viewport crop. For auto-framed exports, include the eligible annotations and their text in the image bounds. For player exports, both painted content and bounds derive from the public scene.
- Extend the existing Warden and player image generation paths, preserving their existing map layers and palette handling. Render the same eligible scene for SVG and its PNG rasterization. Use readable annotation strokes, labels, and text with the active and print palettes.

## Testing Decisions

- Assert observable behavior through existing entry points. Use established editor and reader browser journeys for real input, interaction with the SVG scene, IndexedDB reopening, and public sharing. Use focused tests at existing map, workspace, codec, and image boundaries for deterministic cases.
- Extend the continuous map navigation and touch takeover coverage with a representative annotation workflow. Place points, finish a polygon, check the chosen owner and cross-frame rendering, and verify that ordinary input reaches a covered map target. Exercise touch point placement alongside pan or pinch. Follow the existing compact editor checks for usable tool actions and focus.
- Use existing map geometry and edit-command coverage for owner selection at overview and detail, owner stability after zoom or editing, Zone movement, and the independence of frame size from annotation extent. Cover all five geometry kinds, text, color, draft cancellation, and one-action Undo/Redo at the narrowest existing boundary. Use the existing history integration as prior art for Zone deletion and undo restoring owned content together.
- Extend workspace codec, recovery, and reviewed import/restore coverage for complete backup round trips, standalone Zone copies and remapped identities, compatibility with supported older data, and rejection of invalid current data. Retain a representative browser check for persistence after reopening through the normal editor entry point.
- Extend player projection, player codec, share-link, and reader coverage for explicit publication, the Revealed Zone gate, an annotation-only Cluster, and older shares. Exercise preview and an isolated reader through the existing publication journey. Assert that private geometry, text, and source identities do not reach public documents or links.
- Extend the existing Warden scene and player image tests for all three scopes, public eligibility, and bounds. Check that large private annotations have no effect on the public export. Use the existing real download coverage for a representative SVG and PNG rather than repeating every scope and geometry through the browser.

## Out of Scope

- Catalogue objects, Zone creation, or Jump Route relationships derived from drawings.
- Attachments to individual catalogue objects, Orbits, or Jump Routes.
- Freehand drawing, arbitrary stroke and fill editing, and annotation-specific file formats.
- Annotation editing in player views.

## Further Notes

The [approved framing](framing.md) records the product decisions. [ADR 0006](../../docs/adr/0006-anchor-map-annotations-to-their-owner.md) records the coordinate and ownership rule. The existing [player publication boundary](../../docs/adr/0002-player-publication-boundary.md) and [complete Jump Cluster backup decision](../../docs/adr/0003-restore-complete-jump-cluster-backups.md) also apply.

## Source issue

[Annotations and schematic zones](https://github.com/Submoon/ttrpg-cluster-control/issues/11) was re-fetched on 2026-11-30 and remains open with the labels enhancement and P2. The issue requires box, circle, polygon, line, and text tools, labeling, individual deletion, workspace persistence, and data import/export. It describes the marks as non-interactive visual references. The approved framing applies that behavior to ordinary navigation and provides an annotation tool for deliberate edits. The issue references the completed [interface revamp](https://github.com/Submoon/ttrpg-cluster-control/issues/3) and has no comments.

## Baseline

The specification uses fetched origin/main at ef176ef570b436c07d518077fb90a212a884694d. Local main and the detached worktree matched that commit during planning. The approved glossary, framing, and annotation ADR were local planning inputs on this base. The delivery branch integrates origin/main at 16d1d0fd, which introduced prepared discoveries.

## Resolution

All eight implementation tickets are closed on branch `codex/issue-11-map-annotations`. The two-axis review covered the change from the recorded baseline. Commit `68ae2ef5` addresses the four standards findings and three specification findings, including draft consent, annotation history reveal, scoped Player downloads, safe SVG text, visible edit handles, consistent paint, and focused browser coverage.

The integrated source candidate `2d85ed7858ed636be5f215f6204a05e10d63f91b` passed ESLint, Nuxt type checking, and the Nuxt production build with the node-server preset on 2026-12-01. The full pure project passed 783 tests. The full local Chrome run passed 26 tests across the browser and development-storage projects. The Chrome run used two workers and a local timeout ceiling of 90 seconds per test. Logs and earlier troubleshooting artifacts are retained under the workspace's test results.
