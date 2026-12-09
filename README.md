# TTRPG Cluster Control

**Can be used with Mothership**

Draw schematic campaign maps and choose what players can see. The **Warden** is the game master. A **Jump Cluster** is the campaign map; a **Zone** is a named local area for stars, installations and other objects. Maps are not to scale.

[Open the app](https://ttrpg-cluster-control.vercel.app/). No account is needed for local editing or player links. Your work saves in this browser; optional cloud backups require a provider account.

## Your first map

1. Enter a **Jump Cluster** name and a **First Zone** name, then choose **Create local workspace**. The first Zone starts empty.
2. In the bottom dock, choose **Objects → Add → Star**. Click inside the Zone to place it, then choose **Quit Add**.
3. Open **Hierarchy**, select your new object and choose **Edit** in **Inspect**. Change its name, then choose **Apply changes**.
4. Save an independent backup with **Map files → Download or back up → Download private Jump Cluster JSON**. Keep this file private: it includes GM notes.
5. Set the intended visibility in **Inspect**, then use **Map files → Share with players → Preview player view**. Check the result before choosing **Generate player link** to send a snapshot to your players.

Open **Help** for detailed instructions and keyboard controls. On a small screen, Help and Settings are in the workspace menu; Hierarchy and Inspect open as full-screen panels. Closing a panel preserves its draft.

## Explore and edit

- Scroll or pinch from the Cluster overview into Zone detail. Right-drag with a mouse or drag empty space with one finger to pan. Use **Fit map** or **Center selected target**. Adjust detail visibility in **Settings → Display**.
- Browse with **Hierarchy**, inspect with **Inspect**, or find names with **Search** (Ctrl+K / Cmd+K). Map filters dim objects; Search filters narrow results. Manage reusable fields in **Settings → Fields**.
- **Select**, **Move** and **Add** act on **Objects** or **Annotations**. Shift-, Ctrl- or Cmd-click, rectangle selection and touch long-press select groups. Drag a selected object to move the group, including across Zones.
- Drag a selected Zone's name to move it; selected Zones and Orbits expose editing handles. Use **Add** for new Zones, objects, Orbits or Jump Routes. Routes connect Zones and can carry objects with their hosted branches.
- In **Inspect**, use **Edit**, then **Apply changes** or **Discard changes**. Right-click a map or Hierarchy item for actions such as **Change Visibility** and **Delete**; keyboard users can press Shift+F10. Deletions show their consequences. **Undo**, **Redo** and **History** cover applied edits during the current editor session.

### Annotations and session tools

In **Annotations → Add**, draw shapes or place text. Edit vertices in **Inspect**, move marks as a group, and set them to **Private** or **Shared** from their context menu. Help explains each drawing gesture.

**Play orbital animation** previews motion without changing saved positions; editing restores them. **Static** keeps an object's position on its Orbit.

Use **Encounter table** on Zones, objects and routes for manual choices or random d100 draws. **Encounter journal** results last for the session; reload or workspace replacement clears them. Saved tables remain in backups.

## Publish for players

**Review before sharing:** new Zones start **Revealed**, new objects **Known type**, and new Jump Routes **Shared**. Nothing is distributed until you export, generate a link or start a presentation.

- Set Zones and objects to **Hidden**, **Unknown presence**, **Known type** or **Revealed**. A Zone must be Revealed before its objects appear; each object then follows its own visibility. Route objects can appear independently of a private route. Required hidden Orbit hosts can appear anonymously, and shared routes can expose unknown destination positions.
- Only Revealed objects publish **Player text** and permitted field values. **GM notes** stay private. In **Settings → Fields**, choose **Share with players** for a definition; an object can also hide an individual value.
- Use **Prepared discoveries** under **Map files → Share with players** to manage planned visibility changes. Add a change from a Zone, object or route's visibility menu, choose **Review player result**, then **Apply discovery** when ready.
- **Preview player view** checks committed public content. **Generate player link** creates an immutable snapshot. Anyone holding it can read and copy it; later edits need a new link. There is no server-side revocation or live synchronization of these links.
- **Player presentation → Start presentation** opens a separate window for the current public map. It updates with applied player-visible changes; use its framing commands to direct the view. This is separate from sharing a snapshot link.

Player links contain compressed public data in the URL fragment. They need the hosted app and are limited to 8,192 UTF-8 bytes; some messengers accept less. If a link is too large or compression is unavailable, use **Export player JSON** and **Open player reader**, or visit [`/player`](https://ttrpg-cluster-control.vercel.app/player). A file must be reopened after reload; a link reloads its snapshot. Player JSON cannot restore an editable Warden map.

## Back up, restore and export

Applied changes save automatically in IndexedDB, separately for each browser profile and site origin. Drafts are temporary. Display preferences and the last view are stored separately; choose **Settings → Display → Resume last view** to reuse the view. Clearing browser site data can erase this local storage. Local-first does not promise that the hosted app will load offline.

**Map files** groups these actions:

| Goal | Action |
| --- | --- |
| Keep or transfer editable data | **Download or back up**: private Cluster or selected-Zone JSON; optional Google Drive or Dropbox backup |
| Replace the active Cluster | **Import or restore → Restore Jump Cluster from JSON**: review the replacement and download the current Cluster first if needed |
| Add to the active Cluster | **Import or restore → Add a Zone from JSON**: place and review an independent copy |
| Make a picture | **Export an image**: PNG or SVG, entire Cluster, selected Zone or current viewport; optional **Light for printing** palette |

Private JSON backups and Warden images can include secrets. Player exports contain only public content. Images are not editable backups. Player images are also available from Map files in the preview and reader.

If loading fails, use **Restore last valid backup** when offered. This is one local recovery copy, not a backup archive. Failed saves offer retry and JSON recovery actions. Complete Cluster exports use format **11**; Zone exports use **7**. Supported older maps retain notes, layout and relationships, but Location key assignments are discarded; references to old keys in notes remain unchanged. New backups may not open in older app versions.

Cloud backups are optional copies, not automatic synchronization. Retention targets the ten newest dated backups per provider account across Clusters. Follow any cleanup warning and keep independent JSON files for longer retention. See [Google Drive setup](docs/google-drive-backups.md) and [Dropbox setup](docs/dropbox-setup.md) for configuration, account availability and real-account verification requirements.

## Development

Use Node.js 26.x (`26.14.0` or newer) and npm 12.2.3.

```sh
npm ci
npm run dev
```

Run `npm run lint`, `npm run typecheck`, and `npm run typecheck:native-core` for source checks. Install Chromium with `npx playwright install chromium` before running browser tests. See [verification guidance](docs/agents/testing.md) for focused commands, runner variables, and CI artifacts.

In PowerShell, use `npm.cmd` when forwarding arguments after `--`; the `npm.ps1` shim can reject the separator.

The Nuxt/Vue typecheck uses TypeScript 6 for Vue tooling that depends on its compiler API. `typecheck:native-core` checks the domain and utility TypeScript dependency closure with TypeScript 7. A scoped Reka UI override keeps the application and Nuxt UI on one 2.12 runtime; remove it when Nuxt UI supports that version directly. A second scoped override keeps `readdir-glob@3.0.0` on patched `minimatch@11.0.11` until upstream updates its dependency range; the API usage and archive output are checked during upgrades.

Technical references: [editor architecture](docs/architecture/editor.md), [source conventions](docs/agents/conventions.md), and [UI guidance](docs/agents/ui.md).

## License

Code and documentation are licensed under the [MIT License](LICENSE). Third-party dependencies retain their own licenses.

Mothership® is a trademark of Tuesday Knight Games. This unofficial fan-made tool is not affiliated with or endorsed by Tuesday Knight Games.
