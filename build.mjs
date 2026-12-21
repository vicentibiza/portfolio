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
// Versión de los estilos/scripts: cambia en cada publicación para que el navegador no use una copia antigua
const V = Date.now().toString(36);
// Tamaño de imagen leído de la cabecera del archivo (WebP, PNG, JPEG) para equilibrar las galerías
const dimCache = new Map();
function imageRatio(rel) {
  if (!rel || /^(https?:|data:)/.test(rel)) return 16 / 9;
  if (dimCache.has(rel)) return dimCache.get(rel);
  let r = 16 / 9;
  try {
    const b = fs.readFileSync(path.join(ROOT, rel));
    let w, h;
    if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") {
      const t = b.toString("ascii", 12, 16);
      if (t === "VP8X") { w = 1 + b.readUIntLE(24, 3); h = 1 + b.readUIntLE(27, 3); }
      else if (t === "VP8 ") { w = b.readUInt16LE(26) & 0x3fff; h = b.readUInt16LE(28) & 0x3fff; }
      else if (t === "VP8L") { const n = b.readUInt32LE(21); w = 1 + (n & 0x3fff); h = 1 + ((n >> 14) & 0x3fff); }
    } else if (b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG") { w = b.readUInt32BE(16); h = b.readUInt32BE(20); }
    else if (b[0] === 0xff && b[1] === 0xd8) {
      let i = 2;
      while (i < b.length) {
        const m = b[i + 1], len = b.readUInt16BE(i + 2);
        if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) { h = b.readUInt16BE(i + 5); w = b.readUInt16BE(i + 7); break; }
        i += 2 + len;
      }
    }
    if (w && h) r = w / h;
  } catch {}
  dimCache.set(rel, r);
  return r;
}

// Reparte las imágenes en columnas para que todas terminen a la misma altura (sin recortar ninguna)
function balance(items, n) {
  const hs = items.map((it) => 1 / it.ratio);
  const cols = Array.from({ length: n }, () => []);
  const sum = (c) => c.reduce((a, i) => a + hs[i], 0);
  [...hs.keys()].sort((a, b) => hs[b] - hs[a]).forEach((i) => cols.reduce((m, c) => (sum(c) < sum(m) ? c : m)).push(i));
  const spread = () => { const t = cols.map(sum); return Math.max(...t) - Math.min(...t); };
  for (let improved = true, guard = 0; improved && guard < 500; guard++) {
    improved = false;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      if (a === b) continue;
      for (const i of [...cols[a]]) {
        const before = spread();
        cols[a].splice(cols[a].indexOf(i), 1); cols[b].push(i);
        if (spread() < before - 1e-9) { improved = true; continue; }
        cols[b].pop(); cols[a].push(i);
        for (const j of [...cols[b]]) {
          cols[a].splice(cols[a].indexOf(i), 1, j); cols[b].splice(cols[b].indexOf(j), 1, i);
          if (spread() < before - 1e-9) { improved = true; break; }
          cols[b].splice(cols[b].indexOf(i), 1, j); cols[a].splice(cols[a].indexOf(j), 1, i);
        }
      }
    }
  }
  const totals = cols.map(sum);
  const even = (Math.max(...totals) - Math.min(...totals)) / Math.max(...totals) < 0.12;
  return { cols: cols.map((c) => c.sort((x, y) => x - y).map((i) => items[i])), even };
}

function galleryHTML(items, nIn, L, cls = "") {
  let n = nIn;
  // items: [{src, caption, alt}]
  const its = items.map((it) => ({ ...it, ratio: imageRatio(it.src) }));
  const fig = (it) => `<figure><img src="${esc(asset(it.src, L))}" alt="${esc(it.alt || it.caption || "")}" loading="lazy" data-lb style="aspect-ratio:${it.ratio.toFixed(4)}">${it.caption ? `<figcaption>${esc(it.caption)}</figcaption>` : ""}</figure>`;
  if (Array.isArray(n) && its.every((it) => Math.abs(it.ratio - its[0].ratio) / its[0].ratio < 0.03)) n = n[0];
  const same = its.every((it) => Math.abs(it.ratio - its[0].ratio) / its[0].ratio < 0.03);
  if (same) {
    // Todas iguales: rejilla; si sobra una, la primera ocupa todo el ancho
    const lead = its.length % n !== 0 && n === 2;
    return `<div class="grid-gal cols-${n}${lead ? " lead" : ""} ${cls}">${its.map(fig).join("")}</div>`;
  }
  // n puede ser una lista de opciones de columnas: se elige la que deja los finales más igualados
  const opts = (Array.isArray(n) ? n : [n]).map((k) => ({ k, ...balance(its, k) }));
  const score = (o) => { const t = o.cols.map((c) => c.reduce((a, it) => a + 1 / it.ratio, 0)); return (Math.max(...t) - Math.min(...t)) / Math.max(...t); };
  const pick = opts.find((o) => score(o) < 0.03) || opts.reduce((m, o) => (score(o) < score(m) ? o : m));
  const { cols, even } = pick; n = pick.k;
  return `<div class="masonry cols-${n}${even ? " even" : ""} ${cls}">${cols.map((c) => `<div class="mcol">${c.map(fig).join("")}</div>`).join("")}</div>`;
}

function brandsStrip(L, label = true) {
  const list = (site.brands || []).map((b) => (typeof b === "string" ? { name: b } : b));
  if (!list.length) return "";
  const items = list
    .map((b) => `<li>${b.logo ? `<img${b.mono === false ? ' class="keep"' : ""} src="${esc(asset(b.logo, L))}" alt="${esc(b.name)}" style="aspect-ratio:${(b.logo.endsWith(".svg") ? imageRatioSvg(b.logo) : imageRatio(b.logo)).toFixed(3)}">` : `<span>${esc(b.name)}</span>`}</li>`)
    .join("");
  return `<div class="marquee" aria-label="Brands and collaborations">${label ? `<p class="marquee-label">Brands & collaborations</p>` : ""}<div class="marquee-track"><ul>${items}</ul><ul aria-hidden="true">${items}</ul></div></div>`;
}
function imageRatioSvg(rel) {
  try {
    const s = fs.readFileSync(path.join(ROOT, rel), "utf8");
    const m = s.match(/viewBox="([\d.\-]+)[ ,]+([\d.\-]+)[ ,]+([\d.\-]+)[ ,]+([\d.\-]+)"/);
    if (m) return +m[3] / +m[4];
  } catch {}
  return 2;
}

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
function layout({ depth, title, description, image, active, body, canonical, noindex = false }) {
  const L = makeLink(depth);
  const fullTitle = title ? `${title} · ${site.name}` : `${site.name} · ${site.role}`;
  const desc = description || site.intro;
  const ogRel = image || (fs.existsSync(path.join(ROOT, "images/og/home.jpg")) ? "images/og/home.jpg" : site.ogImage);
  const og = /^https?:/.test(ogRel) ? ogRel : site.url ? site.url.replace(/\/$/, "") + "/" + ogRel : ogRel;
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
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(fullTitle)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(og)}">
<meta name="theme-color" content="#141414">
${noindex ? '<meta name="robots" content="noindex">' : ""}
<link rel="icon" href="${L("assets/favicon.svg")}" type="image/svg+xml">
<link rel="icon" href="${L("assets/favicon-32.png")}" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="${L("assets/apple-touch-icon.png")}">
<link rel="manifest" href="${L("site.webmanifest")}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:ital,wght@0,400..700;1,400..700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${L("assets/styles.css")}?v=${V}">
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
<button class="to-top" aria-label="Back to top" hidden>↑</button>
<div class="lightbox" hidden><button class="lb-close" aria-label="Close">Close</button><button class="lb-prev" aria-label="Previous">‹</button><img alt=""><button class="lb-next" aria-label="Next">›</button></div>
<script src="${L("assets/main.js")}?v=${V}" defer></script>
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
    <div class="card-img"><img src="${esc(asset(p.cover, L))}" alt="${esc(p.title)}" loading="lazy"></div>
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
    : `<div class="frames">${featured
        .slice(0, 3)
        .map((p) => `<a class="frame" href="${L(`work/${p.slug}/`)}"><img src="${esc(asset(p.cover, L))}" alt="${esc(p.title)}"><span>${esc(p.title)}</span></a>`)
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
${site.brands?.length ? `<section class="brands">${brandsStrip(L)}</section>` : ""}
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
    ? `<h2 class="gal-h">${esc(p.galleryTitle || "Selected frames")}</h2>${galleryHTML(p.gallery.map((g) => ({ ...g, alt: g.caption || p.title })), 2, L)}`
    : "";
  const igEmbed = (u) => {
    const m = String(u).match(/instagram\.com\/(p|reel|reels|tv)\/([\w-]+)/);
    if (m) return `https://www.instagram.com/${m[1] === "reels" ? "reel" : m[1]}/${m[2]}/embed`;
    const t = String(u).match(/tiktok\.com\/@[\w.]+\/video\/(\d+)/);
    if (t) return `https://www.tiktok.com/embed/v2/${t[1]}`;
    return null;
  };
  const social = p.social?.length
    ? `<h2 class="gal-h">${esc(p.socialTitle || "On social")}</h2>${p.socialIntro ? `<p class="note">${esc(p.socialIntro)}</p>` : ""}<div class="h-scroll"><button class="hs-btn hs-prev" aria-label="Previous posts">‹</button><div class="social-scroller">${p.social
        .map((s) => (typeof s === "string" ? { url: s } : s))
        .map((s) => { const e = igEmbed(s.url); return e ? `<div class="ig-card"><div class="ig-clip${s.likes === false ? " no-likes" : ""}"><iframe src="${esc(e)}" title="${esc(s.caption || "Instagram post")}" loading="lazy" allowfullscreen scrolling="no"></iframe></div><a class="ig-open" href="${esc(s.url)}" target="_blank" rel="noopener">Open on Instagram ↗</a></div>` : ""; })
        .join("")}</div><button class="hs-btn hs-next" aria-label="Next posts">›</button></div>`
    : "";
  const clips = p.clips?.length
    ? `<h2 class="gal-h">${esc(p.clipsTitle || "Social cuts")}</h2>${p.clipsIntro ? `<p class="note">${esc(p.clipsIntro)}</p>` : ""}<div class="clips">${p.clips
        .map((c) => `<figure>${c.type === "vimeo" ? `<div class="vclip"><iframe src="https://player.vimeo.com/video/${esc((c.src.match(/vimeo\.com\/(?:video\/)?(\d+)/) || [])[1] || c.src)}?dnt=1" title="${esc(c.caption || "Video")}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>` : `<video src="${esc(asset(c.src, L))}"${c.poster ? ` poster="${esc(asset(c.poster, L))}"` : ""} controls playsinline preload="metadata"></video>`}${c.caption ? `<figcaption>${esc(c.caption)}</figcaption>` : ""}</figure>`)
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
  ${social}
  <div class="story">${sections}</div>
  ${clips}
  ${process}
  ${gallery}
  ${credits}
  ${p.disclaimer ? `<p class="disclaimer"><strong>Project note.</strong> ${esc(p.disclaimer)}</p>` : ""}
</div></section>
${next && next.slug !== p.slug ? `<a class="next" href="${L(`work/${next.slug}/`)}"><span>Next project</span><strong>${esc(next.title)}</strong><img src="${esc(asset(next.cover, L))}" alt="" loading="lazy"></a>` : ""}`;
  return layout({ depth: 2, title: p.title, description: p.subtitle, image: fs.existsSync(path.join(ROOT, `images/og/${p.slug}.jpg`)) ? `images/og/${p.slug}.jpg` : p.cover, active: "work", body, canonical: `work/${p.slug}/` });
}

function photographyPage() {
  const body = `<section class="band page-head"><div class="wrap"><h1>Photography</h1><p class="lead">${esc(photo.intro)}</p>
<div class="filters">${photo.galleries.map((g) => `<a class="pill" href="#${esc(g.slug)}">${esc(g.title)}</a>`).join("")}</div></div></section>
${photo.galleries
  .map(
    (g) => `<section class="band tight" id="${esc(g.slug)}"><div class="wrap"><h2>${esc(g.title)}</h2>${galleryHTML(g.images.map((i) => ({ src: photo.imageBase + i + photo.imageSuffix, alt: `${g.title} photograph` })), g.columns || [3, 2], makeLink(1), "photos")}</div></section>`
  )
  .join("")}`;
  return layout({ depth: 1, title: "Photography", description: photo.intro, active: "photography", body, canonical: "photography/" });
}

function aboutPage() {
  const L = makeLink(1);
  const row = (title, html) => `<div class="about-row"><h2>${title}</h2><div>${html}</div></div>`;
  const tools = (site.tools || [])
    .map((g) => `<div class="tool-group"><h3>${esc(g.group)}</h3><ul class="tags">${g.items.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>`)
    .join("");
  const body = `<section class="band page-head"><div class="wrap about">
  <div>
    <h1>About</h1>
    ${site.about.map((t, i) => `<p${i === 0 ? ' class="lead"' : ""}>${esc(t)}</p>`).join("")}
    <div class="row-btns"><a class="btn" href="${L("work/")}">View work</a>${site.cv ? `<a class="btn ghost" href="${esc(site.cv.startsWith("http") ? site.cv : L(site.cv))}">Download CV</a>` : ""}</div>
  </div>
  <img src="${esc(asset(site.portrait, L))}" alt="Portrait of ${esc(site.name)}">
</div></section>
<section class="brands">${brandsStrip(L)}</section>
<section class="band"><div class="wrap about-rows">
  ${row("Capabilities", `<ul class="cap-list">${site.capabilities.map((c) => `<li><strong>${esc(c.title)}</strong><span>${esc(c.text)}</span></li>`).join("")}</ul>`)}
  ${tools ? row("Tools", `<div class="tools">${tools}</div>`) : ""}
  ${row("Languages", `<ul class="plain-list">${site.languages.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`)}
  ${row("Based in", `<p class="big-fact">${esc(site.location)}</p>`)}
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

function signaturePage() {
  const base = (site.url || "").replace(/\/$/, "");
  const mark = `${base}/assets/signature-mark.png`;
  const host = base.replace(/^https?:\/\//, "");
  const sig = `<table cellpadding="0" cellspacing="0" border="0" style="font-family:Arial,Helvetica,sans-serif;color:#141414;border-collapse:collapse">
<tr>
<td style="padding:0 14px 0 0;vertical-align:top"><a href="${base}" style="text-decoration:none"><img src="${mark}" width="56" height="56" alt="VI" style="display:block;border:0;border-radius:12px"></a></td>
<td style="padding:0 0 0 14px;border-left:2px solid #9B2C1F;vertical-align:top">
<div style="font-size:15px;font-weight:bold;line-height:20px;color:#141414">${esc(site.name)}</div>
<div style="font-size:13px;line-height:18px;color:#5b554f">${esc(site.role)}</div>
<div style="font-size:13px;line-height:20px;padding-top:6px"><a href="${base}" style="color:#9B2C1F;text-decoration:none;font-weight:bold">${esc(host)}</a> &nbsp;·&nbsp; <a href="mailto:${esc(site.email)}" style="color:#141414;text-decoration:none">${esc(site.email)}</a></div>
<div style="font-size:12px;line-height:18px;color:#8A8178"><a href="${esc(site.linkedin)}" style="color:#8A8178;text-decoration:none">LinkedIn</a> &nbsp;·&nbsp; <a href="${esc(site.instagram)}" style="color:#8A8178;text-decoration:none">Instagram</a> &nbsp;·&nbsp; ${esc(site.location.split(" · ")[0])}</div>
</td></tr></table>`;
  const body = `<section class="band page-head"><div class="wrap prose"><h1>Email signature</h1>
<p class="lead">Selecciona la firma de abajo (desde el icono hasta "Spain"), cópiala y pégala en Gmail → Configuración → Ver todos los ajustes → General → Firma.</p>
<div class="sig-box">${sig}</div>
<p class="note">Página privada: no aparece en el menú ni en buscadores.</p></div></section>`;
  return layout({ depth: 1, title: "Email signature", body, canonical: "signature/", noindex: true });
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
if (fs.existsSync(path.join(ROOT, "coprod"))) fs.cpSync(path.join(ROOT, "coprod"), path.join(OUT, "coprod"), { recursive: true });

write("index.html", home());
write("work/index.html", workIndex());
projects.forEach((p, i) => write(`work/${p.slug}/index.html`, projectPage(p, i)));
write("photography/index.html", photographyPage());
write("about/index.html", aboutPage());
write("contact/index.html", contactPage());
write("privacy/index.html", privacyPage());
write("404.html", notFound());
write("signature/index.html", signaturePage());
fs.copyFileSync(path.join(ROOT, "src/favicon.ico"), path.join(OUT, "favicon.ico"));
write("site.webmanifest", JSON.stringify({ name: site.name, short_name: "Vicent Ibiza", icons: [{ src: "assets/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "assets/icon-512.png", sizes: "512x512", type: "image/png" }], theme_color: "#141414", background_color: "#141414", display: "browser" }));

const base = (site.url || "").replace(/\/$/, "");
const urls = ["", "work/", "photography/", "about/", "contact/", ...projects.map((p) => `work/${p.slug}/`)];
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${base}/${u}</loc></url>`).join("\n")}\n</urlset>\n`);
write("robots.txt", `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n`);
write(".nojekyll", "");

console.log(`✔ ${projects.length} proyectos · web generada en _site/${LOCAL ? " (modo local)" : ""}`);
