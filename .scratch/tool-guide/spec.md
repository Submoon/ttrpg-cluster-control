---
title: Map tool guide
status: implemented
---

# Map tool guide

Source: the user's approval in conversation on 15 December 2026 ("Oui, dans la PR"), following the proposal of a collapsible tool legend. Fetched baseline: `origin/main` at `933469aa`. Intentional implementation base: PR 99 branch `codex/add-menu-placement` at `642fd925`.

## Problem

The map shows one placement sentence for the current step and the dock tooltips name each tool and its key. Hidden gestures are only documented in Help: right-drag to pan, multi-selection modifiers, area selection, long-press on touch, Escape, Enter placement and type changes with A. The same instructions are maintained by hand in Help, tooltips, the placement status and the placement cursor, and they already disagree.

## Accepted behavior

- A **Tool guide** button (`?`) sits in the lower dock. The guide card floats above the dock's leading edge and starts after an open Hierarchy panel. It names the active tool and lists its gesture rows (input, then effect).
- A **Navigate** section is always present: how to pan (right-drag with a mouse; drag empty space on touch), zoom (wheel or pinch) and pan from the keyboard. The user explicitly asked that panning with drag and right-click be stated.
- Rows follow the primary pointer: fine pointers see mouse and keyboard gestures; coarse pointers see touch gestures.
- Multi-step tools (Orbit, Jump Route, annotation shapes) mark the current step and completed steps. While the guide is open it hosts the live placement status and annotation drawing controls, so they never overlap above the dock; closing it returns them to their usual place.
- The guide is a local display preference (Settings → Display), shown by default on wide screens. Compact screens start collapsed for each visit. `?` toggles it when the map owns focus.
- The guide is a map obstruction, so camera framing and creation reveals avoid it, like the dock and panels.
- **More in Help** opens Help focused on the section that documents the active tool; closing Help returns focus to the link.

## Single source

A pure catalogue owns each tool's title, one-line summary, mouse/touch gestures, steps and Help section. The guide card and the dock tooltips read it, and Help reads its section identities. Placement status sentences stay with their workflow owners because they depend on live session state.

## Out of scope

Rewriting Help's body, onboarding tours, first-use counters and per-tool dismissal.

## Related corrections

Also accepted in the same conversation: the first Zone defaults to "First Zone"; Objects and Annotations dock buttons show labels on wide screens; Undo and Redo hide a zero count; the placement cursor names only what is placed ("Orbit center", "Orbit size"); the Inspect overview invites selecting a map item.

## Verification

Pure tests cover guide resolution (mode, Add intent, steps, Help sections, navigation rows). The Orbit placement journey runs with the guide shown and checks the armed tool, the hosted status, `?`, step progress and the Help link. Other journeys start with the guide collapsed through the `toolGuide` fixture option, so their framing and hit targets stay unchanged. Visual review covered light/dark desktop and a 390px compact layout with touch rows.
