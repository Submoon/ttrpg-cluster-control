---
title: Prepare and review player discoveries before sharing
status: closed
closed_on: 2026-12-01
triage_labels:
  - enhancement
  - ready-for-agent
---

# Prepare and review player discoveries before sharing

## Source issue

Re-fetched on 2026-12-01. The open request covers preparing private visibility changes for Zones, objects, and Jump Routes, reviewing direct and indirect disclosures, applying the changes together, and explicitly generating a new player link. Its acceptance criteria require pending privacy, a review grounded in the actual player projection that explains objects withheld by their Zones, and agreement between the reviewed result, applied preview, and new link. Previously generated links retain their original snapshots. The issue had no comments at the time of review. [#84 — Prepare and review player discoveries before sharing](https://github.com/Submoon/ttrpg-cluster-control/issues/84)

## Repository baseline

The checked-out commit and local `main` matched `origin/main` at `ef176ef570b436c07d518077fb90a212a884694d` after fetching `origin` on 2026-12-01.

## Problem Statement

During play, the Warden may need to reveal a station, its Zone, and the Jump Route that leads there at the same moment. Today the Warden applies visibility settings through individual editing actions and can preview the resulting player map. That leaves advance preparation, the effects of indirect disclosure, and the differences from the last generated link to track by hand.

## Solution

The Warden prepares named discoveries in the private Jump Cluster and opens one when it becomes relevant in play. A review shows the proposed player map, the changes attributable to the discovery, and the cumulative changes since the last generated link when one is available. The Warden applies the discovery as one undoable edit and can then generate a link from the current player preview. Complete backups carry the pending discoveries and the comparison reference.

## User Stories

1. As a Warden, I want to create several named discoveries, so that I can prepare different moments in a session and choose which one happens next.
2. As a Warden, I want to add a Zone, object, or Jump Route change from its existing visibility actions, so that I can prepare discoveries while exploring the map.
3. As a Warden, I want to find, rename, adjust, and discard discoveries in one list, so that I can maintain my preparation as plans change.
4. As a Warden, I want a discovery to increase or decrease visibility, so that I can reveal a station and hide a false lead together.
5. As a Warden, I want my prepared discoveries to survive a restart, so that I can prepare encounters ahead of time.
6. As a Warden, I want preparation to stay private, so that ordinary player previews and exports continue showing the applied map while I prepare.
7. As a Warden, I want to see the proposed player map and the effect of this discovery on the current player view, so that I can review my first share as well as later ones.
8. As a Warden, I want to see what the proposed player map changes since the last generated link, so that I can tell players what is new even when I made other edits before applying the discovery.
9. As a Warden, I want the review to show actual additions, removals, and changes, including names, Jump Routes, player text, and Fields, so that I can judge what players will learn.
10. As a Warden, I want the review to show indirect disclosures, so that I can notice when revealing a Zone also exposes a station or when an Orbit host appears as an Unknown presence.
11. As a Warden, I want to be told when an object stays withheld by its Zone and still be able to apply its visibility setting, so that I can prepare it for a later reveal.
12. As a Warden, I want to see a warning when a target has disappeared and be able to apply the remaining changes, so that I can use a prepared discovery after editing the map.
13. As a Warden, I want the open review to reflect changes to the map and Apply to use the current map with one confirmation, so that I can proceed without reconfirming the same discovery.
14. As a Warden, I want Apply to update the visibility settings together and remove the discovery from my pending list, so that the changes take effect as one event.
15. As a Warden, I want Undo to restore the previous visibility settings and return the discovery to the pending list, so that I can recover from applying the wrong discovery.
16. As a Warden, I want the player preview to reflect the applied map immediately, so that I can inspect the result before generating a link.
17. As a Warden, I want to see later public edits in the preview and generate a link from that up-to-date view, so that the link includes a correction made after applying the discovery.
18. As a Warden, I want the comparison reference to advance on successful link generation regardless of whether I copy the link, so that the next review starts from the most recent generated snapshot.
19. As a Warden, I want the comparison reference to survive a failed generation and Undo, so that it still represents the last link that was generated.
20. As a Warden, I want a complete backup to preserve pending discoveries and the comparison reference, so that I can resume the same preparation and comparison after restoring on another device.
21. As a player, I want a new link to open the player view the Warden shared, so that I see the names, route, text, and Fields that were published for this moment.
22. As a player, I want a previous link to keep opening its original snapshot, so that it remains a record of what was shared at the time.

## Implementation Decisions

### Prepare and apply

- Store multiple named discoveries with the private Jump Cluster. Each entry targets an existing entity and sets a Zone or object publication mode or a Jump Route sharing setting. Object visibility includes catalogue objects inside a Zone and Route objects with existing publication settings. The existing editors continue to own names, player text, Field values, Field publication, and Player Field masks.
- Extend the existing visibility actions with a way to add to a discovery and give the Warden a dedicated list for managing and reviewing pending discoveries. Use the existing editor ownership and transition guards for editing and application.
- Build the review by applying the planned visibility settings to a detached proposal for the current applied map. Identify unavailable targets in the Warden review. After that warning, Apply can use the remaining valid targets. If every target is unavailable, the pending discovery remains available to adjust or discard.
- Keep the review current as its inputs change. Resolve targets and validate the proposal against the current Jump Cluster when applying. One explicit confirmation applies the discovery, with the existing context and revision safeguards for a replaced workspace or superseded operation.
- Apply the valid visibility changes and consume the pending discovery in one accepted workspace mutation through the shared writer and history coordinator. Undo restores both the previous visibility settings and the pending entry. Redo reinstates the applied visibility settings and consumes the pending entry again.

### Review the player result

- Run the existing allowlisted player projection on the current applied map and on the prospective map. Render the proposed map from its player document. Ordinary player previews and exports continue to project the applied map throughout preparation and review.
- Show changes from the current projection even on a first share. When the last generated player document exists, also show changes from that snapshot to the proposed result. A public edit made outside the discovery belongs in the second comparison when it survives in the proposed result.
- Report differences in player-visible content, including additions, removals, and changes to disclosure, labels, routes, text, and assigned Field values. Include indirect effects such as a newly visible object inside a revealed Zone or a newly required Orbit host. Use Warden-facing explanations for planned changes that have no public result, including objects withheld by their Zones. The Warden can apply those valid settings.
- Match entities and relationships across projections before comparing their visible content. Public identifiers are assigned within each snapshot and may be renumbered when other content appears or disappears. Keep any source correspondence needed for comparison within the private workspace. Pass only the allowlisted player document to player renderers, codecs, and exports.

### Share, compare, and restore

- After Apply, the ordinary player preview shows the current applied map. If the Warden subsequently edits a public name or other visible content, the preview reflects that edit and the next explicit link generation uses the same current content. Without intervening changes, the review result, applied preview, and new link show the same public content. Applying a discovery and generating a link are separate user actions.
- Advance the reference with the exact player document used by a successful Warden link generation for the current Jump Cluster. Preserve the reference across copying, failed or superseded generation, player file exports, and map Undo and Redo. Reuse the link generator's operation ownership and applied-context checks so a late result cannot overwrite the reference after a restore or a newer request.
- Persist the reference alongside private workspace data and preserve it in complete Jump Cluster backups. The reference follows successful generation and backup restoration independently of the map history timeline. Keep durable write acknowledgement and recovery under the existing workspace save contract.
- Use the existing versioned workspace and complete-backup validation and restore paths. Earlier valid workspaces and backups load with an empty pending list and no comparison reference. Backup round-trips preserve target references and any private correspondence needed to compare after restoring. The player document and link preserve their existing formats and disclosure boundary.

## Testing Decisions

The user approved extending the existing publication and backup browser journeys on 2026-12-01, with focused tests for projection, history, and link outcomes. Assert what the Warden or player can observe and compare the actual player documents or saved state at public boundaries.

- Extend the existing Warden publication journey. Prepare a discovery through normal visibility actions, confirm that pending work leaves the ordinary player preview and export unchanged, review the result, apply it, and generate a new link. Open the previous and new links in an isolated reader context and assert that each yields its expected snapshot. Include one indirect disclosure and assert a representative player-visible name, route, player text, and Field value. Use the existing publication and standalone reader scenario as prior art.
- Extend the complete-backup browser journey. Restore a backup with a pending discovery and a previously generated snapshot in an independent workspace and verify that the Warden can select the restored discovery and see the expected comparison. This covers the actual backup and restore wiring across independent storage. Use the existing Warden complete-backup restore scenario as prior art.
- At the projection and codec boundaries, cover first share, cumulative changes outside the selected discovery, an object withheld by a Zone, indirect Orbit host disclosure, removals, and public ID renumbering. Assert the visible facts and relationships, and check that actual player payloads exclude private metadata and GM notes. Use the existing content, route, and player codec coverage as prior art.
- At the publication command and history boundary, exercise missing-target warnings and partial application, changing inputs while review is open, one-history-action application, Undo, and Redo. Assert the committed visibility and pending list together. Use the existing publication command and shared history round-trip coverage as prior art.
- At the player link action boundary, assert exact reference capture on successful generation and preservation on failure, supersession, and Undo after a successful share. Verify that a later public rename is projected into the next generated document and that a restore invalidates any in-flight result from the displaced workspace. Reuse the existing stale-context and native compression tests as prior art.
- At the workspace codec boundary, round-trip the pending discoveries and last generated player document through local persistence and complete backup. Exercise older data without the new fields. Check the restored review through its normal entry point so the saved correspondence is proven by the resulting comparison.

## Out of Scope

- Authoring or staging names, prose, Field values, or Field publication policy inside a discovery.
- Per-player discovery tracking, audience profiles, and a dedicated history of applied discoveries or generated links.
- Link revocation, mutable player links, server-side sharing, and importing arbitrary player links as comparison references.

## Further Notes

The product decisions were approved on 2026-12-01. The comparison reference describes the last generated link. The Warden distributes links outside the application. [Prepared discoveries and comparison reference](../../docs/adr/0005-prepared-discoveries-and-link-comparison.md) · [Player publication boundary](../../docs/adr/0002-player-publication-boundary.md)

## Resolution

Implemented on `codex/prepared-discoveries`. The verified source candidate is `29d3c33cce678121c86038a4cebcd705a855c571`.

- [Prepare and apply Zone discoveries](tickets/01-prepare-and-apply-zone-discoveries.md)
- [Reveal or hide objects and Jump Routes in one discovery](tickets/02-apply-object-and-jump-route-discoveries.md)
- [Compare a discovery with the last generated player link](tickets/03-compare-with-the-last-generated-player-link.md)

The first integrated candidate passed all 24 Edge and IndexedDB cases. Following review, the corrected source passed 773 pure tests, lint, type checking, and the production build. Edge passed the affected publication, backup, and deletion journeys on the corrected source. All four preview smoke cases passed against the local production build.
