---
version: 1
slug: "components-inspector-mapobjectinspector-vue"
primary_target: "components/inspector/MapObjectInspector.vue"
related_targets: ["components/inspector/OrbitInspector.vue"]
---

# Inspector: read and edit

Mode: Operate / Read.

## Direction contract

**THESIS:** Inspect is a readable record first, with one explicit editing entry. Disabled form controls no longer stand in for consultation.

**OWN-WORLD:** Inherit DESIGN.md's paper/ink/copper palette, serif record titles, shared Nuxt UI controls and restrained separators. Light and dark themes serve the same campaign editor in variable room lighting.

**STORY:** Select an entity, read its facts, choose Edit, change values, then Apply or Discard. Current player visibility remains an independent guarded command.

**FIRST VIEWPORT:** Record name and Edit at the top; current visibility next; name, player description and private GM notes lead editing. Properties and placement disclose secondary controls. The footer retains completion and save recovery.

**FORM:** `seed: none (pinned)` — user: "OK pour faire ça", approving the conversation's Inspect record/edit example. Code-led extension of an established surface; no generated assets or replacement world.

**FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance".

Implementation and acceptance: [.scratch/inspect-editing/spec.md](../../.scratch/inspect-editing/spec.md).
