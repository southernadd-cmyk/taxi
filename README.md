# Switch Cab v1.0

**A free, switch-accessible 3D taxi game. Drive at your own pace.**

[Play Switch Cab](https://southernadd-cmyk.github.io/taxi/) · [Switch Game Hub](https://southernadd-cmyk.github.io/switch/) · [Hub accessibility guide](https://github.com/southernadd-cmyk/switch/blob/main/accessibility.md) · [Report a problem or suggest an improvement](https://github.com/southernadd-cmyk/taxi/issues)

Switch Cab is a browser-based driving game designed for people who use one or two accessibility switches. Pick up passengers, plan routes, earn fares, dodge the police and explore a colourful city. There are no real-time driving deadlines: the world advances when you choose to move.

Version 1.0 is available directly and through the Switch Game Hub. The game remains in development. The December 2026 updates build on player feedback, with earlier physical-switch playtesting, improved navigation and difficulty options, and stronger release checks. The newest driver's dashboard integrates the GPS, shift meter, seat status and route information beside the 3D road view.

**Physical switch playthrough of an earlier build completed** (developer-confirmed). Automated browser testing also verifies standalone switch navigation and integration with Benny’s shared Hub modules. See [Accessibility testing](#accessibility-testing) for the scope of verification.

## Screenshots

Captured directly from an earlier v1.0 interface in a desktop browser. The driving screenshots illustrate the standard and reduced-motion cameras with high graphics enabled; the current dispatch dashboard and route-preview layout differ visually.

### Driving camera comparison

| Default chase camera | Reduced-motion camera |
| --- | --- |
| ![Default chase camera behind the taxi, looking ahead along the road](docs/screenshots/driving-chase.png) | ![Fixed north-up overhead camera showing the taxi, roads and navigation choices](docs/screenshots/driving.png) |
| Follows behind the taxi and turns with it, with smooth camera movement and stunt effects. | Fixed north-up view from above, with no camera rotation, stunt bounce or zoom; steady lights and reduced animation. |

Both views use the same driving rules, choices, scoring and challenges. The default chase camera is used when reduced motion is off and Camera is set to Chase. To enable the steadier view, open **Settings → Display and motion → Motion**; the game also respects the device's reduced-motion preference. Reduced motion is useful for players who find camera movement or visual effects uncomfortable or distracting.

### Other screens

| Main menu | Accessibility settings |
| --- | --- |
| ![Switch Cab main menu with large, clearly highlighted choices](docs/screenshots/main-menu.png) | ![Settings menu showing categories for switch controls, speech, display and driving](docs/screenshots/settings.png) |
**City editor**

![City editor with the editable city and switch-scannable tools](docs/screenshots/city-editor.png)

## How to play

| Input mode | Move between choices | Select |
| --- | --- | --- |
| One switch (automatic scanning) | Wait for the highlight | Press your switch to choose |
| Two switches (manual scanning) | Next switch | Select switch |
| Mouse or touch | — | Click or tap a choice |

During driving, you can hold your switch in one-switch mode or the Select switch in two-switch mode to open Pause; the usual scannable Pause option at junctions remains available. Holding is not required. A visible Pause button is also available during movement. Continue resumes the same drive without spending another turn.

For technical setup, the default keyboard-emulating switch mappings are Space and Enter; use the Hub's calibration screens for supported custom mappings. Choose **Learn to drive** to practise a passenger pickup and drop-off with no police, fuel costs or penalties. Then start a shift, take on a challenge or cruise freely.

At a junction, choose a direction or follow the GPS. Each move advances the other cars, passenger patience and fuel by a turn. There is no need to steer continuously or react quickly. In one-switch mode the car waits for the player at junctions.

## What you can do

- **Taxi shift:** pick up and deliver passengers, manage fuel, passenger patience and three seats, earn fares and progress through increasingly busy cities.
- **Relaxed shift:** start directly from the main menu with unlimited fuel and passenger patience, no ambient police patrols, no rival cab and no strike limit. Optional triggered police chases can be disabled separately.
- **Cruise:** explore at your own pace, collect coins and discover stunt opportunities.
- **Daily challenge:** play a shared daily city and fare challenge and improve your personal record.
- **Practice:** learn the basics, then practise carpooling, stunts and police evasion separately.
- **Dares and stunts:** passengers can offer optional challenges for extra rewards; use ramps, coins and nitro.
- **Progress:** earn money, unlock achievements and buy new taxi colours in the paint shop.
- **City editor:** build or adapt a city, undo edits, save it and test-drive it without affecting your normal progress. Sharing codes requires a mouse and keyboard.

### Plan a carpool before picking up

In a normal shift, highlight a pickup to hear its advertised destination and fare, estimated detour, remaining patience and combined earnings. The dashboard also shows an available fare forecast; if no safe drop order can be found on the current roads, the preview warns why. With up to three seats, the route forecast considers the distinct drop orders without driving or changing the game. Where appropriate it suggests which stop to make first. Estimates assume ordinary moves on today's roads and no surprises; dares and events can change the final price or route. The driver still chooses whether to pick up and where to go.

The optional **Shift report** on the end-of-shift screen shows earnings and tips, driving skills and road incidents on three short pages, with matching speech. Return to the result or start another shift without changing the score.

## Accessibility

Switch Cab is designed around player-controlled pace, not reaction time. Settings are accessible through scanning and saved on the device.

| Feature | What it does |
| --- | --- |
| Switch scanning | Automatic or manual scanning, adjustable intervals, speech-aware timing, parking and braking |
| Spoken information | Announces menus, choices and gameplay; Game information reads out fuel, passengers, directions, hazards and progress |
| Voice | One device speech voice throughout, with a preference for available natural British English voices; player-selectable voice and speech toggle |
| Visual access | Large text, high-contrast selection and accepted-action confirmation, 64px minimum compact choice height, simplified driving HUD and optional outlines |
| Motion and sound | Reduced-motion mode, steady police lights, north-up minimap option, independent music, engine and sound-effect controls |
| Difficulty | Relaxed, Normal and Tough; four driving animation speeds; optional police chases; GPS Full, Hint only or Off |
| Safe navigation | Confirmations for destructive actions, purchases, resets and replacing a saved ride; retained selection when returning to menus |

Driving animation speed controls only the time taken to travel between junctions. The optional Very fast setting takes roughly 1.2 seconds per block at full frame rate; Normal remains the default. Fuel, passenger patience, police turns, scoring and scan timing do not change. Reduced motion follows the device preference unless explicitly enabled. It uses a stable camera and minimap, steady effects and removes unnecessary animation without changing scoring or choices.

Accessibility is an ongoing commitment, not a claim of formal certification. Feedback from switch users, families, educators and assistive technology specialists is welcome.

The Pause menu includes **I Need Help**, an intentional request for a helper, separate from **Hear instructions**. The help message is spoken even when ordinary scanning speech is muted, using the Hub communication speaker when enabled. Standalone uses the device voice. Automatic scanning waits for the message (with a bounded recovery timeout).

Standalone switch controls include 50/100/200/300 ms input sensitivity (a cooldown, not a minimum hold), scan intervals of 1–5 seconds, parking, loops, optional pause switch and speech waiting. Auto Scan remains enabled by default in standalone to preserve the game's existing one-switch onboarding. Advanced scan options only appear when relevant; their saved values are retained when Auto Scan is off. In Benny's Hub, sensitivity and advanced scan preferences are configured centrally in Hub Settings; in-game Auto Scan and Scan Speed use the shared manager.

When Exit Game is selected inside the Hub, Switch Cab sends the documented fixed `focusBackButton` message to its parent, after stopping local scanning and audio. Standalone offers a switch-accessible Back to Main Menu choice. Exiting during an animated drive retains the last completed junction rather than saving a partial turn.

When continuing a saved ride, the game restores the most recent highlighted junction option if its stable ID and spoken description still match the saved checkpoint. Otherwise scanning begins at the blank step. This does not restore an unfinished animation or automatically select a driving action.

GPS has three settings: Full (route line, recommended road prioritised and eligible shortcuts; short straight runs stop around a pickup, drop-off, active dare, soon-to-respawn reward, hazard, or other route change), Hint only (recommended road named but normal scan order, no route line, shortcuts or automatic GPS driving), and Off (no recommended road; destination compass bearings remain available). Old Compass only saves map to Off and retain the existing fare bonus. Relaxed never spawns ambient patrols at any level; pre-existing non-chasing patrols are removed on resume or switching to Relaxed. Explicitly triggered chases from getaway passengers or smashing remain available, as before, unless Police chase is Off.

Start a Relaxed shift directly from the main menu, or choose a difficulty under Start a shift. Selecting a difficulty or browsing cities does not change your current preference or saved ride until you actually start the new ride (and confirm replacement if necessary). The selected difficulty applies to subsequent new shifts.

An accepted choice displays a brief high-contrast "Selected" confirmation, separate from the scanning highlight and gameplay outcome banners. It works with standalone and Hub switches, mouse/touch and hold-to-pause without introducing an extra choice or delaying the action. It uses no flashing or animation.

## Accessibility testing

The December 2026 update has been checked against the [Benny’s Hub accessibility guide](https://github.com/NARBEHOUSE/Narbehouse.github.io/blob/main/bennyshub/ACCESSIBILITY.md), with the following evidence:

| Check | Result |
| --- | --- |
| Physical accessibility switch playthrough | Completed, confirmed by the developer |
| Automated input, speech, navigation, editor and gameplay regression tests | Passed |
| Published-site package dependency validation | Passed |
| Real Chromium browser: packaged game startup, Enter-only driving, pause, GPS settings, save, reload and exit | Passed |
| Real Chromium browser: two-switch navigation, tablet target height and narrow-screen menu | Passed |
| Same-origin iframe using actual upstream Hub shared modules | Passed: shared scanning settings, graphics inheritance, one-switch selection and return-to-Hub message |

The browser results are recorded in [CI run #89](https://github.com/southernadd-cmyk/taxi/actions/runs/48830044641), associated with [PR #37](https://github.com/southernadd-cmyk/taxi/pull/37). The Hub test uses a pinned upstream revision and a test host, not an installation in the public Hub catalog.

Physical switch playtesting and automated keyboard-emulation tests are complementary. The Hub accessibility guide also records maintainer-reported checks of the then-current listed games with one and two physical switches on 23 December 2026, not an acceptance test of later releases. The physical test is developer-reported; specific hardware models and a detailed session log are not recorded here. Audible speech on every target device, iOS Switch Control, Electron and a complete playthrough inside the public Hub remain unverified. These results do not constitute formal accessibility certification or approval by Benny’s Hub.

## Offline play

Switch Cab packages the same playable 3D city, taxi, local engines, fonts and sound code as its online release for Switch Game Hub's versioned offline download. Once the Hub offers the download, install it before disconnecting, then use **Play offline**. WebGL is still required. The browser may remove downloaded files when storage is cleared or reclaimed; game progress remains in its existing profile-specific storage, separate from the downloaded game files.

Offline speech temporarily uses an available device-local voice, if supported, without changing the saved voice preference. If no local voice is available, the game continues with visible text and does not delay scanning waiting for network speech. **I Need Help** likewise shows a visible help message and attempts only local speech. Voice availability and audible output depend on the device. The unused historical voice-recording pack is not required by the release and is not downloaded.

## Benny’s Hub integration

Switch Cab supports the shared platform, scan controller, voice manager and SafeAudio modules used by Benny’s Hub when installed under `/bennyshub/`. The Hub's voice preferences (voice, rate, pitch, volume and speech enabled state) and scanning settings remain authoritative. Standalone play uses local preferences instead. In the Hub, graphics default to **Use Hub setting**, with per-game High, Standard or Low overrides. High retains the full visual effects; Standard uses a lower pixel ratio and retains target/police outlines without bloom; Low uses the Hub's pixel budget, disables shadows and bypasses post-processing. Antialiasing changes that require a new WebGL context are reported by the Hub as taking full effect next launch. Standalone retains its existing High/Low control.

The game is independently available on GitHub Pages; inclusion in Benny’s Hub is a separate decision by its maintainers.

For Hub deployment, copy the game directory into `bennyshub/apps/games/SWITCHCAB/`, preserving `js/`, `assets/`, `vendor/` and the HTML entry point, then register the game through the Hub's normal process. Cross-origin browser storage cannot share settings with the Hub.

## Independent Switch Game Hub

The published game includes `hub.config.json` opting in to Switch Game Hub with profile saves, optional native keyboard mode and six achievements. Its `hubs.benny` flag is currently false; compatibility with Benny's modules does not imply a public listing there. When embedded by the same-origin [Switch Game Hub](https://southernadd-cmyk.github.io/switch/), it loads bundled MIT-licensed Narbe shared modules from `hub/` (copied from the Pipes integration; licence retained). The existing Benny-hosted path continues to load Benny's shared modules; standalone keeps local controls. The independent hub's scan and speech protocol uses the existing Narbe message names. The manifest flags declare catalogue intent, not permission to change Benny's catalogue.

## Run locally

No build step or external CDN is required. The engine (Three.js r128), loader, shaders, post-processing scripts, fonts and 3D models are bundled with the game. Serve the complete repository over HTTP so the 3D models can load, including on a local network without internet access:

```sh
python3 -m http.server 8000
```

Open http://localhost:8000 in a browser with WebGL support. GitHub Pages also works directly. This is offline-ready packaging for a local HTTP server or the Hub's offline library, not a standalone service-worker/PWA cache for launching GitHub Pages without connectivity. Device speech and optional Hub services depend on their own available voices and assets.

## Project details

Switch Cab uses HTML, CSS, JavaScript and Three.js. The source separates the scanning and speech system, city rendering, turn simulation, progression, settings and editor. Automated regression tests cover the input contract, speech waiting, navigation, practice, editor and gameplay. Before publishing, CI must pass real browser startup and navigation tests against the packaged website, plus an iframe integration test against a pinned revision of Benny's shared Hub modules. The deployed site receives a separate browser startup check. The longer gameplay/editor acceptance test is available on demand. The browser tests exercise keyboard-emulated switches and complement the completed developer-confirmed physical switch playthrough. iOS platform scanning, desktop Electron and complete public Hub playthroughs remain separate acceptance checks.

See [CREDITS.md](CREDITS.md) for model and library attribution and [LICENSE.txt](LICENSE.txt) for licensing.

## Feedback

If something prevents you from playing, please [open an issue](https://github.com/southernadd-cmyk/taxi/issues). If possible, include your device, browser, switch setup and the screen or action where the problem occurred.

### Individual hub profiles
Profile-aware hub launches keep each player's ride, cash, career earnings, paint collection, records, tutorial tips, junction checkpoint, custom cities and local game preferences separate. Existing standalone data is not copied or overwritten. Reset progress removes the selected player's ride and career progress, retaining that player's custom cities. Hub scan and speech preferences still use the shared managers.

### Hub native keyboard mode (WCAG-01c)

When launched by the same-origin Switch Game Hub with its explicit keyboard-mode session flag, the game uses ordinary Tab / Shift+Tab navigation and Enter / Space button activation instead of scanning. Driving waits for a choice; the moving Pause button can be reached directly. Settings and saved switch preferences are unchanged. Standalone and Benny-hosted switch controls retain their existing behaviour. This capability is advertised in the current Hub manifest; it is not a WCAG or AGI conformance claim.

## Licence

The [MIT licence](LICENSE) covers this game's own source code only. The 3D models (CC BY 4.0) and other third-party work keep their own licences: see [CREDITS.md](CREDITS.md).
