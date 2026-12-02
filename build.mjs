// Generador de la web. Sin dependencias: solo necesita Node 18+.
// Uso:  node build.mjs          -> genera la web en _site/ (para publicar)
//       node build.mjs --local  -> igual, pero con enlaces que funcionan abriendo los archivos en el ordenador
import fs from "node:fs";
import path from "node:path";

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(ROOT, "_site");
const LOCAL = process.argv.includes("--local");

const readJSON = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
const site = readJSON("content/site.json");
const photo = readJSON("content/photography.json");
const projects = fs
  .readdirSync(path.join(ROOT, "content/projects"))
  .filter((f) => f.endsWith(".json") && !f.startsWith("_"))
  .map((f) => readJSON(`content/projects/${f}`))
  .filter((p) => !p.draft)
  .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));

// ---------- utilidades ----------
const esc = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const year = new Date().getFullYear();
// Rutas de imagen: URLs externas se dejan igual; las locales (images/...) se hacen relativas a cada página
const asset = (u, L) => (!u || /^(https?:|data:)/.test(u) ? u || "" : L(u));
const TAGS = { film: "Film", genai: "Generative AI", social: "Social & brand content", photo: "Photography" };

// Enlaces relativos para que funcione en cualquier dominio o subcarpeta (GitHub Pages incluido)
const makeLink = (depth) => (p = "") => {
  const prefix = depth ? "../".repeat(depth) : "./";
  if (p === "") return prefix + (LOCAL ? "index.html" : "");
  if (p.endsWith("/")) return prefix + p + (LOCAL ? "index.html" : "");
  return prefix + p;
};

function videoEmbed(v, { autoplay = false, L = (x) => x } = {}) {
  if (!v || !v.src) return "";
  if (v.type === "youtube") {
    const id = v.src.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/)?.[1] || v.src;
    const q = autoplay ? "?autoplay=1&mute=1&loop=1&playlist=" + id + "&controls=0" : "?rel=0";
    return `<div class="embed"><iframe src="https://www.youtube-nocookie.com/embed/${esc(id)}${q}" title="Video" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>`;
  }
  if (v.type === "vimeo") {
    const id = v.src.match(/vimeo\.com\/(?:video\/)?(\d+)/)?.[1] || v.src;
    const q = autoplay ? "?background=1" : "?dnt=1";
    return `<div class="embed"><iframe src="https://player.vimeo.com/video/${esc(id)}${q}" title="Video" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>`;
  }
  const poster = v.poster ? ` poster="${esc(asset(v.poster, L))}"` : "";
  const src = asset(v.src, L);
  return autoplay
    ? `<video class="vid" src="${esc(src)}"${poster} autoplay muted loop playsinline></video>`
    : `<video class="vid" src="${esc(src)}"${poster} controls playsinline preload="metadata"></video>`;
}

// ---------- plantilla común ----------
function layout({ depth, title, description, image, active, body, canonical }) {
  const L = makeLink(depth);
  const fullTitle = title ? `${title} · ${site.name}` : `${site.name} · ${site.role}`;
  const desc = description || site.intro;
  const og = /^https?:/.test(image || "") ? image : image && site.url ? site.url.replace(/\/$/, "") + "/" + image : site.ogImage;
  const nav = [
    ["work/", "Work", "work"],
    ["photography/", "Photography", "photography"],
    ["about/", "About", "about"],
    ["contact/", "Contact", "contact"],
  ]
    .map(([href, label, key]) => `<a href="${L(href)}"${active === key ? ' aria-current="page"' : ""}>${label}</a>`)
    .join("");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(og)}">
${site.url ? `<meta property="og:url" content="${esc(site.url.replace(/\/$/, "") + "/" + (canonical || ""))}">` : ""}
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${L("assets/favicon.svg")}" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:ital,wght@0,400..700;1,400..700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${L("assets/styles.css")}">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <a class="logo" href="${L("")}">Vicent Ibiza</a>
  <button class="menu-btn" aria-expanded="false" aria-controls="nav">Menu</button>
  <nav id="nav">${nav}</nav>
</header>
<main id="main">
${body}
</main>
${contactBand(L)}
<footer class="foot">
  <span>© ${year} ${esc(site.name)}</span>
  <span class="foot-links"><a href="${esc(site.instagram)}" rel="noopener">Instagram</a><a href="${esc(site.linkedin)}" rel="noopener">LinkedIn</a><a href="mailto:${esc(site.email)}">Email</a><a href="${L("privacy/")}">Privacy</a></span>
</footer>
<div class="lightbox" hidden><button class="lb-close" aria-label="Close">Close</button><button class="lb-prev" aria-label="Previous">‹</button><img alt=""><button class="lb-next" aria-label="Next">›</button></div>
<script src="${L("assets/main.js")}" defer></script>
</body>
</html>`;
}

function contactBand(L) {
  return `<section class="band ink contact-band" aria-labelledby="cta-h">
  <div class="wrap">
    <p class="kicker">Let's talk</p>
    <h2 id="cta-h">Have a project in mind?</h2>
    <p class="lead">Let's create something worth remembering.</p>
    <a class="big-mail" href="mailto:${esc(site.email)}">${esc(site.email)}</a>
    <div class="row-btns">
      <a class="btn light" href="${esc(site.linkedin)}" rel="noopener">LinkedIn</a>
      <a class="btn ghost-light" href="${esc(site.instagram)}" rel="noopener">Instagram</a>
      ${site.cv ? `<a class="btn ghost-light" href="${esc(site.cv.startsWith("http") ? site.cv : L(site.cv))}">Download CV</a>` : ""}
    </div>
  </div>
</section>`;
}

function card(p, L, big = false) {
  return `<article class="card${big ? " big" : ""}" data-tags="${esc((p.tags || []).join(" "))}">
  <a href="${L(`work/${p.slug}/`)}">
    <div class="card-img"><img src="${esc(asset(p.cover, L))}" alt="${esc(p.title)}" loading="lazy">${p.label ? `<span class="chip">${esc(p.label)}</span>` : ""}</div>
    <div class="card-meta">
      <p class="card-brand">${esc(p.brand)} <span>· ${esc(p.format)}</span></p>
      <h3>${esc(p.title)}</h3>
      <p class="card-role">${esc(p.role)}</p>
      ${p.metric ? `<p class="card-metric">${esc(p.metric)}</p>` : ""}
    </div>
  </a>
</article>`;
}

// ---------- páginas ----------
function home() {
  const L = makeLink(0);
  const featured = projects.filter((p) => p.featured);
  const sr = site.showreel || {};
  const heroMedia = sr.src
    ? `<div class="reel">${videoEmbed(sr, { autoplay: true, L })}</div>`
    : `<div class="frames" aria-hidden="true">${featured
        .slice(0, 3)
        .map((p) => `<figure><img src="${esc(asset(p.cover, L))}" alt=""><figcaption>${esc(p.title)}</figcaption></figure>`)
        .join("")}</div>`;
  const caps = (site.capabilities || [])
    .map((c) => {
      const p = projects.find((x) => x.slug === c.proof);
      return `<div class="cap"><h3>${esc(c.title)}</h3><p>${esc(c.text)}</p>${p ? `<a class="arrow" href="${L(`work/${p.slug}/`)}">See ${esc(p.title)}</a>` : ""}</div>`;
    })
    .join("");
  const strip = photo.galleries
    .flatMap((g) => g.images.slice(0, 3))
    .map((i) => `<img src="${esc(asset(photo.imageBase + i + photo.imageSuffix, L))}" alt="" loading="lazy">`)
    .join("");
  const body = `
<section class="hero ink">
  <div class="hero-text">
    <p class="kicker">${esc(site.location)}</p>
    <h1>${esc(site.role)}</h1>
    <p class="lead">${esc(site.tagline)} ${esc(site.intro)}</p>
    <div class="row-btns"><a class="btn light" href="${L("work/")}">View work</a><a class="btn ghost-light" href="${L("contact/")}">Contact</a></div>
  </div>
  ${heroMedia}
</section>
${site.brands?.length ? `<section class="brands" aria-label="Brands and collaborations"><p>Brands & collaborations</p><ul>${site.brands.map((b) => (typeof b === "string" ? { name: b } : b)).map((b) => `<li>${b.logo ? `<img${b.mono === false ? ' class="keep"' : b.invert ? ' class="inv"' : ""} src="${esc(asset(b.logo, L))}" alt="${esc(b.name)}" loading="lazy">` : esc(b.name)}</li>`).join("")}</ul></section>` : ""}
<section class="band" aria-labelledby="work-h">
  <div class="wrap">
    <div class="head-row"><h2 id="work-h">Selected work</h2><a class="arrow" href="${L("work/")}">All work</a></div>
    <div class="grid${(featured.length - 1) % 3 === 0 ? " three" : ""}">${featured.map((p, i) => card(p, L, i === 0)).join("")}</div>
  </div>
</section>
<section class="band sand" aria-labelledby="cap-h">
  <div class="wrap">
    <h2 id="cap-h">What I do</h2>
    <div class="caps">${caps}</div>
  </div>
</section>
<section class="band" aria-labelledby="about-h">
  <div class="wrap about-teaser">
    <img src="${esc(asset(site.portrait, L))}" alt="Portrait of ${esc(site.name)}" loading="lazy">
    <div>
      <h2 id="about-h">About</h2>
      <p class="lead">${esc(site.about[0])}</p>
      <p>${esc(site.about[2] || "")}</p>
      <a class="arrow" href="${L("about/")}">More about me</a>
    </div>
  </div>
</section>
<section class="band" aria-labelledby="ph-h">
  <div class="wrap"><div class="head-row"><h2 id="ph-h">Photography</h2><a class="arrow" href="${L("photography/")}">Travel & live music</a></div></div>
  <div class="photo-strip">${strip}</div>
</section>`;
  return layout({ depth: 0, body, active: "home", canonical: "" });
}

function workIndex() {
  const L = makeLink(1);
  const used = [...new Set(projects.flatMap((p) => p.tags || []))];
  const filters = `<div class="filters" role="group" aria-label="Filter work"><button aria-pressed="true" data-f="all">All</button>${used
    .map((t) => `<button aria-pressed="false" data-f="${esc(t)}">${esc(TAGS[t] || t)}</button>`)
    .join("")}</div>`;
  const body = `<section class="band page-head"><div class="wrap"><h1>Work</h1><p class="lead">Brand films, campaigns, social content and generative AI productions.</p>${filters}</div></section>
<section class="band tight"><div class="wrap"><div class="grid">${projects.map((p) => card(p, L)).join("")}</div></div></section>`;
  return layout({ depth: 1, title: "Work", body, active: "work", canonical: "work/" });
}

function projectPage(p, i) {
  const L = makeLink(2);
  const next = projects[(i + 1) % projects.length];
  const meta = [
    ["Client", p.brand],
    ["Sector", p.sector],
    ["Role", p.role],
    ["Format", p.format],
    ["Year", p.year],
  ]
    .filter(([, v]) => v)
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`)
    .join("");
  const videos = (p.videos || [])
    .map((v) => `<figure class="video-fig">${videoEmbed(v, { L })}${v.caption ? `<figcaption>${esc(v.caption)}</figcaption>` : ""}</figure>`)
    .join("");
  const results = p.results?.length
    ? `<div class="results">${p.results.map((r) => `<div><strong>${esc(r.value)}</strong><span>${esc(r.label)}</span></div>`).join("")}</div>${p.resultsNote ? `<p class="note">${esc(p.resultsNote)}</p>` : ""}`
    : "";
  const charts = p.charts?.length
    ? `<div class="charts">${p.charts.map((c) => `<figure><img src="${esc(asset(c.src, L))}" alt="${esc(c.caption || "Results chart")}" loading="lazy" data-lb>${c.caption ? `<figcaption>${esc(c.caption)}</figcaption>` : ""}</figure>`).join("")}</div>`
    : "";
  const sections = (p.sections || [])
    .map((s) => `<div class="story-row"><h2>${esc(s.heading)}</h2><div>${s.body.map((t) => `<p>${esc(t)}</p>`).join("")}</div></div>`)
    .join("");
  const procRows = Array.isArray(p.process) ? p.process : p.process?.images?.length ? [p.process] : [];
  const process = procRows.length
    ? `<h2 class="gal-h">From reference to frame</h2>${procRows
        .map((r) => `<figure class="process"><div class="n${r.images.length}">${r.images.map((src) => `<img src="${esc(asset(src, L))}" alt="" loading="lazy" data-lb>`).join("")}</div>${r.caption ? `<figcaption>${esc(r.caption)}</figcaption>` : ""}</figure>`)
        .join("")}`
    : "";
  const gallery = p.gallery?.length
    ? `<h2 class="gal-h">Selected frames</h2><div class="gallery">${p.gallery
        .map((g) => `<figure><img src="${esc(asset(g.src, L))}" alt="${esc(g.caption || p.title)}" loading="lazy" data-lb>${g.caption ? `<figcaption>${esc(g.caption)}</figcaption>` : ""}</figure>`)
        .join("")}</div>`
    : "";
  const credits = p.credits?.length
    ? `<dl class="credits">${p.credits.map((c) => `<div><dt>${esc(c.role)}</dt><dd>${esc(c.name)}</dd></div>`).join("")}</dl>`
    : "";
  const body = `
<section class="case-hero ink">
  <div class="wrap">
    <a class="back" href="${L("work/")}">All work</a>
    ${p.label ? `<p class="kicker">${esc(p.label)}</p>` : ""}
    <h1>${esc(p.title)}</h1>
    <p class="lead">${esc(p.subtitle)}</p>
    <dl class="meta">${meta}</dl>
  </div>
  <div class="case-cover">${videos ? "" : `<img src="${esc(asset(p.cover, L))}" alt="${esc(p.title)}">`}</div>
</section>
${videos ? `<section class="band ink tight"><div class="wrap videos${p.videos.length === 2 ? " two" : ""}">${videos}</div></section>` : ""}
<section class="band"><div class="wrap">
  ${results}
  ${charts}
  <div class="story">${sections}</div>
  ${process}
  ${gallery}
  ${credits}
  ${p.disclaimer ? `<p class="disclaimer"><strong>Project note.</strong> ${esc(p.disclaimer)}</p>` : ""}
</div></section>
${next && next.slug !== p.slug ? `<a class="next" href="${L(`work/${next.slug}/`)}"><span>Next project</span><strong>${esc(next.title)}</strong><img src="${esc(asset(next.cover, L))}" alt="" loading="lazy"></a>` : ""}`;
  return layout({ depth: 2, title: p.title, description: p.subtitle, image: p.cover, active: "work", body, canonical: `work/${p.slug}/` });
}

function photographyPage() {
  const body = `<section class="band page-head"><div class="wrap"><h1>Photography</h1><p class="lead">${esc(photo.intro)}</p>
<div class="filters">${photo.galleries.map((g) => `<a class="pill" href="#${esc(g.slug)}">${esc(g.title)}</a>`).join("")}</div></div></section>
${photo.galleries
  .map(
    (g) => `<section class="band tight" id="${esc(g.slug)}"><div class="wrap"><h2>${esc(g.title)}</h2><div class="gallery photos">${g.images
      .map((i) => `<figure><img src="${esc(asset(photo.imageBase + i + photo.imageSuffix, makeLink(1)))}" alt="${esc(g.title)} photograph" loading="lazy" data-lb></figure>`)
      .join("")}</div></div></section>`
  )
  .join("")}`;
  return layout({ depth: 1, title: "Photography", description: photo.intro, active: "photography", body, canonical: "photography/" });
}

function aboutPage() {
  const L = makeLink(1);
  const body = `<section class="band page-head"><div class="wrap about">
  <div>
    <h1>About</h1>
    ${site.about.map((t, i) => `<p${i === 0 ? ' class="lead"' : ""}>${esc(t)}</p>`).join("")}
    <div class="facts">
      <div><h3>Based in</h3><p>${esc(site.location)}</p></div>
      <div><h3>Languages</h3><p>${site.languages.map(esc).join(" · ")}</p></div>
      <div><h3>Capabilities</h3><p>${site.capabilities.map((c) => esc(c.title)).join(" · ")}</p></div>
      ${site.brands?.length ? `<div><h3>Brands & collaborations</h3><p>${site.brands.map((b) => esc(b.name || b)).join(" · ")}</p></div>` : ""}
    </div>
    <div class="row-btns"><a class="btn" href="${L("work/")}">View work</a>${site.cv ? `<a class="btn ghost" href="${esc(site.cv.startsWith("http") ? site.cv : L(site.cv))}">Download CV</a>` : ""}</div>
  </div>
  <img src="${esc(asset(site.portrait, L))}" alt="Portrait of ${esc(site.name)}">
</div></section>`;
  return layout({ depth: 1, title: "About", active: "about", body, canonical: "about/" });
}

function contactPage() {
  const body = `<section class="band page-head"><div class="wrap"><h1>Contact</h1><p class="lead">Brand films, campaigns, content systems or a role on your team. Tell me what you're working on.</p>
<dl class="contact-list">
<div><dt>Email</dt><dd><a href="mailto:${esc(site.email)}">${esc(site.email)}</a></dd></div>
<div><dt>LinkedIn</dt><dd><a href="${esc(site.linkedin)}" rel="noopener">${esc(site.linkedin.replace(/^https?:\/\//, ""))}</a></dd></div>
<div><dt>Instagram</dt><dd><a href="${esc(site.instagram)}" rel="noopener">${esc(site.instagram.replace(/^https?:\/\//, ""))}</a></dd></div>
<div><dt>Based in</dt><dd>${esc(site.location)}</dd></div>
</dl></div></section>`;
  return layout({ depth: 1, title: "Contact", active: "contact", body, canonical: "contact/" });
}

function privacyPage() {
  const body = `<section class="band page-head"><div class="wrap prose"><h1>Privacy</h1>
<p>This website is a personal portfolio. It does not use cookies, analytics or contact forms, and it does not collect personal data.</p>
<p>Fonts are loaded from Google Fonts and some videos may be served by third-party platforms (such as YouTube or Vimeo), which may process technical data like your IP address under their own privacy policies.</p>
<p>If you email me, I'll use your message only to reply. Contact: <a href="mailto:${esc(site.email)}">${esc(site.email)}</a>.</p></div></section>`;
  return layout({ depth: 1, title: "Privacy", body, canonical: "privacy/" });
}

function notFound() {
  // 404 se sirve desde cualquier ruta: usa enlaces absolutos a la raíz del sitio publicado
  const body = `<section class="band page-head"><div class="wrap"><h1>Page not found</h1><p class="lead">That page doesn't exist. Head back to the portfolio.</p><a class="btn" href="${esc(site.url || "/")}">Back home</a></div></section>`;
  return layout({ depth: 0, title: "Not found", body });
}

// ---------- escritura ----------
function write(rel, html) {
  const file = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.cpSync(path.join(ROOT, "src"), path.join(OUT, "assets"), { recursive: true });
if (fs.existsSync(path.join(ROOT, "images"))) fs.cpSync(path.join(ROOT, "images"), path.join(OUT, "images"), { recursive: true });
if (fs.existsSync(path.join(ROOT, "media"))) fs.cpSync(path.join(ROOT, "media"), path.join(OUT, "media"), { recursive: true });
if (fs.existsSync(path.join(ROOT, "files"))) fs.cpSync(path.join(ROOT, "files"), path.join(OUT, "files"), { recursive: true });

write("index.html", home());
write("work/index.html", workIndex());
projects.forEach((p, i) => write(`work/${p.slug}/index.html`, projectPage(p, i)));
write("photography/index.html", photographyPage());
write("about/index.html", aboutPage());
write("contact/index.html", contactPage());
write("privacy/index.html", privacyPage());
write("404.html", notFound());

const base = (site.url || "").replace(/\/$/, "");
const urls = ["", "work/", "photography/", "about/", "contact/", ...projects.map((p) => `work/${p.slug}/`)];
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${base}/${u}</loc></url>`).join("\n")}\n</urlset>\n`);
write("robots.txt", `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`);
write(".nojekyll", "");

console.log(`✔ ${projects.length} proyectos · web generada en _site/${LOCAL ? " (modo local)" : ""}`);
