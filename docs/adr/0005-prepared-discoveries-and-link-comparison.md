---
status: accepted
date: 2026-12-01
---

# Preserve prepared discoveries and the last generated player document in Jump Cluster backups

Warden preparation can span several sessions and devices. A complete Jump Cluster backup carries the pending discoveries and the last generated player document alongside the applied map, so a restored cluster preserves both planned reveals and a reliable reference for the next share. Pending discoveries and comparison metadata belong to the private workspace. Player previews and exports continue to use the allowlisted projection of the applied map. [Player publication boundary](0002-player-publication-boundary.md) · [Complete backup restoration](0003-restore-complete-jump-cluster-backups.md)

Applying a prepared discovery changes visibility and consumes the pending discovery in one undoable edit. Undo restores those visibility settings and the pending discovery together. Successful link generation advances the comparison reference independently of map edits, since the generated link remains readable with its original content after an undo. Restoring a complete backup restores the comparison reference captured in that backup.
