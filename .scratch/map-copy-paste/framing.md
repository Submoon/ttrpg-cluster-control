---
title: Copy and paste map objects and Zones
status: open
framing_status: approved
---

# Copy and paste map objects and Zones

The Warden-facing behavior below was approved on 2026-12-03.

## Source issue

[Copy and paste map objects and Zones](https://github.com/Submoon/ttrpg-cluster-control/issues/81), fetched on 2026-12-03. The issue is open, labelled `enhancement`, and has no comments. It asks for independent copies of one object, a selection of objects, or a Zone, including across Jump Clusters. Both the map context menu and the platform shortcuts must work. A paste preserves relative geometry and valid internal relationships, explains consequences before applying them, and is undoable as one action.

## Baseline

This framing uses fetched `origin/main` at `9dbedc1dc9555c0b65a0baa624a92eee0975da04`. Local `main` matched it. The worktree was detached at `16d1d0fd62b56173af6dd9adea980da1354344a0` during framing. Implementation started on `codex/map-copy-paste` from the fetched baseline, including the map annotation merge.

## Confirmed decisions

- Copying an object includes every Orbit it hosts, including empty hosted Orbits, and recursively includes the objects on those Orbits. When the selection includes both a host and a descendant, copy the descendant once.
- A copied Zone carries its local contents and Zone-owned annotations. Its connected Jump Routes remain in the source Jump Cluster.
- Catalogue objects on Jump Routes are eligible to copy, including their hosted branches.
- A single Copy can capture a selection across multiple Zones or Jump Routes. Pasting that group puts it in one destination Zone and preserves the distances between objects. If the destination cannot hold the full arrangement, explain why and leave the map unchanged.
- Use the system clipboard so a Warden can paste in another tab or after a reload while the clipboard still contains the copy. A Warden copy can include private GM notes. Preserve native copying and pasting in editable controls.
- Remove references from the copy when they point outside the copied content. Show the removals before applying the paste, including when a link to the original Station would still be valid in the source Zone.
- For a context-menu paste, use the map position where the menu opened. For a keyboard paste, use the last known pointer position on the map or fall back to the center of the visible map.
- The Objects tool handles object and Zone copies. The Annotations tool handles selected annotations, including groups across owners. The paste point picks the destination owner using the same rule as drawing. The copy preserves scene geometry, color, label, and visibility, and the paste is one undoable action.
- A compatible Jump Route can receive one top-level object with its hosted branch. A group with multiple top-level objects needs a Zone so the copy can preserve their relative arrangement.
- If a Field definition is incompatible with its destination counterpart, block the paste and explain the conflict. Keep available Location keys and review proposed replacements for keys in use, following the Zone import rules.
- Carry the Field settings used by the copy and review resulting destination additions or changes before applying them.
- Retain the source player visibility settings on copied entities and annotations. The destination's ordinary publication rules govern what will appear in a later player document.

## Existing behavior to reuse

- Standalone Zone import creates an independent copy. It remaps internal references, preserves local annotations, proposes replacements for conflicting Location keys, and checks Field compatibility. The hosted-branch resolver already traverses object and Orbit containment in both Zones and Jump Route contents. [Import rules](../../domain/workspace-json-import.ts) · [Hosted branches](../../domain/workspace-object-branch.ts)
- The editor validates each complete mutation before publication and routes it through the shared history and workspace writer. The normal paste must create one history action. [Editor architecture](../../docs/architecture/editor.md)
- Native clipboard events expose a portable `text/plain` format. A context-menu action uses the asynchronous clipboard API, and browser permissions can require a native confirmation. [Clipboard specification](https://www.w3.org/TR/clipboard-apis/#mandatory-data-types) · [Browser permission behavior](https://developer.mozilla.org/en-US/docs/Web/API/Clipboard_API#security_considerations)
- The versioned clipboard envelope uses a single line so native line-ending conversion leaves its delimiter intact. The group's first copied root anchors its placement. A legacy Zone copy grows its own frame when necessary to keep retained object positions.
