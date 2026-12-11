# Lower dock and Add

Implemented on `codex/add-menu-placement` against `origin/main` at `933469aa`. A Warden can place several map items while preparing a session. The map receives a placement gesture after the Warden chooses a tool.

## Why this matters

The dock shows the active placement tool by name. Reopening its catalogue restores the active choice. Clicking another dock control takes effect immediately, while clicking the map with the catalogue open dismisses it without placing an item.

## Interaction

| Situation | What the Warden sees and does | Result |
| --- | --- | --- |
| Browsing the map | Select and Move are the navigation tools; **+ Add** opens above the lower dock. | Opening alone does not arm a tool. Annotations keep their own choices. |
| Catalogue open | Left: category. Right: types in that category, without a repeated category title. Separate commands: **Add Orbit**, and cluster actions **Add Zone / Add Jump Route**. | A category changes the list. A type arms placement and closes the catalogue. A click on the map only dismisses; a click on Move switches immediately, subject to the normal draft guard. |
| Placing Stations | The dock shows **Station ▾** (accessible label: Change type: Station) and **Done**. The map shows the placement cursor and one short instruction. | Each valid click places one Station and leaves Station active. Invalid placement leaves the tool active and explains where the next click is valid. Done returns to Select. |
| Changing a choice | Reopen **Station ▾** or press **A** when the map owns focus. | Restore the selected category and focus the current type. Dismissing the catalogue preserves the previous tool; a different type replaces it. |
| Drawing an Orbit | **Add Orbit** starts one gesture sequence: choose a center, then click to confirm the previewed size. | A center on an object attaches it; clear space leaves it unoccupied. No host/empty-space menu and no shape picker. Escape during sizing clears only the preview; a second Escape leaves placement. |
| Creating cluster structure | Choose Zone or Jump Route under cluster actions. | Show only the current step on the map. A route preview is transient until its final endpoint is confirmed. Switching tools abandons an unfinished preview; saved entities remain. |
| Annotating | In Annotations mode, **Add annotation** opens one list. Text and Line appear under **Text and lines**. Rectangle, Circle and Polygon appear under **Areas**. Each row describes its gesture. | Choosing an annotation tool closes the panel. Follow the map prompt, then edit its label and color in Inspect and save. For polygons, **Undo point** removes the last draft vertex. Undoing the first vertex lets the next click establish a new owner. |

**Input contract:** Escape dismisses the topmost interaction first: modal or catalogue, unfinished geometry, then the active placement tool. The Add shortcut is scoped to the map; it never intercepts typing in Inspect. Keyboard selection returns focus to the map for placement; dismissing a chooser opened from the dock restores focus to its opener. On touch, use the same commands and order; if the two columns no longer fit, use a sheet with Category → Type and a visible Back action. Keep labels and touch targets intact. No creation instructions or exit command in the upper toolbar.

**Acceptance example:** place one Station, reopen its picker, tap the map to dismiss, then tap Move. The map still contains exactly one Station and the next gesture moves rather than places. Repeat using keyboard, touch and an outstanding Inspector draft; cancelling a draft guard must leave the previous tool and draft intact.
