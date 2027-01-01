# bingocardgenerator.online

The next gen of bingo card making — built for music bingo, priced for printing costs.

Static site, no build step, no framework. GitHub Pages serves it; `CNAME` points
`bingocardgenerator.online` at it. The generator itself is a single
self-contained client-side app inside `index.html`.

## What lives where

| Path | What it is |
|---|---|
| `index.html` | **The whole product.** About 190KB: the generator app (inline JS), its CSS, the marketing page, and the pricing/FAQ. Source of truth for design tokens, JSON-LD shape, and the `bcg_autosave` contract. |
| `card-starter.js` | The handoff a landing page uses to send a visitor into the generator with their squares already typed. |
| `number-bingo-cards.html`, `alphabet-bingo.html`, `icebreaker-bingo.html` | **Generated — do not hand-edit.** Built by `_tools/build-pages.js` from `_content/pages/*.js`. (This table used to stop at four pages — it doesn't anymore; check `_content/pages/` rather than this list before assuming a page is hand-maintained.) |
| `custom-bingo-cards.html`, `bingo-card-maker.html`, `online-bingo-generator.html`, `bingo-board-generator.html` | **Generated redirect stubs** to `/` (`REDIRECTS` in `_tools/build-pages.js`). These keyword pages were folded into the homepage on 2026-10-11; see NEXT.md. Don't bring them back as standalone pages. |
| `music-bingo-generator.html` | Hand-maintained, predates the builder. |
| Number Bingo, Alphabet Bingo, Icebreaker Bingo | The "3 free load-and-go games" family (`GAMES` in `_tools/build-pages.js`) — each cross-links the other two via a shared `games: true` flag on its page config, right after the starter block. |
| `blog/` | Seven posts (three long-form guides, plus Thanksgiving, Christmas, office holiday party and New Year's Eve, added 2026-10-19). The posts' nav and footer are hand-maintained and still list Number Bingo only, not the whole free-games family. |
| `election-night-bingo.html` | **Generated**, but deliberately outside `GAMES`/`NAV_GROUPS`: a seasonal page whose card is played on a phone (`play-card.js`), evergreen since 2026-11-04 and reachable from the sitemap only. See its page config. |
| `play-card.js`, `play/<game>.json`, `play/<game>.html` | The play-on-your-phone engine (2026-10-26). A new game is a JSON file plus a `play` field on a page config; `play/<game>.html` is the noindex embed copy. |
| `images/` | Page images: `election-night-bingo-og.png` (link preview), and the retired Halloween Dabby mascot PNGs, kept for next October and referenced by nothing. |
| `games/g01-cf8po.html` | Pro game pack page, `noindex,nofollow`, linked from nothing on purpose. |
| Strategy docs (formerly `docs/`) | `brand-entity-plan.md` (architecture, hub-and-spoke, WS-C) and `monetization-strategy.md` (the north star). Moved on 2026-10-15 to the owner's private Google Drive folder "BingoCardGenerator – private docs", because this repo is public. Read both (Drive connector, or ask the owner) before a content decision. |
| `worker.js` | The Lemon Squeezy licence-verification Worker, deployed by pasting into the Cloudflare dashboard (so the repo copy is live only after a re-paste). Since 2026-11-04 it can restrict which licences unlock Pro: set `LS_STORE_ID` and/or `LS_PRODUCT_IDS` (comma-separated Generator pass product ids) as Worker variables. Unset, it behaves as before. |

## Tooling (`_tools/`)

Everything is dry-run by default; pass `--write` to apply. All are idempotent —
a second run is a no-op.

```sh
node _tools/build-pages.js --write        # rebuild the generated pages, redirect stubs + sitemap block
node _tools/sync-faq-schema.js --write    # FAQPage JSON-LD <- each page's visible FAQ
node _tools/test-playlist-import.js       # playlist importer vs real export samples (no --write; read-only)
```

**Editing a generated page:** change `_content/pages/<slug>.js`, re-run
`build-pages.js --write`. Editing the `.html` directly loses the change on the
next build.

**Editing shared chrome or CSS:** `_content/page-styles.css` and the constants at
the top of `_tools/build-pages.js`. Adding a page to the `LINKS` array puts it in
every generated page's footer and mobile nav at once — `index.html` and
`music-bingo-generator.html` still need it added by hand.

**The FAQ is authored once.** `_content/pages/*.js` holds a `faq` array, and the
builder renders it into both the visible accordion and the FAQPage schema. That
is deliberate: the older pages drifted apart — visible answers grew and the
schema didn't follow — and `sync-faq-schema.js` exists to repair the pages the
builder doesn't own.

## Three things that are easy to get wrong

**The grid is selectable, and two things depend on its shape.** `gridW`/`gridH`
default to 5×5; presets cover 3×3/4×4/5×5/6×6 and a custom panel allows 2–8 each
way, so non-square cards like 4×7 are valid. `requiredSquares()` is `gridW*gridH`
— the full cell count, *not* cells-minus-free-space, so a 5×5 still asks for 25
exactly as it always has and every page saying "minimum 25" stays true.
Two derived rules, both with UI that explains itself rather than failing silently:
a free space works at **any** size but can only be **centred** on an odd x odd grid
(`centerEligible()` / `freeCentered()`) — on an even grid it is placed randomly, a
different square on every card — and the **B-I-N-G-O header only renders at width
5** (`showBingoRow()`) because the word is five letters. In both cases the user's
stored preference is kept rather than overwritten: `freePos` stays `center` while
an even grid suspends it, so returning to an odd grid centres again.

`drawCardCanvas()` and `pdfDrawCard()` are deliberate mirrors of each other.
Change them together or the preview and the PDF drift apart.

**Retired theme keys must stay aliased.** `?card=` share links encode the theme
(`showCard()` reads `st.th`) and `bcg_autosave` stores it, so a key that once
shipped lives in the wild forever. Delete one and `THEMES[theme]` is `undefined`,
the renderer throws, and someone else's shared card shows "Invalid card link".
`THEME_ALIAS` maps the retired keys and `resolveTheme()` falls back to `eco`
rather than throwing — every read of a persisted theme key goes through it.
`midnight` is still in `THEMES` for exactly this reason even though its swatch
was removed from the picker.

**Branding is free to try (Jan 2027).** The logo and the two branding lines show in
the preview and print on free downloads under the demo watermark; the paid part is the
clean copy. `brandingActive()` is true when branding is switched on and has content.
Branding still prints on PDFs only, not on PNGs, ZIPs or share links. The free/Pro
claim appears in `index.html` (gate lines under both download buttons, the plans
intro, the FAQ and its schema) and **`terms.html`**, which is the document a customer
gets pointed at in a dispute.

**A customer with a stored pass never gets a surprise watermark (Jan 2027).**
`exportAuth()` returns true (clean), false (demo) or **null (make nothing)**, and every
caller must handle null. A failed check retries once, activates a key Lemon Squeezy
calls `inactive`, then stops and asks (`askPass()`). A wrong computer clock is tolerated
for up to 26 hours (`CLOCK_GRACE_MS`). Nothing in `worker.js` had to change.

## The autosave contract

`localStorage['bcg_autosave']` holds `{v:1, t:<title>, w:<newline-separated
squares>, gw:<grid width>, gh:<grid height>, fm:<fill mode>, cc:<5 custom
colours>, fsh:<Eco free-space shade>, sk:<1 = stack "Song – Artist" squares>,
…}`. Everything after `w` is optional with a safe default — `gw`/`gh` fall back
to 5, `fm` to `'simple'`, `cc` to the built-in custom palette, `fsh` to
`'medium'`, `sk` to off — so blobs written by any earlier version still restore.
`?card=` share links carry `fsh` and `sk` too.
On load, with no `?card=` param, `index.html` calls `applyState()`
on it and toasts the user. Any page can hand work to the generator by writing
that key and navigating to `/` — no forking required. `src:"starter"` marks a
landing-page handoff so the toast reads as a first arrival rather than a return.
