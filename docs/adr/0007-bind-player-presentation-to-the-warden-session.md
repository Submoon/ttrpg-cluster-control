---
status: accepted
date: 2026-12-04
---

# Bind player presentation to the Warden session

The Warden needs to direct the table's attention while continuing to prepare privately. Player presentation uses a dedicated window on the same device that can be moved to a second screen and used full screen. [Issue #82](https://github.com/Submoon/ttrpg-cluster-control/issues/82)

The presentation is bound to the Warden session and the Jump Cluster for which it was started. It displays the latest applied public projection, so a change to publication reaches the table as soon as it is applied. Its inputs are the public document and explicit commands referring to targets in that document. This extends the [player publication boundary](0002-player-publication-boundary.md) to a live display. Warden selections, drafts, private notes, and source identifiers stay in the editor.

## What the table sees

- When the camera arrives at a public object, four corners briefly close around its marker, including on a Jump Route. Framing the same object again replays the cue. With reduced motion, the corners appear in place. The Warden can choose **Frame on element and open details** to also open its published details on the second screen and center it in the remaining map area. This works with Free navigation off.
- On each opening, the presentation starts at the Jump Cluster overview with no highlight. Publication updates preserve the camera. A withdrawn Zone disappears along with the details it previously exposed, and a route highlight clears if its route leaves the public document.
- Frame on view shares the Warden's visible world rectangle, including when nothing is selected. The presentation fits the entire rectangle when the screens have different proportions. Frame on element frames a published Zone or object, or frames and highlights a published Jump Route. Both commands keep keyboard focus in the editor and animate the camera unless the browser requests reduced motion. A route highlight lasts until the next presentation command or until the route is withdrawn.
- Free navigation is a switch in the presentation window. It lets the person at that screen pan and zoom. A Warden command applies a one-time framing there, after which local navigation remains available. Orbital playback on the second screen uses the published map and continues through framing cues.
- The person at the second screen can open an object's published details from the map or browse the public Hierarchy, including Zones, Orbits, and published objects along Jump Routes. Consultation leaves the camera in place and works with Free navigation off. An open detail follows the same entity across publication updates and closes when the entity is no longer visible on the public map. The Warden resolves identity across snapshots and sends only changes to public addresses. If an object's disclosure is reduced while its marker remains visible, the detail immediately reflects the reduced disclosure.
- Switching Jump Clusters or closing the Warden editor clears the presentation. The window shows a waiting screen until the Warden starts a presentation again. Closing or hiding the presentation leaves the Warden's editing session usable.

Design baseline `origin/main` at `d4b8fe5397265ed29593bba9a4cf0e24301694fb`.
