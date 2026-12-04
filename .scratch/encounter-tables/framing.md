---
title: Attach encounter tables to Zones, Jump Routes, and objects
status: open
framing_status: approved
---

# Attach encounter tables to Zones, Jump Routes, and objects

## Source issue

GitHub #83 was fetched on 2026-12-04. It is open, carries the `enhancement` label, and has no comments. It asks for private encounter tables that the Warden can prepare, open from their map elements, and use by choosing or drawing entries. A complete backup must restore the tables and their associations. Player maps and exports must exclude the tables and results. The design interview adds a private encounter journal scoped to the current session. [Attach encounter tables to Zones, Jump Routes, and objects](https://github.com/Submoon/ttrpg-cluster-control/issues/83)

## Baseline

The interview used fetched `origin/main` at `d4b8fe5397265ed29593bba9a4cf0e24301694fb`. Implementation uses `be3f69fc` on `codex/encounter-tables`, the fetched `origin/main` at implementation start. The implementation request on 2026-12-04 confirmed the framing.

## Confirmed decisions

- A Zone, Jump Route, or catalogue object can have several named tables for different contexts. This includes objects placed on Jump Routes. Every entry has a short title and space for the Warden's notes. Older single tables open as **Encounters** and can be renamed.
- The Warden can choose an entry or roll a d100. Each entry has an inclusive range from 00 to 99. Ranges can have different widths and cannot overlap. Each roll uses the same range assignments. A roll in a gap records no encounter.
- The inspector opens the table from directly above the existing Edit action. Tables from older files receive a balanced distribution of d100 ranges when they have at most 100 entries. Larger legacy tables remain available for manual choice until the Warden edits them to fit the die.
- Both actions add a result to the session journal, marked as a manual choice or a random draw. The Warden can consult the journal in the table for its associated element and at Jump Cluster level.
- Show entries as compact title and range rows. Reveal one entry editor at a time and reveal consultation notes on demand. Show the latest result for the selected table and open its full journal on request. The Jump Cluster journal identifies the owner and table for each result.
- The journal is read-only. Each result captures the entry title, notes, and owner name at the time of selection. Later edits and deletions leave past results intact in the cluster journal. Closing a table or changing selection preserves the journal. Reloading the app or opening or restoring a Jump Cluster starts a fresh journal.
- A table follows the identity of its owner across moves, including object transfers between Zones and Jump Routes. Deleting the owner also removes its table. Undo restores both, and the session journal remains available independently.
- Tables travel with their copied owners in the Warden map clipboard and in a standalone Zone file. A copied Zone includes its own table and those of its included objects. A complete Jump Cluster backup includes all tables with their associations. The journal lives in the session.
- Encounter tables and results are private even when the owner is published. Player documents, previews, links, and exports use the existing allowlisted publication path. [Player publication boundary](../../docs/adr/0002-player-publication-boundary.md)

## Implementation acceptance

- Open a table from the Warden inspector for each owner type. A deliberate manual choice or a random draw displays one result and adds one journal record. An empty table can be edited. Its selection and draw actions are unavailable until it has an entry.
- Reload a saved cluster and restore a complete backup. Verify that every table is attached to its original owner and the new session journal starts empty. Open a backup created before encounter tables existed and verify that it starts with no tables.
- Copy or export a Zone with its own table and an object with a table. Verify that each table belongs to the corresponding copy on paste or import, and that editing the copy leaves the original intact. Check a copied route object through the Warden clipboard too.
- Publish all three eligible types of owner and verify that private table data and recorded results stay out of the player preview and exports, including player links and images.
