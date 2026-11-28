# To do

Open work on the website, the studio and the runtime, most valuable first within each group. When something here is
done, remove it in the same pull request. The direction this serves, and the bigger bets, are in
[ROADMAP.md](ROADMAP.md).

## Performance

Measured in [docs/performance.md](packages/pixel-studio/docs/performance.md); rerun with `scripts/bench/`.

Items marked *(release)* change the published packages, so they ship with the next Pixel Studio release.

- [ ] **Reserve the box.** The `:not(:defined)` rule leaves CLS 0.003, only on screens with a fractional device
      pixel ratio (1.75): the sprite is drawn at a whole number of device pixels and grows when the bundle loads. Keep
      the box at `size` and draw the canvas inside it, or know the size before the bundle loads (see performance.md).
- [ ] **Minified runtime.** Ship minified `pixel-sprite.js` and `pixel-stage.js` in `@pixel-studio/runtime`, beside
      the readable source: about 40% smaller (brotli 13.3 → 7.6 KB for the sprite, 38 → about 24 KB with the stage).
      Remove the pre-0.2 event names ("legacy name, remove after 0.2.0-alpha") at the same time. *(release)*
- [ ] **Measure more.** Firefox, Safari and real phones.

## Landing page

- [ ] **Guided edits in "Make it yours".** One change beyond skins, such as a colour picker that edits a material
      and shows the spec diff.
- [ ] **The AI section.** A real request → character → refinement → refined character, in the same scene, from a
      recorded studio session (not a mock-up).
- [ ] **A scroll moment.** One composed moment further down the page, e.g. a character on a feature card or divider
      as the reader scrolls.
- [ ] **Examples.** Re-take the figures poster mid-animation and zoomed in; label any concept example until it has a
      working demo.

## Studio

- [ ] **Entry view from the landing page.** Open with the character picked there, the preview as the main element,
      a few common actions and one next step (customise, create with Claude, export); the full spec and rendering
      controls one click away. Today only the playground link carries the choice (`?c=…&skin=…&anim=…`).
- [ ] **Favicon on the studio pages.** They have no icon link, so browsers ask for `/favicon.ico` (a 404 in the
      console); point them at the site's `favicon.svg`.

## Release and site

- [ ] **Deploys from CI.** Cloudflare secrets for the website workflow, so production no longer depends on a local
      `wrangler deploy`.
- [ ] **Page title.** A shorter title for the site.
- [ ] **A post on working with Claude.** How the site, the studio and the posts were made with Claude Code.
