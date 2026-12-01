---
title: Reveal or hide objects and Jump Routes in one discovery
status: closed
closed_on: 2026-12-01
type: implementation
label: wayfinder:implementation
parent: ../spec.md
triage_labels:
  - enhancement
  - ready-for-agent
---

# 02: Reveal or hide objects and Jump Routes in one discovery

## What to build

Let the Warden add Zone objects, publishable Route objects, and Jump Routes to the same named discovery. During play the Warden can reveal a station and its route, hide a false lead, and see exactly which details become public before applying the discovery and generating a link.

## Blocked by

[Prepare and apply Zone discoveries](01-prepare-and-apply-zone-discoveries.md) delivers the pending list, review, and guarded application workflow this slice extends.

## Specification

[Prepare and review player discoveries before sharing](../spec.md) defines the target scope, review behavior, and verification strategy.

## Acceptance criteria

- [x] The Warden can queue object publication and Jump Route sharing changes from their existing visibility actions, including Route objects with publication settings. A discovery can combine Zone, object, and route changes and both increase and decrease visibility. The existing editors continue to own names, player text, Field values, and Field policy.
- [x] The proposed player map and review show the actual consequences of the mixed discovery, including newly visible names, routes, player text, and permitted Fields, as well as removals and indirect effects such as a required Orbit host. The review explains when a Zone still withholds an object and allows the Warden to apply that valid visibility setting for later. The ordinary preview and player exports continue to show only applied disclosure.
- [x] The review identifies missing object or route targets before confirmation. The Warden can then apply the remaining valid changes together. An entirely unavailable discovery can still be adjusted or discarded. One application consumes the discovery and records the mixed visibility edit as one action. Undo restores the visibility settings and pending entry together.
- [x] Mixed discoveries survive reopening the Jump Cluster and restoring a complete backup. A restored discovery still addresses the intended Zones, objects, and Jump Routes.
- [x] After Apply, the player preview reflects the current applied map. A link generated explicitly from it agrees with the reviewed public content when the map has remained unchanged. If the Warden edits public content after Apply, the preview and the next generated link include the edit without another discovery confirmation. Previously generated links keep their original content.
- [x] Extend the existing Warden publication browser journey to prepare and apply a mixed discovery through normal visibility actions, check the review and applied preview, and open the old and new links in an isolated reader. Assert a representative indirect disclosure, publicly visible name, route, player text, and Field value. Use focused tests for withheld and missing targets, mixed history, and restore coverage.

## Resolution

The Warden can apply mixed visibility changes for Zones, objects, Route objects, and Jump Routes. The review explains withheld and unavailable targets. The Edge publication journey opened the old and new snapshots in an isolated reader. The mixed workflow landed in `b7c18a22`, with the review fixes in `29d3c33c`.
