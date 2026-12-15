---
name: TTRPG Cluster Control
description: A cartographic editor with paper, ink and copper controls.
colors:
  copper: "#9c4a16"
  copper-dark: "#efa16f"
  paper: "#fffefa"
  chart-dark: "#121c1e"
  ink: "#26302c"
  ink-dark: "#e8eee7"
typography:
  title:
    fontFamily: 'Georgia, "Times New Roman", serif'
    fontWeight: 400
  body:
    fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif'
  control:
    fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif'
    fontSize: "0.875rem"
    fontWeight: 500
    letterSpacing: "normal"
rounded:
  control: "2px"
  panel: "0.35rem"
spacing:
  command-gap: "0.3rem"
  inspector-inline: "0.9rem"
components:
  button-primary:
    backgroundColor: "{colors.copper}"
    textColor: "#ffffff"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
  button-secondary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
  button-selected-tool:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
  map-command:
    height: "2.75rem"
    typography: "{typography.control}"
    rounded: "{rounded.control}"
---

# Design System: TTRPG Cluster Control

## Overview

**Creative North Star: "The campaign chart"**

Keep the map central and make editing controls familiar. Paper and ink surfaces, copper emphasis, serif map titles and restrained line icons preserve the established cartographic identity. The user confirmed this direction on 11 December 2026: retain the identity and harmonize controls, rather than replace the theme.

**Key Characteristics:**
- A persistent map with supporting panels and menus.
- One control vocabulary across the editor, forms and dialogs.
- Explicit editing, selection and player-publication states.

This records the incumbent system and its approved consistency corrections. Runtime sources are [theme tokens](assets/css/main.css), [shared editor styles](assets/css/map-workspace.css), [Nuxt UI defaults](app.config.ts) and [Inspector layout](assets/css/entity-inspector-layout.css). Change these shared owners before adding a local override. Product terminology and capabilities remain in [README.md](README.md) and [CONTEXT.md](CONTEXT.md).

## Colors

Copper identifies primary actions; paper and ink carry ordinary controls. Both light and dark themes use the same semantic roles.

| Role | Light | Dark | Source |
| --- | --- | --- | --- |
| Main surface | `#fffefa` | `#121c1e` | `--panel-bg` |
| Raised surface | `#f5f2e9` | `#192629` | `--panel-raised` |
| Main text | `#26302c` | `#e8eee7` | `--text-primary` |
| Secondary text | `#45504a` | `#c0cbc4` | `--text-secondary` |
| Control border | `#796e5d` | `#65787a` | `--control-border` |
| Primary action | `#9c4a16` | `#efa16f` | `--accent` |
| Keyboard focus | `#9b3f00` | `#ffc087` | `--focus` |

Use the existing `--ui-*` aliases inside Nuxt UI. Use `--map-*` tokens for map geometry and exports, whose print-light palette is intentionally independent. Error and disabled states retain their existing semantic tokens; neither should depend on color alone.

## Typography

Georgia gives map names and major headings their character. Trebuchet MS / Segoe UI supplies control labels and reading text. Monospace is reserved for measurements, coordinates, keys and code.

Use 14px (`0.875rem`) sentence-case labels for ordinary controls and forms, 12px for compact secondary feedback, and the existing larger serif title scale. Do not enlarge button text to enlarge an icon: map command icons are 18px, labels are 14px. Do not use uppercase tracking or repeated category labels to create hierarchy.

## Layout

Every workspace command uses `--control-size`: 30px with a mouse and 44px on coarse pointers, so touch targets stay usable. Map commands, dock buttons, header controls and Hierarchy row actions share it. Search, Players, Files and Tools use the same geometry, including when labels replace icons. Tool groups can wrap; notices must not widen the viewport. Secondary playback controls and compact zoom controls remain denser than the primary map commands.

The editor uses a 760px compact-width boundary and short-screen adaptations at 600px height; panel containment also considers 1024px-wide short screens. Preserve existing responsive ownership. Inspect and Hierarchy use edge tabs; their headers and completion actions frame a scrollable body. Inspector padding is 0.8rem vertically and 0.9rem horizontally, with compact adjustments.

## Elevation & Depth

Use flat surfaces and separators for ordinary content. Floating panels use a restrained offset shadow (`0 0.2rem 0.6rem rgb(0 0 0 / 10%)`). Menus and dialogs retain the component library's overlay treatment. Do not put an independent shadow around each button or nest framed cards to separate form sections.

## Shapes

Buttons and fields share 2px corners. Workspace surfaces use the existing 0.35rem corners. A filled button communicates a primary action or selected tool, not a new decorative style. Icons come from the existing Lucide set with consistent stroke treatment.

## Components

- **Primary action:** `UButton`, primary color and solid variant for Apply, Confirm or Create. Add uses the existing primary outline while idle and solid while active. Retain the accompanying text and pressed state.
- **Secondary action:** neutral outline for Tools, Players, Files, Search, playback and ordinary dialog actions. Same size and typography for peers. Use the existing hover surface, visible focus and disabled treatment.
- **Selected tool:** neutral solid for the active Select/Move or Objects/Annotations mode. This is a persistent mode, distinct from an open menu's soft state. Always expose `aria-pressed`.
- **Quiet action:** ghost or link only for subordinate actions within an established context. Do not use this to style a peer command differently.
- **Menu row:** the shared dropdown component owns alignment, hover and keyboard navigation. Use icons and sentence-case labels; pointer cursor for enabled actions, disabled cursor for unavailable actions. Menu rows remain flat rather than miniature outlined buttons.
- **Input:** shared 2px shape, semantic border and 14px label, including searchable selects. Long explanations use the description below the label; short hints wrap without compressing the label. Read-only inspection presents values calmly; editing exposes Apply and Discard. Current player visibility is a separate immediate action and retains the draft guard.
- **Map command:** the shared `workspace-map-icon-control` class sets hit area and label size; its name is historical and does not imply icon-only content. Never copy its dimensions into a new local rule.
- **Inspector record:** Put Edit beside the saved name. Show player text, private notes and recorded facts as text. Put placement and optional properties behind labeled disclosures. Keep Apply and Discard reachable while the form scrolls. On coarse pointers, the header controls, visibility selector and completion actions use the 44px touch size of `--control-size`.
- **App header:** a full-width band with a bottom rule, not a card. Equal side columns keep the map name, in the larger serif title, on the map command bar's centre line; the product name stays quieter. The map name opens the Jump Cluster menu (details, rename); it repeats the full name only when the header truncates it, and never duplicates header commands such as Settings or Help. While a map is open, Privacy and GitHub live in About and the theme is one icon button; the landing page keeps the privacy link visible.
- **Hierarchy rows:** 14px ink names with one 12px muted line, sentence-case section labels, and distinct marks for Zones (ZN), Orbits (○) and Jump Routes (R). Owner and parent context stay in the accessible description because ancestor rows already show them. The heading and close button stay above the scrolling tree.
- **Phone map controls:** below 760px, zoom becomes a slim vertical rail on the right edge, above the dock and outside the bottom clearance, so placement bars stay just above the dock and leave the rail its column. Orbital playback is icon-only in the rail and absent when nothing can move. Under 480px, Select and Move show icons only so the dock keeps one row; under 400px the idle Add command keeps its plus and chevron. The map command bar is one slim row on phones: history and Tools lead, map commands trail, labels become icons under 480px, and the keyboard hint is hidden in the compact layout and on coarse pointers.
- **Tool guide:** floats above the dock's leading edge and is opened by the dock's `?` command. Serif tool title, monospace inputs, sentence-case effects, and a fixed Navigate section. Copper marks only the current step. It obstructs map framing like other overlays and is shown by default on wide screens. Gestures and summaries come from `utils/map-tool-guides.ts`; dock tooltips reuse them.
- **Panel tab:** the existing edge-tab component opens a retained panel. Show pending edits on Inspect, preserve the draft while hidden, and restore reachable keyboard focus on close.

All enabled buttons show a pointer; keyboard focus stays visible and disabled controls cannot imply availability. Motion respects reduced-motion preferences. Verify hover, focus, selected, disabled, open and draft states in both themes and on compact screens.

## Do's and Don'ts

### Do:
- **Do** reuse shared Nuxt UI configuration and semantic theme tokens.
- **Do** give equivalent commands the same 14px label and control geometry.
- **Do** keep copper emphasis and neutral selection tied to an action or state.
- **Do** compare toolbar, dock, Inspector and dialogs together after changing a primitive.

### Don't:
- **Don't** create a local button skin for a new entry point.
- **Don't** apply an icon font size to a text label.
- **Don't** replace the accepted cartographic palette to satisfy a generic aesthetic detector.
- **Don't** flatten meaningful primary, selected, disabled and destructive states into one appearance.
