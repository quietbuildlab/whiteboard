# whiteboard — Production Release Checklist
> Generated 2026-07-11 from the portfolio review. Portfolio summary: ~/projects/check-list.md

**Status**: prototype — a minimal single-canvas drawing whiteboard (pen, eraser, shapes, sticky notes, 6 colors, 3 widths, undo, clear) in one 524-line `src/Whiteboard.jsx`; drawing engine works but there's no persistence, export, or pan/zoom. Clean tree, remote `quiet-build/whiteboard`, and a working Cloudflare Pages deploy workflow already exist.

## Do yourself (human-only)
- [ ] **Decide scope first**: is this a shippable handykit.one tool, or a scratch experiment? Everything else follows from this.
- [ ] If shipping: choose the subdomain and set up the Pages project/secrets (the deploy workflow already exists to build on).

## Decisions needed
- Ship vs. park — the drawing engine is real but the feature set is thin (reload loses everything).
- If shipping, minimum bar: persistence + export are table stakes before it's a usable tool.

## Delegate to Claude (automatable)
- [ ] Add localStorage persistence so a reload doesn't wipe the canvas.
- [ ] Add PNG export / save.
- [ ] Write a real README (companion `.md` docs are currently boilerplate stubs).
- [ ] Set favicon + page title.
- [ ] Add a smoke test.

## Risks to keep in mind
- Low overall risk (no backend, no secrets, no user data).
- Scope ambiguity is the main issue — don't polish before deciding whether to ship.
- The auto-generated companion docs falsely imply more rigor than exists; don't trust them as a spec.
