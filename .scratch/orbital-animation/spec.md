---
title: Player map orbital animation
status: closed
---

# Player map orbital animation

## Source issue

[Animate planets and moons on the player map](https://github.com/Submoon/ttrpg-cluster-control/issues/77), read on 2026-12-03. The issue requests opt-in 2D motion on existing Orbits in the player reader and Warden's player preview. Playback must support pausing and restoring the published layout. Labels, selection and hit targets follow the objects. Publication, saved positions and static exports retain their existing behavior. A short trail is optional, and the 2.5D view is a follow-up.

The design is based on `origin/main` at `9dbedc1d`. The design discussion expands the issue to include a per-object motion setting.

The product scope was approved and implemented on 2026-12-03.

## Agreed decisions

- The Warden's object inspector provides a native Static setting for every catalogue object, off by default. A Static object retains its published position relative to its Orbit and follows any displacement of that Orbit's center.
- An object on an Orbit can advance along that Orbit when Static is off. This applies to every retained marker, including an otherwise Hidden required host shown as an Unknown presence. The player document supplies the published geometry and playback permission. An Unknown presence keeps its generic disclosure.
- Disabling Static on an object outside an Orbit leaves its own position fixed. Jump Routes use their published anchors during orbital playback, so an object placed directly on a Jump Route remains at the position set by the Warden.
- Playback uses one elapsed time for the map. A Zone that appears while zooming shows the orbital positions at that elapsed time.
- Each Orbit uses a slow schematic period based on its full path length, with shorter paths completing a revolution sooner. Objects advancing on the same Orbit keep their spacing along the path.
- The Warden and player maps default to the reference rate of 1× and offer 0.25×, 0.5×, 1×, 2×, and 4×. Changing speed preserves the current orbital phase. Restoring positions keeps the rate chosen for the mounted map. The speed selector remains usable while a desktop inspector is open.
- The map displays the static published layout while the system requests reduced motion, including when that preference changes during playback.
- Each newly opened player document or Warden preview starts at its published layout. Play starts or resumes motion, Pause freezes the view, and returning to the published layout clears elapsed playback time.
- The Warden map, player map, and Warden's player preview show a labeled playback control at the bottom of the map. The control explains when playback is unavailable. The Warden can also open the player preview from **Map files → Share with players → Preview player view**.
- Warden playback uses the complete saved map, including private Orbit occupants. Selection, navigation, and tool changes without edits leave playback running. Opening an edit, starting a move or resize, or arming an addition restores the saved positions. Saved positions, undo history, and image exports use the committed map.

## Compatibility and acceptance

- Save and restore Static alongside existing object data in the workspace and map backups. Existing workspace objects with no saved setting use the mobile default. Newly generated player documents carry permission for eligible markers, and existing player links keep the playback permissions in their original snapshot.
- In the reader and preview, render moving markers, their labels, selection indicators, and hit targets from the same displayed position. Move hosted Orbits with their host, including across nested host chains. Check movement when zooming in from the Jump Cluster and verify click or tap on the visible target.
- Check a moving host with a Static occupant and a mobile occupant, an Unknown required host, and a route root with an orbital descendant. Verify that publication and serialization preserve disclosure, and that static image exports use published positions even during playback.
- The initial release uses the existing Orbit strokes. A desktop comparison with 14 markers and nested Orbits found that trial trails added strokes near neighboring markers with little improvement in direction cues. Evaluate the 2.5D view separately.
