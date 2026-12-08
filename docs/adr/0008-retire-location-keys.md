---
status: accepted
date: 2026-12-07
---

# Retire Location keys while preserving older maps

Location keys are Warden-facing labels. Stable entity IDs connect catalogue objects to their Orbits, Station associations, route endpoints, and saved layout. Retire key generation, editing, search, labels on Warden maps and images, and key-specific validation and conflict reviews. Copy and paste still create independent entities, preserve their internal relationships, and review applicable Field conflicts and references outside the copy. [Issue #88](https://github.com/Submoon/ttrpg-cluster-control/issues/88) · [Copy and paste issue #81](https://github.com/Submoon/ttrpg-cluster-control/issues/81)

Keep reading every previously supported local workspace and recovery snapshot, complete Jump Cluster backup, and standalone Zone JSON file. Keep existing map clipboard copies pasteable. When loading these inputs, drop the structured Location key assignments and their legacy duplicate markers, including on objects placed along Jump Routes. Preserve GM notes and other authored text verbatim, as well as saved geometry and valid relationships. Reopening or restoring retains map entity IDs. Importing or pasting an independent copy remaps its internal relationships and layout to the new IDs.

The Warden accepts that a key such as `ST-02` cited in notes, a printed map, or an external document can no longer be used to find the object by key. Keeping legacy keys searchable would retain that workflow and the need to carry those assignments through storage and copies. This decision supersedes the earlier requirement to retain duplicate keys through reload, transfer, and backup restoration. [Earlier key policy](../../.scratch/inter-system-objects/tickets/02-cluster-wide-location-keys.md)

The stored workspace and complete Jump Cluster format advance to version 11. The standalone Zone format advances to version 7. Clipboard readers accept both versions 6 and 7 of the embedded Zone data.

Decision baseline is `origin/main` at `8701e824143ec8360cded3a681066900dd3a190b`.
