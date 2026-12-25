// Build the keyword landing pages from _content/pages/*.js.
//
// This site has no templating — every file carries its own head, style, header
// and footer. That is fine for three pages and a liability at seven: adding one
// page means editing the footer link row in every other file, and the FAQ has
// to be written twice (visible accordion + FAQPage schema), which is exactly
// how the schema on the older pages drifted out of sync with the copy.
//
// So: chrome and CSS live here and in _content/page-styles.css, each page's
// content lives in _content/pages/<slug>.js, and the FAQ is authored ONCE and
// rendered into both the accordion and the schema. Parity is structural.
//
//   node _tools/build-pages.js              # dry run
//   node _tools/build-pages.js --write
const fs = require("fs"), path = require("path");
const REPO = path.resolve(__dirname, "..");
const WRITE = process.argv.includes("--write");
const SITE = "https://bingocardgenerator.online";

const pages = fs.readdirSync(path.join(REPO, "_content/pages"))
  .filter((f) => f.endsWith(".js"))
  .map((f) => require(path.join(REPO, "_content/pages", f)));

const STYLES = fs.readFileSync(path.join(REPO, "_content/page-styles.css"), "utf8").trimEnd();
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Nav, grouped by what the pages actually are rather than the order they
// shipped in (2026-09-09 reorg — see NEXT.md). The menu shows the group
// labels; the footer flattens them back into one row, since the footer
// has never had a crowding problem. A new page is reachable everywhere the
// moment it's added to a group here, no hand edits elsewhere.
const NAV_GROUPS = [
  { label: null, links: [["/", "Generator"]] },
  { label: "Free Games", links: [
    ["/number-bingo-cards.html", "Number Bingo"],
    ["/alphabet-bingo.html", "Alphabet Bingo"],
    ["/icebreaker-bingo.html", "Icebreaker Bingo"],
  ] },
  { label: null, links: [["/music-bingo-generator.html", "Music Bingo"]] },
  { label: null, links: [["/blog/", "Blog"]] },
];
// Retired keyword pages, folded into the homepage on 2026-10-11 (see NEXT.md).
// GitHub Pages can't send a server 301, so each URL keeps a stub with a
// canonical plus an instant meta refresh, which Google treats as a permanent
// redirect. Keep the stubs: links and bookmarks to them still exist.
const REDIRECTS = {
  "custom-bingo-cards": "/",
  "bingo-card-maker": "/",
  "online-bingo-generator": "/",
  "bingo-board-generator": "/",
};
const LINKS = NAV_GROUPS.flatMap((g) => g.links);
const LEGAL = [["/terms.html", "Terms"], ["/privacy.html", "Privacy"], ["/refund.html", "Refund Policy"]];

// The "3 free load-and-go games" family. Each page cross-links the other two
// from the same spot, and the FAQ-drift problem sync-faq-schema.js exists to
// repair is exactly why this is one shared list instead of three hand-copied
// blocks: a page opts in with `games: true` and can't drift from the others.
const GAMES = [
  { slug: "number-bingo-cards", title: "Number Bingo", blurb: "Classic 1-75 cards with real column ranges, ready in one click." },
  { slug: "alphabet-bingo", title: "Alphabet Bingo", blurb: "A-Y letter cards for classrooms — every card shuffled differently." },
  { slug: "icebreaker-bingo", title: "Icebreaker Bingo", blurb: "25 host-paced prompts for a room of strangers, not a stale checklist." },
];

const gamesModule = (slug) => `
    <h2>3 Free Load-and-Go Games</h2>
    <p>Same idea, three starters: pick one and the generator opens with the squares already typed in. No account for any of them.</p>
    <div class="grid">
${GAMES.filter((g) => g.slug !== slug).map((g) => `      <a class="gcard" href="/${g.slug}.html">
        <h3>${g.title}</h3>
        <p>${g.blurb}</p>
      </a>`).join("\n")}
    </div>`;

// "Then make it yours" — the one non-upsell CTA every game page carries right
// after its starter. Same three features are free regardless of which game:
// color theme, a title, the card count, and the free-space toggle.
const YOURS = `
    <div class="tip">
      <p><strong>Then make it yours.</strong> Pick a color theme, add your event or venue name, set how many cards you need, and toggle the free space — all on the next screen, before anything prints.</p>
    </div>`;

const header = () => `<header>
  <a href="/" class="logo">BINGO<span>CARD</span>GENERATOR.ONLINE</a>
  <div class="nav-links">
    <a href="/">Generator</a>
    <a href="/blog/">Blog</a>
    <a href="/" class="nav-cta">Start Creating</a>
    <button class="mtog" onclick="togNav()" aria-label="Menu" aria-expanded="false" aria-controls="mnav">☰</button>
  </div>
</header>
<div class="mnav" id="mnav">
${NAV_GROUPS.map((g) => {
    const links = g.links.map(([h, t]) => `  <a href="${h}">${t}</a>`).join("\n");
    const body = g.cols ? `  <div class="mnav-grid">\n${links}\n  </div>` : links;
    return (g.label ? `  <div class="mnav-h">${g.label}</div>\n` : "") + body;
  }).join("\n")}
  <div class="mnav-h">Legal</div>
${[["/terms.html", "Terms &amp; Conditions"], ["/privacy.html", "Privacy Policy"], ["/refund.html", "Refund Policy"]]
    .map(([h, t]) => `  <a href="${h}">${t}</a>`).join("\n")}
</div>`;

const footer = () => `<footer>
  <p>© 2026 BingoCardGenerator.Online · New Brunswick, Canada</p>
  <p style="margin-top:8px">Made by <a href="https://www.fatcityentertainment.com/">Fat City Entertainment</a> — music bingo &amp; trivia games tested on live audiences.</p>
  <p style="margin-top:8px">
${LINKS.concat(LEGAL).map(([h, t]) => `    <a href="${h}">${t}</a>`).join("\n")}
  </p>
  <!-- fce:family -->
  ${fs.readFileSync(path.join(REPO, "_content/copy/family-row.html"), "utf8").trim()}
  <!-- /fce:family -->
</footer>`;

// One FAQ definition -> the visible accordion and the FAQPage schema.
const faqHtml = (faq) => faq.map((x) => `      <div class="faq-item" onclick="this.classList.toggle('open')">
        <button class="faq-q">${x.q} <span class="chev">▼</span></button>
        <div class="faq-a">${x.a}</div>
      </div>`).join("\n");

const stripTags = (s) => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

// A page may hand the generator more than a word list: `grid` sets the card
// size and `fill` the fill mode ("col"/"row", where a blank line starts a new
// block), both emitted as data attributes card-starter.js reads. `prefill` puts
// the list in the textarea so a page can ship a ready-made card. Pages that set
// none of these render exactly as before.
// A page whose starter ships a ready-made list (number bingo) wants its hero and
// closing buttons to hand that list over too, not just the small starter button.
// Opt in with starter.ctaHandoff; every other page renders plain links as before.
// `titleValue` pre-fills the title field (still editable) so a page with a ready
// list also hands over a real title — otherwise the field is empty and the
// generator's own preview falls back to its hardcoded "Music Bingo" default,
// which is wrong for every page that isn't music bingo.
// `freeOff` turns off the default centre free space, for a list sized to fill
// the grid exactly with nothing to spare (25 letters, 25 prompts) — otherwise
// the free space silently swallows one entry, and which one varies per card.
const gridAttrs = (p) => !p.starter ? "" :
  `${p.starter.grid ? ` data-gw="${p.starter.grid[0]}" data-gh="${p.starter.grid[1]}"` : ""}${p.starter.fill ? ` data-fm="${p.starter.fill}"` : ""}${p.starter.freeOff ? ` data-fo="off"` : ""}`;
const ctaData = (p) => (p.starter && p.starter.ctaHandoff) ? ` data-starter${gridAttrs(p)}` : "";

const starter = (p) => !p.starter ? "" : `
    <div class="starter">
      <h3>${p.starter.h}</h3>
      <p class="starter-lede">${p.starter.lede}</p>
      <label for="st-t">Game title <span style="text-transform:none;letter-spacing:0;font-weight:400">(optional)</span></label>
      <input type="text" id="st-t" maxlength="48" placeholder="${esc(p.starter.titlePlaceholder)}"${p.starter.titleValue ? ` value="${esc(p.starter.titleValue)}"` : ""}>
      <label for="st-w">Your squares — one per line</label>
      <textarea id="st-w" placeholder="${esc(p.starter.squaresPlaceholder)}">${esc(p.starter.prefill || "")}</textarea>
      <div class="starter-c" id="st-c">0 squares — need 25 more</div>
      <a class="starter-b" id="st-go" href="/"${gridAttrs(p)}>Open the Generator →</a>
      <p class="starter-n">${p.starter.note}</p>
    </div>`;

function jsonld(p) {
  const url = `${SITE}/${p.slug}.html`;
  const blocks = [
    {
      "@context": "https://schema.org", "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE + "/" },
        { "@type": "ListItem", position: 2, name: p.breadcrumb, item: url },
      ],
    },
    {
      "@context": "https://schema.org", "@type": "HowTo",
      name: p.howto.name,
      description: p.howto.description,
      step: p.howto.step.map((s) => ({ "@type": "HowToStep", name: s.name, text: s.text })),
    },
    {
      "@context": "https://schema.org", "@type": "FAQPage",
      mainEntity: p.faq.map((x) => ({
        "@type": "Question", name: stripTags(x.q),
        acceptedAnswer: { "@type": "Answer", text: stripTags(x.a) },
      })),
    },
    {
      // Matches the shape already on custom-bingo-cards.html and
      // music-bingo-generator.html. WebApplication stays homepage-only — the
      // tool runs at /, not here, and claiming otherwise would be a lie in
      // structured data.
      "@context": "https://schema.org", "@type": "Organization",
      "@id": "https://www.fatcityentertainment.com/#organization",
      name: "Fat City Entertainment",
      url: "https://www.fatcityentertainment.com/",
      logo: SITE + "/fce-logo.png",
      sameAs: [SITE, "https://www.fatcityentertainment.com/bingocardgenerator.html"],
    },
  ];
  return blocks.map((b) => `<script type="application/ld+json">\n${JSON.stringify(b, null, 2)}\n</script>`).join("\n\n");
}

function render(p) {
  const url = `${SITE}/${p.slug}.html`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-32x32.png" sizes="32x32" type="image/png">
<link rel="icon" href="/favicon-16x16.png" sizes="16x16" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="shortcut icon" href="/favicon.ico">
<script>try{document.documentElement.dataset.theme=localStorage.getItem('bcg_theme')||'light';}catch(e){}</script>
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.description)}">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${url}">
<meta property="og:title" content="${esc(p.title)}">
<meta property="og:description" content="${esc(p.ogDescription || p.description)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/${p.ogImage || "og-image.png"}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:site_name" content="BingoCardGenerator.Online">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${SITE}/${p.ogImage || "og-image.png"}">

<!-- GA4 + Google Ads -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-97J4XBSHBW"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-97J4XBSHBW',{page_title:'${p.breadcrumb.replace(/'/g, "\\'")}'});gtag('config', 'AW-18347447832');</script>

${jsonld(p)}

<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Outfit:wght@300;400;500;600;700&display=swap" rel="stylesheet">
<style>
${STYLES}
</style>
</head>
<body data-page="${p.slug}">

${header()}

<div class="wrap">

  <div class="hero">
    <div class="breadcrumb"><a href="/">Home</a> › ${p.breadcrumb}</div>
    <div class="eyebrow">${p.eyebrow}</div>
    <h1>${p.h1}</h1>
${p.play ? `    <div class="play-wrap" style="max-width:520px;margin:14px auto 22px">\n      <div class="play-card" data-notitle data-src="${p.play}"><p style="text-align:center;color:var(--mt);font-size:14px;padding:40px 0">Loading your card...</p></div>\n    </div>\n` : ""}    <p class="answer">${p.answer}</p>
    <div class="hero-cta">
      <a href="/" class="btn-primary"${ctaData(p)} onclick="gtag('event','pillar_cta_click',{placement:'hero',page:'${p.slug}'})">${p.heroCta}</a>
      <span class="cta-sub">Free to start · no login · print or play online</span>
    </div>
    <div class="services">
${p.chips.map((c) => `      <span class="svc">${c}</span>`).join("\n")}
    </div>
  </div>

  <div class="body">
${p.body.trimEnd()}
${starter(p)}
${p.games ? `${YOURS}\n${gamesModule(p.slug)}` : ""}

    <!-- FAQ -->
    <div class="faq-section">
      <h2>${p.faqHeading}</h2>

${faqHtml(p.faq)}
    </div>

    <div class="closing-cta">
      <h3>${p.closing.h}</h3>
      <p>${p.closing.p}</p>
      <a href="/"${ctaData(p)} onclick="gtag('event','pillar_cta_click',{placement:'footer',page:'${p.slug}'})">${p.closing.cta}</a>
    </div>

  </div>
</div>

${footer()}
<script>
function togNav(){
  const n=document.getElementById('mnav'),b=document.querySelector('.mtog');
  const open=n.classList.toggle('open');
  b.setAttribute('aria-expanded',open?'true':'false');
  b.textContent=open?'✕':'☰';
}
</script>
<script src="/card-starter.js" defer></script>${p.play ? '\n<script src="/play-card.js" defer></script>' : ""}
</body>
</html>
`;
}

let changed = 0;
const built = [];
const touched = new Set(); // slugs whose HTML this run actually changes (drives sitemap lastmod)
for (const p of pages) {
  const file = path.join(REPO, p.slug + ".html");
  const out = render(p);
  const cur = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  built.push(p.slug);
  if (cur === out) continue;
  touched.add(p.slug);
  changed++;
  console.log(`${WRITE ? "wrote" : "would write"}: ${p.slug}.html  (${out.length} bytes${cur ? ", was " + cur.length : ", new"})`);
  if (WRITE) fs.writeFileSync(file, out);
}

for (const [slug, to] of Object.entries(REDIRECTS)) {
  const file = path.join(REPO, slug + ".html");
  const out = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Bingo Card Generator</title>
<link rel="canonical" href="${SITE}${to}">
<meta http-equiv="refresh" content="0; url=${to}">
<script>location.replace(${JSON.stringify(to)} + location.search + location.hash);</script>
</head>
<body>
<p>This page has moved to <a href="${to}">${SITE}${to}</a>.</p>
</body>
</html>
`;
  const cur = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  if (cur === out) continue;
  changed++;
  console.log(`${WRITE ? "wrote" : "would write"}: ${slug}.html  (redirect -> ${to})`);
  if (WRITE) fs.writeFileSync(file, out);
}

// Sitemap: the tool owns a marked block, the way the Fat City song library does.
// Fifty-plus hand-maintained <url> entries is where the hand-add rule stops making
// sense; four generated pages is already past it.
const smFile = path.join(REPO, "sitemap.xml");
let sm = fs.readFileSync(smFile, "utf8");
function sm0() { return fs.readFileSync(path.join(REPO, "sitemap.xml"), "utf8"); }
const today = new Date().toISOString().slice(0, 10);
// lastmod moves only for a page this run actually changes (4 Nov 2026). It used
// to stamp today on all of them on every --write, so a homepage-only commit
// re-dated three untouched game pages: the false freshness signal Google
// discounts, and it made every later dry run report "sitemap would change".
const prevMod = {};
for (const m of sm0().matchAll(/<loc>[^<]*\/([a-z0-9-]+)\.html<\/loc>\s*<lastmod>([0-9-]+)<\/lastmod>/g)) prevMod[m[1]] = m[2];
const block = "  <!-- bcg:pages -->\n" + pages.map((p) =>
  `  <url>\n    <loc>${SITE}/${p.slug}.html</loc>\n    <lastmod>${touched.has(p.slug) || !prevMod[p.slug] ? today : prevMod[p.slug]}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.9</priority>\n  </url>`
).join("\n") + "\n  <!-- /bcg:pages -->";
// drop any hand entry for a page the block now owns, then insert/replace the block
let smOut = sm;
for (const p of pages.concat(Object.keys(REDIRECTS).map((slug) => ({ slug })))) {
  smOut = smOut.replace(new RegExp(`  <url>\\s*<loc>${SITE}/${p.slug}\\.html</loc>[\\s\\S]*?</url>\\n`, "g"), "");
}
smOut = /<!-- bcg:pages -->/.test(smOut)
  ? smOut.replace(/  <!-- bcg:pages -->[\s\S]*?<!-- \/bcg:pages -->/, () => block)
  : smOut.replace("</urlset>", () => block + "\n</urlset>");
if (smOut !== sm) {
  changed++;
  console.log(`${WRITE ? "wrote" : "would write"}: sitemap.xml (${pages.length} page entries)`);
  if (WRITE) fs.writeFileSync(smFile, smOut);
}

console.log(`\npages: ${built.length} (${built.join(", ")})   changed: ${changed}`);
if (!WRITE && changed) console.log("(dry run — pass --write to apply)");
