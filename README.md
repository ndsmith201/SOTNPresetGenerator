# SOTN Preset Generator

A desktop editor for assembling **Castlevania: Symphony of the Night randomizer presets**. Choose gameplay options, starting relics, a relic location extension, and a complexity target while the generated JSON updates beside your selections. Keep multiple drafts locally, use installed presets as templates, and export directly into a SOTNRando repository.

See the [Privacy Policy](PRIVACY.md) for local data storage, community accounts and public sharing, automatic network connections, and deletion choices.

![Preset editor with selected relic options and a live, syntax-highlighted JSON preview](docs/screenshots/preset-editor.png)

The application builds preset configuration files. Seed generation and playing the randomized game happen in your randomizer tools. You can create drafts and copy JSON without configuring SOTNRando; browsing installed presets and exporting/building require a local SOTNRando repository.

The Windows installer and portable ZIP include [sotnrando](https://github.com/sotnrando/sotnrando), its dependencies, built-in presets, and license. On first launch, the app prepares a writable `sotnrando` folder in its installation directory and selects it as the default export destination. JSON exports go into `sotnrando/presets`, then the app registers and builds them using Electron's included Node runtime; no separate Git, Node.js, npm, or download is required on the user's PC.

For Squirrel installs, the writable folder sits beside `Update.exe` and the `app-<version>` folders, so application upgrades preserve it. Portable apps use a `sotnrando` folder beside the executable; extract the ZIP into a writable directory. Existing writable randomizer installations are reused intact, including their current randomizer version and exported presets. Application upgrades do not overwrite or update that copy. Back it up before uninstalling or deleting the application folder. A directory explicitly selected through **Settings → Export directory** takes precedence over the bundled default; development mode still uses manual directory selection.

When a SOTNRando directory is configured, the library also lists the JSON files in its `presets` folder under **Installed presets**. These are read-only: you can view or copy their original JSON, or use them as a starting template in the new preset dialog. The default `preset-template` is always available. Use **Refresh** to pick up external changes; unreadable JSON files are reported separately.

## Contents

- [Getting started](#getting-started)
- [Community catalog](#community-catalog)
- [Preset library and templates](#preset-library-and-templates)
- [Configuring a preset](#configuring-a-preset)
- [Built-in modes](#built-in-modes)
- [Relic logic and complexity](#relic-logic-and-complexity)
- [Custom options](#custom-options)
- [JSON preview and export](#json-preview-and-export)
- [Settings, shortcuts, and local storage](#settings-shortcuts-and-local-storage)
- [Run locally](#run-locally)
- [Windows releases](#windows-releases)
- [Relic location reference](#relic-location-reference)
- [Tests](#tests)

## Getting started

Windows x64 installer and ZIP builds are distributed through this repository's [GitHub Releases](https://github.com/ndsmith201/SOTNPresetGenerator/releases). For development, see [Run locally](#run-locally).

1. Open the app and click **New preset**.
2. Enter a name and choose **Default preset-template**, or an installed preset if you have configured an export directory.
3. Click **Continue** to open the editor. Set the relic location extension and complexity target, expand **Built-in modes**, and select any catalog options you want.
4. Review the live **Preset JSON** pane. Changes save automatically to your local draft; **Save preset** confirms that local save.
5. Use **Copy JSON** to copy the result, or click **Export** to write and build it in SOTNRando. The first export prompts for a repository directory if one has not been selected.

Screenshots below show the current interface with example drafts and the bundled option catalog. The installed **Example base** preset is demonstration data; your installed list comes from your configured repository.

## Startup updates

Packaged Windows builds check the public GitHub repository for a newer stable release at startup. If one is available, a dialog offers **Update and restart** or **Later**. The installer version downloads only after approval, saves local presets, and restarts through Electron's Squirrel updater when the update is ready. Settings, options, exported presets, and securely stored login sessions remain in their existing data locations.

The check is quiet when offline, rate-limited, or already up to date. Development runs do not check. A declined update is offered again on the next startup. The initial launch after installation waits ten seconds for the installer lock to clear. Update prompts wait for active editing dialogs, exports, and patch generation to finish.

Portable ZIP copies offer **Download update** instead of attempting to replace a running portable app. Installing the Windows Setup executable enables automatic installation and restart. Releases must include the matching architecture's Setup executable, `RELEASES`, and the full `.nupkg`; the Windows release workflow already publishes these assets. Keep each release's Squirrel feed specific to its architecture (the current workflow publishes x64).

The update feed is pinned to the approved release in this repository. See the [Electron updater documentation](https://www.electronjs.org/docs/latest/api/auto-updater/) for the Squirrel installation lifecycle. Updates cannot be delivered to older app versions that do not yet include this startup updater; install the first release containing it manually.

## Community catalog

Community presets appear alongside your drafts in the main preset library, using matching cards with a heart and upvote count. Community options are available in the same library. The public deployment is configured automatically. Community access requires an internet connection; local editing, exports, and patch generation continue to work offline.

- Open a community preset to view its original JSON and recognized options in the preset screen. The top-right thumbs-up and thumbs-down buttons show the vote totals. Clicking your selected vote again removes it; **Remove my vote** also clears votes from earlier sessions, since the API does not return your existing personal vote.
- **Add to my presets** saves a local copy with the original authors and returns to the preset library. **Use as template** creates a copy and opens it in the editor. Your name is added only when you change its name, description, options, or settings, and only if it is not already listed (ignoring case and surrounding spaces). Reverting all edits preserves the original authors. The editor rebuilds location rules and does not resolve inherited presets, so review the resulting JSON before exporting. **Copy JSON** in the community view copies the original submission.
- Open a community option and choose **Add to my options** to import it. Repeated imports reuse the existing local option and preserve local edits.
- Share your current preset using **Share** in the top right. Option cards have an actions menu: View for bundled options, and Edit, Share, and Delete for local options. Deleting a local option asks for confirmation and removes it from saved preset selections. Both open a confirmation dialog with optional JSON review; canceling publishes nothing. Presets are exported and built with their current changes before submission when needed. Sharing a preset with an existing name updates its JSON when your signed-in username appears in the existing preset's `metadata.author` list, preserving its catalog ID and votes. Names and usernames match regardless of case or surrounding spaces. A collision without authorship is rejected; choose a different preset name. This behavior requires the API's preset-update support to be deployed. Options and presets with new names create new entries. Option IDs and read-only flags are excluded, and uncertain failures are not retried automatically.
- **Load more** follows the API page cursor, including empty pages with more results. Search filters loaded items; catalog order is by ID, not vote count.

The **Share preset** dialog includes a required description, prefilled from the current preset. Edits appear in the JSON review and are saved to the local draft when you confirm sharing. The description is included in the exported and shared preset's `metadata.description`; changing it triggers a rebuild before submission. Canceling the dialog discards unconfirmed description edits.

**Community → Login** opens a compact dialog with **Sign in** and **Sign up** tabs. Sign in with a username and password; sign up adds a confirm-password field. Sharing or voting while signed out opens this dialog and resumes the requested action after sign-in (sharing still requires confirmation). The username-based Cognito deployment automatically confirms new accounts. Other deployments must support username sign-up and account confirmation; no email or code entry is included in this UI. Password recovery requires a community administrator.

Community cards display preset metadata authors or the creator's username. The API resolves Cognito creator IDs to `createdByUsername`; this requires the matching SOTNPresetAPI deployment. Options save that username on creation and reuse it on reads. Older options need the API project's `scripts/backfill-option-authors.ps1` backfill. An unresolved Cognito ID displays as "Unknown author".

Passwords are never saved. Access tokens remain in the Electron main process; refresh tokens are encrypted with operating-system secure storage. If secure storage is unavailable, sign-in lasts only for the current app session. Open **Community → Login** while signed in to sign out. Additional Cognito challenges such as MFA are not currently supported.

Community account settings and import mappings are local and excluded from release option dumps. Responses with integers that JavaScript cannot represent exactly are rejected instead of silently changing their values.

## Preset library and templates

The app opens to **Your presets**, a library of editable local drafts. Each card shows the preset's name, selected-option count, option summary, and last update time. Drafts are ordered by most recently updated. Click a card to resume editing, or use its trash button to delete it after confirmation. Deleting a local draft does not delete an exported JSON file.

A static **Community Highlight** banner above the library loads the featured mod's title, description, and uploaded artwork once per configured API per app session. Its text and download availability appear as soon as metadata arrives, while artwork loads separately into a reserved space. Public community reads run concurrently so catalog loading does not hold up the banner. It does not require signing in. Returning to the library, focusing the app, account changes, renderer reloads, and download errors reuse the cached result. Artwork is cached in memory so its signed URL cannot expire when the banner is reopened. Changing the API loads that API once; switching back reuses its cached highlight. Restart the app to fetch newly published or edited metadata, or retry unavailable metadata/artwork. **Download** updates from the saved `releaseTime` without polling; the API remains responsible for enforcing release time on the actual PPF request.

**Download** opens a Save dialog for a `.ppf` file and requests `/v1/featured-mods/{id}/download` separately from metadata. The API enforces the release time, and the app follows its private S3 or local file redirect, validates the PPF header, and saves only a complete download. Canceling leaves files unchanged. If no featured mod is published or the API is unavailable, the banner shows placeholder content with Download disabled. Deploy the featured-mod API routes before expecting live content.

![Local preset cards and the separate read-only installed preset section](docs/screenshots/preset-library.png)

Use **New preset**, the library's plus button, or **File → New preset** to create another draft. Names can contain up to 60 characters and can be changed in the editor. The name also determines the generated preset ID and export filename: for example, `Weekend challenge` becomes `weekend-challenge.json`.

Draft names must produce unique IDs in your library, including when creating from a template, adding a community preset, or renaming. Differences in case, accents, spaces, or punctuation can still produce the same ID. If a community preset conflicts, the app asks for a different name before saving your copy.

![New preset dialog with a name field and starting template selector](docs/screenshots/create-preset.png)

### Installed presets

Choose **Settings → Export directory** and select the SOTNRando repository root. The library then displays JSON files from its `presets` folder under **Installed presets**. These entries are read-only. Open one to inspect its JSON, click **Copy JSON**, or choose **Use as template** to create an editable copy with that template already selected.

![Installed preset viewer with Copy JSON and Use as template actions](docs/screenshots/installed-preset.png)

**Refresh** picks up external changes to the folder. Unreadable or invalid files are reported, while valid presets remain available. The default template is always available for new drafts.

### What a template copy preserves

A draft created from an installed preset stores its own copy of the source JSON, so it remains usable after restarting the app or changing the configured directory. Existing source settings are preserved where supported, and missing built-in settings receive the application's defaults.

If the source has no writes or an empty writes array, the generated copy starts with the default template's writes before applying selected options.

When selected options need injected startup code, the generated copy also adds a missing jump into that code and repairs the return jump and its following no-op independently. Missing item initialization, relic initialization, and game initialization anchors are checked individually and added when those placements need them. Relic writes receive both the owned-and-active value and relic-memory setup before insertion, even when the template already has a game initialization anchor. Existing anchors are reused, and ordinary patches do not add an unused startup routine.

Anchor existence and write placement match only the anchor's `value`, treating equivalent numeric and numeric-string values alike regardless of hexadecimal case or padding. Comments, reasons, write types, and addresses do not identify anchors. Section ordering still applies: item writes go between save and recall, game initialization precedes the return, and main-block writes follow the return and its immediately following no-op.

Generated copies omit `inherits`; the app does not recursively resolve another preset's inherited settings. They use the bundled template's checks for the selected extension before applying starting-relic adjustments. If the source's `metadata.castleType` is `Modded` (case-insensitive), its matching `lockLocation` entries override the bundled rules in full; source locations outside the selected extension are omitted from the generated copy. Other castle types use the bundled rules. Review the generated JSON when adapting presets with custom inheritance or access rules.

Catalog options whose complete writes or raw JSON settings match the source are selected automatically. Matching ignores write comments and hexadecimal case or padding, but checks addresses and every write in an option. Matched options reuse source entries instead of duplicating them. Unchecking a matched option removes its effect from the generated copy; startup instructions become no-ops where needed to preserve code positions. Later deselections persist across restarts.

## Configuring a preset

The editor has two panes: **Choose options** on the left and **Preset JSON** on the right. The preview updates as you rename the preset, change settings, or toggle options.

The option catalog is organized into five categories:

| Category | Purpose |
| --- | --- |
| World & Exploration | World and traversal changes. |
| Gameplay | General gameplay modifications. |
| Items & Equipment | Item and equipment configuration. |
| Relics | Starting relic options, including transformations and movement abilities. |
| Challenge Modifiers | Options for custom challenge rules. |

The exact options depend on your local catalog and the snapshot bundled with your release. Click a checkbox or option label to toggle it. The selected count updates immediately, and descriptions are available on cards and in hover/focus tooltips.

- **Search options** filters option names and descriptions, ignoring case.
- **All / Selected** switches between the full catalog and your enabled options. Search applies to both views.
- **Clear all** deselects catalog options. It does not reset the preset name, built-in mode switches, extension, or all source-template settings. Complexity may adjust as a result.
- The **eye** button opens a registered option for inspection. The **pencil** button edits a custom option.
- **+ New option** adds a reusable option to the catalog. Select it separately to include it in a preset.

## Built-in modes

Expand **Built-in modes** above the option list to see the preset-level randomizer switches. These are separate from catalog option selections, and the collapsed panel displays how many are enabled.

![Expanded built-in modes panel alongside the generated preset JSON](docs/screenshots/built-in-modes.png)

These are the defaults for a new preset. An installed template's explicit boolean values are used when creating a copy.

| UI setting | JSON key | Default |
| --- | --- | --- |
| Tournament mode | `tournamentMode` | On |
| Zero-dollar relics | `zeroDollarRelicMode` | On |
| Open Clock Statue | `openClockStatueMode` | On |
| Color randomizer | `colorrandoMode` | On |
| Randomize stats | `stats` | Off |
| Turkey mode | `turkeyMode` | On |
| Randomize music | `music` | Off |
| Fast warps | `fastwarpMode` | On |
| Max magic | `magicmaxMode` | On |
| Surprise mode | `surpriseMode` | Off |
| Anti-freeze | `antiFreezeMode` | On |
| Skip prologue | `noprologueMode` | On |
| Enemy stats | `enemyStatRandoMode` | Off |
| Shop prices | `shopPriceRandoMode` | Off |
| Starting room | `startRoomRandoMode` | Off |
| 2nd Castle Starting room | `startRoomRando2ndMode` | Off |
| RLBC mode | `rlbcMode` | On |

These switches emit settings into the preset; the randomizer consuming the file determines their in-game behavior. The [JSON format reference](docs/preset-json-format.md) includes observed parser compatibility exceptions, including `tournamentMode`.

## Relic logic and complexity

**Relic location extension** selects which checks are included: **Guarded**, **GuardedPlus**, **Equipment**, **Scenic**, **Extended**, or **Classic**. The selection updates the JSON's extension fields and filters location locks to the appropriate check list. Classic emits `relicLocationsExtension: false`. See the [check lists by extension](docs/relic-location-extensions.md) for exact membership.

Starting relic options affect more than the generated inventory writes. They also adjust entry locks, escape requirements, transformation metadata, and the maximum complexity. Relics detected in a source template's standard new-game injection routine are included and shown in the editor.

The **Complexity target** slider sets `complexityGoal.min` and `metadata.metaComplexity`. Its maximum is recalculated from the selected extension's location locks and enabled starting relics. If a change lowers that maximum, both the saved target and the generated JSON are clamped automatically. If no progression remains, the target is 0 and the slider is disabled.

The calculation finds the longest sequence of pickups where each pickup opens at least one new check. Setup pickups, such as the first of two required rings, add no step. The final required Vlad pickup adds one completion step unless the required Vlads are already starting relics. Flight methods are interchangeable for movement, while distinct uses such as Mist barriers and Bat with Echo remain required.

For example, starting with only Soul of Bat allows a maximum of eight in Guarded and twelve in Equipment, Extended, or Scenic under the bundled rules. This is an access-rule maximum, not a guarantee of a particular randomized placement or a general difficulty rating.

## Custom options

Use **+ New option** to add reusable configuration to the SQLite-backed catalog. Choose **Copy an existing option**, **Memory patch**, or **JSON settings**. Copying any catalog option, including a registered option, creates a separate editable definition. Search by name or description to find a starting point.

Give the option an **Option name**, optional **Description**, and category. The adjacent preview shows its card, write count, placement, and expandable generated JSON. New options stay editable across restarts and are available to all local presets; editing their definition affects generated output for presets that select them. **Also enable in this preset** selects a newly created option in the current draft; it is unchecked by default.

![Option editor showing write rows with individual optional addresses and a live option preview](docs/screenshots/option-authoring-editor.png)

### Write options

A memory patch contains one or more write rows, each with a `char`, `short`, `word`, `long`, or `string` type, **Value**, optional **Address**, and optional **Note**. Each hexadecimal address must begin with `0x`; leave it blank to omit the address. Addresses remain visible on every row, including at smaller window sizes. Add or delete rows and reorder them using the arrow buttons or by dragging their row numbers. Notes, addresses, and extra JSON properties move with the write, including when it becomes the first write.

**Write placement** offers **Default placement**, **Game initialization** (after the template's `lui v1, 0x8004` anchor), and **After relic writes** (for injected starting-stat changes). These choices preserve the generator's existing assembly rules. The option preview shows the write sequence before template assembly; inspect the preset preview when authoring patches.

**Advanced JSON** edits the complete sequence as an array of write objects. Apply or discard JSON edits before saving or returning to row editing; extra properties are preserved. Switching between memory patches and JSON settings retains both drafts while the dialog is open. Only the selected mode is saved.

### Raw JSON options

Choose **JSON settings** to enter a JSON object that merges into the top level of the preview instead of adding a write. For example:

```json
{
  "enemyDrops": true
}
```

The merge replaces matching top-level values; it is not a recursive merge of nested objects. The name, ID, complexity, selected extension, and extension check filtering are enforced by the generator after merging. JSON settings hide the write editor and placement fields. Invalid JSON, non-object settings, and malformed write arrays are rejected by the option dialog.

All bundled options are read-only: use the eye button to inspect and select/copy their values. Their settings cannot be saved over from this dialog. Startup also protects previously installed bundled options that were editable, preserving their IDs and preset selections. Newly created custom options remain editable.

Viewing a community option uses the same editor layout as creating an option: mode icons, write rows with individual addresses, placement, and JSON preview. All definition fields are read-only, while values remain selectable and JSON sections can be expanded. Community voting and **Add to my options** remain in the header.

Options use one ordered `writes` array throughout the editor, preset generation, and community sharing. Every write carries its own type, value, optional address, note, and extra properties, including the first write. JSON settings use an empty array and keep their JSON object in `value`.

On startup, the catalog fills `writes_json` from older top-level write fields, `primary_write_json`, and `additional_writes_json`, preserving order and independent write properties. Existing arrays are left intact on later launches. Legacy database columns remain for snapshot migration compatibility; new edits store their complete sequence in `writes_json`. Older release snapshots remain supported.

Publishing this format requires the matching SOTNPresetAPI update that accepts `writes`. Deploy that API change before releasing the desktop update.

## JSON preview and export

The **Preset JSON** pane displays formatted, syntax-highlighted output with a **Copy JSON** button. This is a preview, not a text editor. Use the controls or a raw JSON option to change the generated configuration.

The preview includes preset metadata, the selected extension and complexity, built-in mode values, location logic, and assembled writes. **Valid JSON** indicates the serialized configuration's syntax; it does not prove that a custom patch works in-game or that a randomizer build will succeed.

### Export to SOTNRando

Select **Settings → Export directory**, or choose a directory when prompted by your first **Export**. Select the repository root, which must contain:

```text
SOTNRando/
  package.json
  presets/
  tools/
    build-presets
```

Export performs three operations:

1. Writes formatted JSON to `presets/<preset-id>.json`, with `metadata.id` set from the preset name.
2. Adds that ID to the repository's `package.json` `presets` list if it is not already registered.
3. Runs `tools/build-presets` from that repository using Electron's Node runtime.

If the JSON file already exists, the app asks whether to **Replace** it; canceling leaves that export unperformed. To keep the existing file, rename your draft before exporting. Different display names can normalize to the same filename, so check the replacement prompt.

The button reads **Building…** while export is running. A successful export reports **Exported and built** and refreshes the installed preset list. Export is not transactional: if registration or building fails after the JSON has been written, earlier filesystem changes may remain. Read the reported error and inspect the target repository before retrying. The repository must already have the dependencies and files needed by its build script.

## Settings, shortcuts, and local storage

**Settings** provides two preferences and a read-only app version row. Long lines in JSON previews wrap automatically.

| Setting | Behavior |
| --- | --- |
| Export directory | Remembers the SOTNRando root used for installed presets and export. |
| Preset author | Adds your name only when a preset differs from its source, without duplicating an existing author. Uses the signed-in username, or the name saved here when signed out; leave it blank to keep only the original authors. The saved setting is preserved when signing in or out. |

| Shortcut | Action |
| --- | --- |
| `Ctrl+N` | Open the new preset dialog. |
| `Ctrl+S` | Confirm the active preset is saved locally. |
| `Ctrl+K` | Focus option search while editing. |

The renderer also accepts Command on macOS. **File** provides new/save, return to the library, delete the active draft, and exit actions. **Presets** in the editor's header returns to the library.

Drafts and preferences persist automatically in the Electron renderer's local storage. Option definitions and successful export/build records live separately in `options.sqlite`. On Windows, the application uses `%APPDATA%/sotn-preset-generator/`, retaining that data directory in packaged builds. There is no cloud synchronization. An exported preset JSON and the release's options SQL snapshot are different artifacts: the SQL snapshot contains the option catalog, not your drafts, preferences, or export/build records.

After a successful **Export** and build, **Generate** saves a `.ppf` patch using that exported preset. Choose the output file in the save dialog; the containing folder opens when generation succeeds. No game image is needed to create the patch. Successful export status persists across app restarts: on startup, the app verifies the saved hashes of the exported JSON and compiled preset before restoring Generate. The current draft's JSON and export directory must also match the saved export. Changes or missing files require another export; hover or focus the disabled button's wrapper for the reminder. Export and Generate remain disabled during generation. Canceling the save dialog leaves the build available, and a failed generation keeps any existing output file intact.

The complexity slider's maximum is calculated from all location locks in the selected relic extension and the enabled starting relics. It finds the longest sequence of pickups that each opens at least one new check; setup pickups (such as the first of two required rings) add no step. The final required Vlad pickup adds one completion step unless the required Vlads are already starting relics. Flight methods are interchangeable for movement, while distinct uses such as Mist barriers and Bat with Echo remain required. For example, starting with Bat allows a maximum of eight in Guarded and twelve in Equipment, Extended, or Scenic. This is a maximum based on access rules, not a guarantee of a particular randomized placement. The target and generated JSON are clamped when the extension or starting relics lower the maximum; if no progression remains, the target is 0.

## Run locally

Use Node.js 24.15.0 or later in the 24.x series to match Windows CI. The supported development and build range is `^22.22.2 || ^24.15.0 || >=26.0.0`. Packaged apps still include their own runtime.

The Windows audit requires a patched `tar` release (8.0.2 or later). The `node-gyp` 12 downloader expects a writable stream from `tar.extract()`, but tar 8 takes an input stream and returns a promise. The rebuild override selects [node-gyp 13.2](https://github.com/nodejs/node-gyp/releases/tag/v13.2.0), which handles that API and requires the [Node.js range above](https://github.com/nodejs/node-gyp/releases/tag/v13.0.0).

Electron Forge 8 uses the [Electron ZIP extractor](https://github.com/electron/extract-zip) directly for path and symlink containment when unpacking Electron archives. The lockfile selects patched versions of Electron and its build tools. The other npm overrides align the Squirrel installer with the packager’s ASAR reader and update file matching and temporary directory cleanup. When changing these overrides, run `npm ci` and `npm test` and verify both Windows outputs. Windows build and release CI run `npm audit` and stop if it reports vulnerabilities.

```bash
npm install
npm start
```

The Electron main process owns SQLite and filesystem access. The React renderer is split into focused components grouped by feature under `src/renderer`, and esbuild produces the browser bundle used by the app.

| Command | Purpose |
| --- | --- |
| `npm start` / `npm run dev` | Build and launch the development app through Electron Forge. |
| `npm run build` | Compile TypeScript and bundle the renderer into `dist/`. |
| `npm run typecheck` | Check TypeScript without emitting files. |
| `npm test` | Compile and run the regression suite. |
| `npm run options:dump` | Export the local option catalog to the release SQL snapshot. |
| `npm run options:check` | Validate the committed SQL snapshot. |
| `npm run release <major\|minor\|patch>` | Bump the version and push the version commit and tag to start a release. |
| `npm run package` | Create an unpacked application. |
| `npm run make -- --platform=win32 --arch=x64` | Create Windows installer and ZIP artifacts. |

## Windows releases

Electron Forge packages the app as a Windows x64 Squirrel installer and a portable ZIP. Build locally on Windows with:

```bash
npm ci
npm test
npm run make -- --platform=win32 --arch=x64
```

Distributables appear in `out/make/`. `npm run package` creates the unpacked application, and `npm start` launches Forge in development mode. Forge runs the TypeScript and renderer build automatically before packaging or starting.

Packaging also runs `scripts/bundle-sotnrando.cjs`: it fetches the official commit pinned in `sotnrando.lock.json`, installs the upstream locked dependencies with lifecycle scripts disabled, explicitly builds the presets, and checks the CLI. Build machines need Git and network access to GitHub and npm. The prepared repository is included outside `app.asar` as `resources/sotnrando`, with `bundle-info.json` recording its origin and version. Run `npm run bundle:sotnrando` to prepare it separately. Update the pinned commit deliberately when changing the randomizer shipped to new installations.

Run `npm run options:dump` explicitly to export your current `%APPDATA%/sotn-preset-generator/options.sqlite` to `database/options-dump.sql`. Set `SOTN_OPTIONS_DATABASE` to use another database. Export opens the source read-only and includes committed changes even while the app is open. Review and commit the updated snapshot when changing the bundled catalog. Packaging and version bumps do not refresh it or require a local options database. Packaging validates the saved snapshot and fails if it is missing or invalid. Every installer and ZIP bundles the snapshot, and `options-dump.sql` is also uploaded as a separate release asset.

On first launch after installation or an update, the app compares the bundled snapshot's SHA-256 fingerprint with the last applied snapshot. A changed snapshot deletes and restores only tracked bundled options, including their descriptions and write data. This restores deleted bundled entries and removes entries retired from the bundle. All tracked bundled options are made read-only on every launch, including options from older snapshots that marked them editable. An unchanged snapshot otherwise preserves the catalog on later launches. Custom options, presets, settings, and export records remain in place.

The `bundled_options` table maps snapshot IDs to stable local option IDs so saved preset selections continue to refer to the same options. If a new bundled ID is already used by a custom option, the bundled entry receives a separate local ID. Mappings for retired entries are retained for future restoration. When upgrading from a version without tracking, registered read-only entries and exact copies of the current snapshot are adopted as bundled. The immutable `database/bundled-options-baseline.json` also identifies previously shipped editable entries by ID and creation timestamp, allowing their replacement or retirement without confusing custom entries that reuse those IDs. Keep this baseline unchanged when exporting new snapshots. Unrecognized editable entries are preserved as local options. Very old catalogs without registration flags adopt matching ID/name pairs. The replacement, mapping updates, fingerprint, and pending SQL data migrations run in one transaction, so failures roll back and retry on the next launch.

`001-built-in-option-descriptions.sql` supplies the 16 legacy reviewed descriptions once, recording completion in `options_migrations`. Keep previously released migrations unchanged. Ship bundled catalog changes by explicitly exporting and committing a fresh snapshot. For other data migrations, add a new migration to the list in `src/main/options/options-database.ts` and the runtime file allowlist in `forge.config.cjs`. Snapshot export includes only the options table, excluding local bundle tracking and migration history.

The **Release Windows** GitHub Actions workflow publishes to this repository's **GitHub Releases** when a `v*` tag is pushed. The tag must match `package.json` exactly and point to the checked-out commit. After committing the application and workflow changes, a typical release is:

```bash
npm run release patch
```

Use `major`, `minor`, or `patch` for the desired version bump; `npm run release -- patch` also works. To include local catalog changes, first run `npm run options:dump`, review the snapshot, and commit it with the release changes. The release command runs `npm version`, then pushes the current branch and the new `v<version>` tag to `origin` atomically, triggering the release workflow. Start with a clean working tree, as required by `npm version`. If the push fails, the commit and tag remain local; use the retry command printed by the script instead of bumping the version again.

To release the current version without a version bump, commit the release changes, including any intentionally refreshed snapshot, then create and push an unused `v<version>` tag matching `package.json`. You can also run **Release Windows** manually in GitHub Actions and enter an existing tag. GitHub-hosted runners validate and package the snapshot committed at that tag. To include later database changes, export and commit a fresh snapshot for a new release.

The workflow installs from `package-lock.json`, runs the tests, validates the options snapshot, builds the installer and ZIP, and uploads all Forge artifacts, including the SQL snapshot, Squirrel `.nupkg`, and `RELEASES` files. It publishes the release after all uploads succeed. Versions such as `0.2.0-beta.0` are marked as prereleases. A failed upload leaves a draft; rerunning the same tag completes missing uploads without replacing existing assets.

Authentication uses Actions' built-in `GITHUB_TOKEN` with `contents: write`; no personal access token secret is needed. For local uploads, set `GITHUB_TOKEN` and run `npm run publish -- --platform=win32 --arch=x64`; this leaves a draft release to publish on GitHub. Forge's [GitHub publisher documentation](https://www.electronforge.io/config/publishers/github) describes the authentication and publisher settings.

Installers are currently unsigned; Windows may show an unknown-publisher warning. Automatic application updates are not configured. Packaged apps retain the existing `sotn-preset-generator` data directory and include the runtime code, static assets, template, database schema, options SQL snapshot, and pinned sotnrando bundle. The snapshot contains only the options table. Local database files, backups, settings, user presets, and test artifacts are excluded.

## Relic location reference

The [check lists by extension](docs/relic-location-extensions.md) are available as `RELIC_LOCATION_CHECKS` in `src/domain/relic-location-checks.ts`. Preview and export include only the selected extension's checks from the template, preserving their order and fields before applying starting-relic adjustments. Switching extensions rebuilds from the original template. Raw JSON lock overrides are also filtered to the selected extension. Complexity uses the same extension membership, including allowed checks after Trio. It recalculates on extension or starting-relic changes.

For template copies with `metadata.castleType: "Modded"` (case-insensitive), matching source `lockLocation` entries override the selected extension's bundled defaults in full. Other selected locations use bundled rules, and source locations outside the extension are omitted from the output. The original source remains intact, so switching extensions restores any applicable custom entries. Custom source rules only remove requirements for relics the player actually starts with; normal-castle flight shortcuts still apply to bundled fallback rules. Complexity uses these same rules.

Starting relics also clear a check's `escapeRequires` when any complete alternative is satisfied (all relics in a `+` combination must be enabled). Unsatisfied escape lists stay intact, entry locks remain independent, and deselecting relics restores the template requirements.

Template copies also detect relics granted by constant inventory writes in the source preset's standard new-game injection routine. These starting relics appear in the editor and combine with selected relic options when adjusting locks, escape requirements, transformation metadata, and complexity. Detection reads the instructions and inventory values, not comments, and does not duplicate the source writes. Unknown branches or custom startup routines are not assumed to grant relics.

Options whose complete write sequences or raw JSON settings match the source are selected automatically, including detected starting relics. Matching ignores write comments and hexadecimal letter case or padding, while checking write addresses and all writes in an option. Matched options reuse the original source entries instead of inserting duplicates. Unchecking them removes their effect from the generated copy; startup instructions become no-ops to preserve code positions. Older template drafts are matched once when loaded, and later deselections persist across restarts.

## Tests

```bash
npm test
```

This compiles TypeScript and runs regression coverage for location locks, extension membership, complexity, escape requirements, starting relic detection, template option matching, metadata, installed preset handling, option database initialization, and build dependency pins.

The location tests include every template location with Soul of Bat, Gravity Boots + Leap Stone, and Form of Mist + Power of Mist enabled separately. They use real options from the SQL dump and explicit expected locks in `tests/fixtures/flight-location-locks.cjs`. Update those expectations when intentionally changing the rules or adding locations; the coverage check rejects missing or duplicate locations.
