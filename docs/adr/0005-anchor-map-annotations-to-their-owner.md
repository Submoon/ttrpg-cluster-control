---
status: accepted
date: 2026-11-30
---

# Anchor map annotations to their owner

The continuous map shows Jump Cluster and Zone detail on one canvas. The first point of a drawing chooses its saved owner. A point inside a Zone shown in detail selects that Zone and uses its local coordinates. A point elsewhere selects the Jump Cluster and uses Cluster coordinates. Keeping that owner through edits and zoom changes lets a local mark travel with its Zone or an imported copy while a Cluster mark stays at its original map position.

A Zone annotation retains its full geometry across the Zone boundary. Zone envelope sizing is independent of annotation geometry. This lets a visual reference extend past the frame while preserving the Zone's placement and semantic zoom behavior.

The remaining product decisions are recorded in the [map annotation framing](../../.scratch/map-annotations/framing.md).
