# Roadmap

Where Pixel Studio is going, as bets: what we think is worth building next, why, and how we will know it worked.
[TODO.md](TODO.md) is the itemised list of open work; this page is the direction it serves. Reviewed 2026-11-28, at
`0.2.0-alpha.5`.

## Where we are

- **Packages.** `@pixel-studio/core` (engine, `pixel` CLI, example characters) and `@pixel-studio/runtime`
  (`<pixel-sprite>`, `<pixel-stage>`, `<pixel-actor>`) are on npm at `0.2.0-alpha.5`, released from signed tags and
  approved by hand with 2FA.
- **Engine.** Characters are JSON specs on figures (skeletons with motion models), rendered as pixel art at every
  size, with events, attachment points, a state machine, baked transitions, skins, holds and plug-ins.
- **Hand-drawn characters.** `pixel import` and the studio's import page turn Aseprite sheets, PNG grids and folders
  of frames into bundles that play like generated characters.
- **Site.** pixel-studio.sh has the landing page, guide, reference, blog, changelog and the studio tools.
- **Checks.** CI runs both packages' tests on Node 20 and 24, the packed packages from a fresh folder, the website
  build, and the runtime checks and guide pages in Chromium, Firefox and WebKit.

## Now: the next bets

### 1. A beta we can promise not to break

**Bet:** people build on Pixel Studio once the spec, the bundle format and the runtime's attributes and events stop
changing under them. Alpha has let us reshape the API freely; most of it has now settled.

- Remove the pre-0.2 event names (marked "legacy name, remove after 0.2.0-alpha" in `pixel-stage.js`).
- Ship a minified runtime beside the readable source: about 40% smaller (sprite 13.3 → 7.6 KB brotli).
- Reserve the sprite's box before the bundle loads, so there is no layout shift on fractional pixel ratios.
- Measure on Firefox, Safari and real phones, not only desktop Chromium
  ([performance.md](packages/pixel-studio/docs/performance.md)).
- Write down what "stable" covers: `pixel-sprite/1`, the spec fields, element attributes, events and the JS API.
  Anything outside the list may still change.

**Done when** `0.2.0-beta.1` is out with that list in the docs, and `latest` on npm follows it.

### 2. Production that doesn't depend on a laptop

**Bet:** releases are already one tag and two approvals; deploys should be as boring. Today the site goes live with a
local `wrangler deploy`.

- Cloudflare secrets for a deploy workflow, run on `main` after CI passes, keeping the "no project code with secrets"
  rule the release workflow follows.

**Done when** merging to `main` puts the site live, with no local `wrangler login` needed
([website/README.md](website/README.md)).

### 3. Hand-drawn characters, all the way

**Bet:** most people who want a character on their page already have art, or will draw it. Import now works; the
next step is making an imported character as capable as a generated one.

- Mark attachment points and the foot line on the import page by clicking on a frame, not only through Aseprite
  slices.
- "Try it on a stage": drop the imported character onto a small `<pixel-stage>` to see it walk, climb and react
  before downloading.
- A guide page for artists: how to draw and name a sheet so it imports cleanly (row names, holds, speeds).

**Done when** someone can go from an Aseprite file to a character walking on their own page without touching JSON.

## Next

### 4. Motion from references, not only from models

[docs/research/mesh2motion.md](docs/research/mesh2motion.md) found 326 CC0 animation clips whose human and fox
walks are nearly flat in side view.

- First, the reference-curve script: project a clip to 2D and compare its joint angles, stride and bob with our
  motion models, to tune the figure presets.
- Then `pixel import-motion` for one-off gestures the models can't make (wave, sit-down, emotes), when an agent asks
  for one.

### 5. A first visit that ends with a character on your page

- Open the studio from the landing page with the character already chosen, the preview first, and one next step.
- On the landing page, guided edits beyond skins (a colour picker that shows the spec change), an AI section from a
  real recorded session, and one composed scroll moment.

### 6. Telling people

- Short field notes for social posts, from the project's own history (the goose's head hold, the floor that kept
  sinking, a blink as one zero). There are twelve candidates, but none is written yet.
- A blog post on how the site, the studio and the posts were made with Claude Code.

## Later

### 7. Deeper interaction

The four remaining ideas from [docs/research/animation-tools-survey.md](docs/research/animation-tools-survey.md),
each worth it only when a page needs it:

- named hit areas (`head`, `body`) in the bundle;
- a runtime queue with priorities (idle < hover < click < forced);
- richer `follow` physics (gravity, wind, chains);
- pose parameters: one named value that drives several tracks.

### 8. Crowds

One canvas per sprite is fine up to about 100 sprites. Beyond that, an optional single-canvas stage
([docs/research/web-runtime-devices.md](docs/research/web-runtime-devices.md)).

### 9. Give the site's extras back to the template

The release banner and the footer stamp wrap astro-project-site's header and footer. A `banner` option and a footer
slot in astro-project-site would let other project sites use them without the wrapping.

## Still to do

The itemised list, kept in [TODO.md](TODO.md):

| Area | Open |
|---|---|
| Performance | reserve the box; minified runtime and legacy names *(release)*; measure Firefox, Safari and phones |
| Landing page | guided edits; the AI section; a scroll moment; re-take the examples posters |
| Studio | the entry view from the landing page; a favicon on the studio pages (they ask for `/favicon.ico`, which is a 404) |
| Release and site | deploys from CI; a shorter page title; the post on working with Claude |

## Not doing

These would make Pixel Studio a different tool. We have decided against them for now:

- Mesh deformation, weighted skinning, or evaluating skeletons at runtime. We bake frames, and the runtime stays a
  small player.
- Runtime crossfades between frames. Transitions are baked as clips instead.
- A scripting language inside bundles, or Rive-style binding of arbitrary properties. The state machine is
  declarative on purpose.
- Reading FBX directly. Convert it offline to glTF.
- Dependencies in the packages. The engine and runtime stay zero-dependency, and tools live outside them (the
  website, Playwright for browser checks).

## Open questions

- **When to call it beta.** After bet 1, or once someone outside the project has built on it?
- **Where `latest` points during alphas.** It follows each alpha today; at beta it could stay on the last beta.
- **Template work.** Should bet 9 come before other astro-project-site sites need a banner, or when they do?
