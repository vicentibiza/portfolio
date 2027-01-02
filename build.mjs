// Generador de la web. Sin dependencias: solo necesita Node 18+.
// Uso:  node build.mjs          -> genera la web en _site/ (para publicar)
//       node build.mjs --local  -> igual, pero con enlaces que funcionan abriendo los archivos en el ordenador
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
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
const BASE = (site.url || "").replace(/\/$/, "");
// Cambia en cada publicación para que el navegador no use estilos antiguos
const V = Date.now().toString(36);
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const external = (u) => /^(https?:|data:)/.test(u);

// Tamaño de imagen leído de la cabecera del archivo (WebP, PNG, JPEG, SVG)
const dimCache = new Map();
function dims(rel) {
  if (!rel || external(rel)) return [1600, 900];
  if (dimCache.has(rel)) return dimCache.get(rel);
  let w, h;
  if (!exists(rel)) throw new Error(`Falta el archivo ${rel}`);
  const b = fs.readFileSync(path.join(ROOT, rel));
  if (rel.endsWith(".svg")) {
    const m = b.toString("utf8").match(/viewBox="[\d.\-]+[ ,]+[\d.\-]+[ ,]+([\d.]+)[ ,]+([\d.]+)"/);
    [w, h] = m ? [+m[1], +m[2]] : [200, 100];
  } else if (b.toString("ascii", 0, 4) === "RIFF") {
    const t = b.toString("ascii", 12, 16);
    if (t === "VP8X") { w = 1 + b.readUIntLE(24, 3); h = 1 + b.readUIntLE(27, 3); }
    else if (t === "VP8 ") { w = b.readUInt16LE(26) & 0x3fff; h = b.readUInt16LE(28) & 0x3fff; }
    else if (t === "VP8L") { const n = b.readUInt32LE(21); w = 1 + (n & 0x3fff); h = 1 + ((n >> 14) & 0x3fff); }
  } else if (b[0] === 0x89) { w = b.readUInt32BE(16); h = b.readUInt32BE(20); }
  else if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i < b.length; ) {
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) { h = b.readUInt16BE(i + 5); w = b.readUInt16BE(i + 7); break; }
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  const d = w && h ? [w, h] : [1600, 900];
  dimCache.set(rel, d);
  return d;
}
const ratio = (rel) => dims(rel)[0] / dims(rel)[1];

// Rutas: las externas se dejan igual; las locales se hacen relativas a cada página
const asset = (u, L) => (!u || external(u) ? u || "" : L(u));
const TAGS = { film: "Film", genai: "Generative AI", social: "Social & brand content", photo: "Photography" };
const makeLink = (depth) => (p = "") => {
  const prefix = depth === "abs" ? "/" : depth ? "../".repeat(depth) : "./";
  if (p === "") return prefix + (LOCAL ? "index.html" : "");
  if (p.endsWith("/")) return prefix + p + (LOCAL ? "index.html" : "");
  return prefix + p;
};

// Imagen con versión ligera para móvil (images/_sm, se crea con tools/small-images.py)
function img(src, L, { alt = "", sizes = "100vw", lazy = true, cls = "", defer = false } = {}) {
  const [w, h] = dims(src);
  const sm = src.replace(/^images\//, "images/_sm/");
  const set = !external(src) && exists(sm) ? `${L(sm)} 1000w, ${L(src)} ${w}w` : "";
  const d = defer ? "data-" : ""; // defer: la carga main.js después de lo importante
  return `<img ${d}src="${esc(asset(src, L))}"${set ? ` ${d}srcset="${esc(set)}" sizes="${sizes}"` : ""} width="${w}" height="${h}" alt="${esc(alt)}"${lazy && !defer ? ' loading="lazy"' : ""}${cls ? ` class="${cls}"` : ""}>`;
}

// Imagen viva de un trabajo: vídeo en bucle (loop) o fotogramas que se van cortando (stills)
// still: se ve la portada fija (poster); el vídeo se carga al pasar a principal o, en Work, al poner el ratón encima
function media(p, L, { sizes = "100vw", lazy = false, still = false, wide = false } = {}) {
  if (p.loop?.src) {
    const tall = !wide && p.loop.mobile, src = (u) => esc(asset(u, L)), on = 'media="(max-aspect-ratio:1/1)"', [w, h] = dims(p.loop.poster);
    return `<div class="med"${p.loop.focus ? ` style="--fx:${esc(p.loop.focus)}"` : ""}><picture>${tall?.poster ? `<source ${on} srcset="${src(tall.poster)}">` : ""}<img src="${src(p.loop.poster)}" width="${w}" height="${h}" alt=""${lazy ? ' loading="lazy"' : ""}></picture><video muted loop playsinline${still ? "" : " autoplay"} preload="${lazy || still ? "none" : "auto"}" aria-hidden="true" tabindex="-1">${tall?.src ? `<source ${on} src="${src(tall.src)}" type="video/mp4">` : ""}<source src="${src(p.loop.src)}" type="video/mp4"></video></div>`;
  }
  const list = p.stills?.length ? p.stills : [p.cover];
  return `<div class="med">${list.map((s, i) => img(s, L, { sizes, lazy, defer: i > 0, cls: `${i ? "" : "on"}${i % 2 ? "b" : ""}` })).join("")}</div>`;
}
// spec: el trabajo no fue un encargo de la marca, y se dice también en la portada
// from: texto propio en lugar de la marca (p. ej. "Selection test for Base360")
const credit = (p) => `${p.from || (p.spec ? "Spec film for " : "") + p.brand}. ${p.role}`;

// Reparte imágenes en filas de la misma altura sin recortar ninguna
function rows(items, target) {
  const r = items.map((it) => ratio(it.src)), n = items.length, best = [0], cut = [0];
  for (let j = 1; j <= n; j++) {
    best[j] = Infinity;
    for (let i = j - 1, s = 0; i >= 0; i--) {
      s += r[i];
      const c = best[i] + (s / target - target / s) ** 2;
      if (c < best[j]) { best[j] = c; cut[j] = i; }
    }
  }
  const out = [];
  for (let j = n; j > 0; j = cut[j]) out.unshift(items.slice(cut[j], j));
  return out;
}
function wall(items, L, { target = 3.6, cls = "" } = {}) {
  // En móvil las verticales van de dos en dos; si son impares, la última ocupa todo el ancho
  const tall = items.filter((it) => ratio(it.src) <= 1.2);
  const odd = tall.length % 2 ? tall.at(-1) : null;
  return `<div class="wall ${cls}">${rows(items, target)
    .map((row) => {
      const total = row.reduce((a, it) => a + ratio(it.src), 0);
      return `<div class="row">${row
        .map((it) => {
          const f = ratio(it.src);
          return `<figure style="--f:${f.toFixed(4)}"${f > 1.2 || it === odd ? ' class="l"' : ""}><a class="shot" href="${esc(asset(it.src, L))}" data-lb${it.caption || it.zoom ? ` data-cap="${esc(it.caption || it.zoom)}"` : ""}>${img(it.src, L, { alt: it.alt || it.caption || "", sizes: `(max-aspect-ratio:1/1) ${f > 1.2 || it === odd ? 100 : 50}vw, ${Math.round((f / total) * 100)}vw` })}</a>${it.caption ? `<figcaption>${esc(it.caption)}</figcaption>` : ""}</figure>`;
        })
        .join("")}</div>`;
    })
    .join("")}</div>`;
}
const photos = (names) => names.map((n) => ({ src: photo.imageBase + n + photo.imageSuffix, alt: photo.alt?.[n] || "Photograph by Vicent Ibiza", zoom: photo.captions?.[n] }));

const vimeoId = (u) => u.match(/vimeo\.com\/(?:video\/)?(\d+)/)?.[1] || u;
const youtubeId = (u) => u.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/)?.[1] || u;
// Botón que abre el film; el reproductor externo solo se carga al pulsarlo
function filmLink(v, i, L) {
  const [w, h] = v.type === "mp4" && v.poster && exists(v.poster) ? dims(v.poster) : [16, 9];
  const embed = v.type === "vimeo" ? `https://player.vimeo.com/video/${vimeoId(v.src)}?dnt=1&autoplay=1` : v.type === "youtube" ? `https://www.youtube-nocookie.com/embed/${youtubeId(v.src)}?rel=0&autoplay=1` : "";
  return `<a class="${i ? "lk" : "go"}" href="${esc(asset(v.src, L))}" data-film="${esc(embed || asset(v.src, L))}" data-kind="${embed ? "embed" : "file"}" style="--r:${(w / h).toFixed(4)}">${i ? esc(v.caption || "Second film") : `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2l10 6-10 6z"/></svg>Watch the film`}</a>`;
}

// Imagen con botón de play que abre el vídeo en grande
const playCard = (v, L, sizes = "310px") => `<a class="clip" href="${esc(asset(v.src, L))}" data-film="${esc(asset(v.src, L))}" data-kind="file" style="--r:${ratio(v.poster).toFixed(4)}${v.max ? `;--mw:${+v.max}px` : ""}" aria-label="Play ${esc(v.caption || "film")}">${img(v.poster, L, { sizes })}<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3l8 5-8 5z"/></svg></a>`;

// ---------- plantilla común ----------
function layout({ depth, title, description, image, active, body, canonical = "", noindex = false, cls = "", close = false, footer = true, jsonld }) {
  const L = makeLink(depth);
  const fullTitle = title ? `${title} · ${site.name}` : `${site.name} · ${site.role}`;
  const desc = description || site.intro;
  const og = `${BASE}/${image || "images/og/home.jpg"}`;
  const nav = [["work/", "Work", "work"], ["photography/", "Photos", "photography"], ["about/", "About", "about"], ["contact/", "Contact", "contact"]]
    .map(([href, label, key]) => `<a href="${L(href)}"${active === key ? ' aria-current="page"' : ""}>${label}</a>`)
    .join("");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(desc)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${esc(`${BASE}/${canonical}`)}">`}
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(og)}">
<meta property="og:url" content="${esc(`${BASE}/${canonical}`)}">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#14110e">
<link rel="icon" href="${L("assets/favicon.svg")}" type="image/svg+xml">
<link rel="icon" href="${L("assets/favicon-32.png")}" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="${L("assets/apple-touch-icon.png")}">
<link rel="manifest" href="${L("site.webmanifest")}">
<link rel="preload" href="${L("assets/fonts/hanken-grotesk.woff2")}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${L("assets/styles.css")}?v=${V}">
<link rel="expect" href="#end" blocking="render">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, "\\u003c")}</script>` : ""}
</head>
<body class="${cls}">
<a class="skip" href="#main">Skip to content</a>
<header class="bar${cls.includes("case") ? " cb" : ""}"><div><a class="me" href="${L("")}"${close ? " data-close" : ""}>${esc(site.name)}</a>${active === "home" ? `<p>${esc(site.shortRole)}<span>${esc(site.status || "")}</span></p>` : ""}</div><nav aria-label="Main">${nav}</nav></header>
<main id="main">
${body}
</main>
${footer ? `<footer class="foot"><p>© ${year} ${esc(site.name)}</p><div><a href="mailto:${esc(site.email)}">Email</a><a href="${esc(site.linkedin)}" rel="noopener">LinkedIn</a><a href="${esc(site.instagram)}" rel="noopener">Instagram</a><a href="${L("privacy/")}">Privacy</a></div></footer>` : ""}
<script src="${L("assets/main.js")}?v=${V}"></script>
<i id="end" hidden></i>
</body>
</html>`;
}
const contactLinks = (L) => `<div class="ct"><a class="mail" href="mailto:${esc(site.email)}">${esc(site.email)}</a><div><a class="lk" href="${esc(site.linkedin)}" rel="noopener">LinkedIn</a><a class="lk" href="${esc(site.instagram)}" rel="noopener">Instagram</a></div>${site.cv ? `<a class="go" href="${esc(asset(site.cv, L))}" download>Download CV</a>` : ""}${site.cvFr ? `<div><a class="lk" href="${esc(asset(site.cvFr, L))}" hreflang="fr" download>CV en français</a></div>` : ""}</div>`;
const person = { "@context": "https://schema.org", "@type": "Person", name: site.name, jobTitle: site.role, url: BASE + "/", email: `mailto:${site.email}`, image: `${BASE}/${site.portrait}`, sameAs: [site.linkedin, site.instagram] };

// ---------- páginas ----------
const photoTile = { slug: "photography", title: "Photography", brand: "Live music and travel", role: "", stills: photos(photo.tile || photo.home.slice(0, 5)).map((p) => p.src) };

function home() {
  const L = makeLink(0);
  // homeOrder (site.json): el orden en que pasan por el proyector; los demás destacados van detrás
  const at = (p) => { const i = (site.homeOrder || []).indexOf(p.slug); return i < 0 ? 99 : i; };
  const list = [...projects.filter((p) => p.featured).sort((x, y) => at(x) - at(y)), photoTile];
  const to = (p) => L(p === photoTile ? "photography/" : `work/${p.slug}/`), by = (p) => (p.role ? p.from || (p.spec ? "Spec film for " : "") + p.brand : p.brand) + (p.homeCredit ? `. ${p.homeCredit}` : ""); // homeCredit: quién hizo el vídeo que sale en la portada, si no fue Vicent
  // Las fotos pasan enteras: las apaisadas en pantallas anchas y las verticales en el móvil
  const pics = photos(photo.home).map((p) => p.src), wide = pics.filter((s) => ratio(s) > 1).slice(0, 5), tall = pics.filter((s) => ratio(s) < 1).slice(0, 5);
  const small = (s) => { const sm = s.replace(/^images\//, "images/_sm/"); return exists(sm) ? sm : s; };
  const data = (p) => {
    const a = (k, v) => (v ? ` data-${k}="${esc(v)}"` : ""), m = p.loop?.mobile;
    if (p === photoTile) return a("s", wide.map((s) => L(s)).join("|")) + a("sm", tall.map((s) => L(small(s))).join("|"));
    if (!p.loop?.src) throw new Error(`${p.slug}: un trabajo de portada necesita "loop"`);
    return a("v", asset(p.loop.src, L)) + a("p", asset(p.loop.poster, L)) + a("vm", asset(m?.src, L)) + a("pm", asset(m?.poster, L));
  };
  const names = list.map((p, i) => `<button type="button"${i ? "" : ' aria-current="true"'} data-u="${to(p)}" data-t="${esc(p.title)}"${data(p)}><b>${esc(p.title)}</b><span><i>${esc(by(p))}</i></span></button>`).join("");
  const rows = list.map((p) => `<a href="${to(p)}"><b>${esc(p.title)}</b><span>${esc(by(p))}</span></a>`).join("\n");
  // El proyector renderizado (tools/projector): cinco imágenes y sus medidas
  const K = "media/projector/", kit = exists(K + "kit.json") ? ` data-k="${["body-room", "body-screen", "body-lamp", "reels-room", "reels-screen"].map((n) => L(`${K}${n}.webp`)).join("|")}" data-m="${esc(fs.readFileSync(path.join(ROOT, K, "kit.json"), "utf8"))}"` : "";
  const first = list[0], say = `<p class="big">${esc(site.homeAbout)}</p>`;
  const body = `<h1 class="vh">${esc(site.name)}, ${esc(site.shortRole.toLowerCase())}</h1>
<section class="hz" aria-label="Selected work" style="--n:${list.length - 1}"${kit}><div class="hzpin"><canvas aria-hidden="true"></canvas><img class="fb" src="${esc(asset(first.loop.poster, L))}" alt=""><a class="open" href="${to(first)}" aria-label="See the work: ${esc(first.title)}"></a>
<div class="hznames" role="group" aria-label="Choose a work">${names}</div>
<div class="hzfoot">${say}<div class="r"><a href="mailto:${site.email}">${site.email}</a><a class="see" href="${to(first)}">See this work</a><button class="stop" type="button">Pause</button></div></div></div></section>
<div class="hzsay">${say}</div>
<section class="sec list" aria-label="All work">${rows}</section>
<section class="sec" aria-label="Photographs">${wall(photos(photo.home), L, { target: 4.4, cls: "tight" })}</section>
<section class="sec about"><div class="pic rise">${img(site.portrait, L, { alt: `Portrait of ${site.name}`, sizes: "(max-aspect-ratio:1/1) 100vw, 45vw" })}</div>
<div><p class="big">${esc(site.about[0])}</p><p class="soft">${esc(site.location)}</p>${contactLinks(L)}</div></section>`;
  return layout({ depth: 0, body, active: "home", cls: "home", jsonld: person });
}

function workIndex() {
  const L = makeLink(1);
  // lead: el trabajo que manda en Work sale primero y más grande
  const list = [...projects.filter((p) => p.lead), ...projects.filter((p) => !p.lead), { ...photoTile, tags: ["photo"] }];
  const used = [...new Set(list.flatMap((p) => p.tags || []))];
  const body = `<section class="head"><h1>Work</h1><div class="filters" role="group" aria-label="Filter work" hidden><button aria-pressed="true" data-f="all">All</button>${used.map((t) => `<button aria-pressed="false" data-f="${esc(t)}">${esc(TAGS[t] || t)}</button>`).join("")}</div></section>
<div class="cards">${list
    .map((p) => `<a class="card${p.lead ? " top" : ""}" data-id="${p.slug}" data-tags="${esc((p.tags || []).join(" "))}" href="${L(p.slug === "photography" ? "photography/" : `work/${p.slug}/`)}"><div class="fr">${media(p, L, { sizes: "(max-aspect-ratio:1/1) 100vw, 50vw", lazy: true, still: true, wide: true })}</div><div><h2>${esc(p.title)}</h2><p>${esc(p.role ? credit(p) : p.brand)}</p></div></a>`)
    .join("")}</div>`;
  return layout({ depth: 1, title: "Work", description: "Brand films, campaigns, social content and generative AI productions.", body, active: "work", canonical: "work/" });
}

function igEmbed(u) {
  const m = String(u).match(/instagram\.com\/(p|reel|reels|tv)\/([\w-]+)/);
  if (m) return `https://www.instagram.com/${m[1] === "reels" ? "reel" : m[1]}/${m[2]}/embed`;
  const t = String(u).match(/tiktok\.com\/@[\w.]+\/video\/(\d+)/);
  return t ? `https://www.tiktok.com/embed/v2/${t[1]}` : null;
}

function projectPage(p, i) {
  const L = makeLink(2);
  const next = projects[(i + 1) % projects.length];
  const facts = [[p.spec ? "Spec film for" : p.label ? "For" : "Client", p.brand], ["Role", p.role], ["Format", p.format], ["Sector", p.sector], ["Year", p.year], ...(p.credits || []).filter((c) => c.name !== site.name).map((c) => [c.role, c.name, c.url])]
    .filter(([, v]) => v)
    .map(([k, v, u]) => `<dt>${esc(k)}</dt><dd>${u ? `<a class="in" href="${esc(u)}" rel="noopener">${esc(v)}</a>` : esc(v)}</dd>`)
    .join("");
  const block = (title, html, note = "", id = "") => `<section class="blk"${id ? ` id="${id}"` : ""}><h2>${esc(title)}</h2>${note ? `<p class="soft nt">${esc(note)}</p>` : ""}${html}</section>`;
  const results = p.results?.length ? `<section class="res"><dl>${p.results.map((r) => `<div><dt>${esc(r.label)}</dt><dd>${esc(r.value)}</dd></div>`).join("")}</dl>${p.resultsNote ? `<p class="soft">${esc(p.resultsNote)}</p>` : ""}</section>` : "";
  const story = p.sections?.length ? `<section class="story">${p.sections.map((s) => `<div><h2>${esc(s.heading)}</h2><div>${s.body.map((t) => `<p>${esc(t)}</p>`).join("")}</div></div>`).join("")}</section>` : "";
  const clips = p.clips?.length
    ? block(p.clipsTitle || "Social cuts", `<div class="clips">${p.clips.map((c) => `<figure${c.wide ? ' class="w"' : ""}><div>${c.type === "vimeo" ? `<iframe src="https://player.vimeo.com/video/${esc(vimeoId(c.src))}?dnt=1" title="${esc(c.caption || "Video")}" allow="fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe>` : playCard(c, L, c.wide ? "(max-aspect-ratio:1/1) 100vw, 720px" : undefined)}</div>${c.caption ? `<figcaption>${esc(c.caption)}</figcaption>` : ""}</figure>`).join("")}</div>`, p.clipsIntro)
    : "";
  const films = p.showFilms ? `<section class="films" aria-label="Films">${p.videos.map((v) => `<figure style="--f:${ratio(v.poster).toFixed(4)}">${playCard(v, L, "(max-aspect-ratio:1/1) 100vw, 75vw")}<figcaption>${esc(v.caption || "")}</figcaption></figure>`).join("")}</section>` : "";
  const social = p.posts?.length
    ? block(p.socialTitle || "On social", `<div class="pubs">${p.posts.map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener"><span class="pc">${img(s.cover, L, { sizes: "(max-aspect-ratio:1/1) 50vw, 33vw" })}</span><b>${esc(s.views)}</b><span>${esc(s.title)}</span><i>${esc(s.detail)}</i></a>`).join("")}</div>`, p.socialIntro, "content")
    : p.social?.length
    ? block(p.socialTitle || "On social", `<div class="posts" tabindex="0" role="region" aria-label="Posts">${p.social.map((s) => (typeof s === "string" ? { url: s } : s)).map((s) => { const e = igEmbed(s.url); return e ? `<div class="post"><div${s.likes === false ? ' class="nl"' : ""}><iframe src="${esc(e)}" title="${esc(s.caption || "Instagram post")}" loading="lazy" allowfullscreen scrolling="no"></iframe></div><a href="${esc(s.url)}" target="_blank" rel="noopener">Open on Instagram</a></div>` : ""; }).join("")}</div>`, p.socialIntro, "content")
    : "";
  const charts = p.charts?.length ? `<section class="blk charts">${p.charts.map((c) => `<figure><a class="shot" href="${esc(asset(c.src, L))}" data-lb data-cap="${esc(c.caption || "")}">${img(c.src, L, { alt: c.caption || "Results chart" })}</a><figcaption>${esc(c.caption || "")}</figcaption></figure>`).join("")}</section>` : "";
  const proc = (Array.isArray(p.process) ? p.process : p.process?.images?.length ? [p.process] : [])
    .map((r) => `<figure class="proc">${wall(r.images.map((i) => (typeof i === "string" ? { src: i } : i)), L, { target: r.images.length > 3 ? 5.3 : 99, cls: "ps" })}${r.caption ? `<figcaption>${esc(r.caption)}</figcaption>` : ""}</figure>`)
    .join("");
  const gal = p.gallery || [];
  const alt = (g) => ({ ...g, alt: g.caption || `Frame from ${p.title}` });
  const big = gal.length && ratio(gal[0].src) > 1.2 ? [gal[0]] : [];
  const gallery = gal.length ? `<section class="gal">${big.length ? wall(big.map(alt), L, { cls: "wide" }) : ""}${wall(gal.slice(big.length).map(alt), L, { target: 3.3 })}</section>` : "";
  const body = `<article>
<section class="hero">${media(p, L)}<div class="ht"><div><h1>${esc(p.title)}</h1><p>${esc(credit(p))}</p></div><div class="fl">${(p.showFilms ? p.videos.slice(0, 1) : p.videos || []).map((v, k) => filmLink(v, k, L)).join("")}${!p.videos?.length && social ? `<a class="go" href="#content">See the content</a>` : ""}</div></div></section>
<section class="txt"><div><p class="big">${esc(p.subtitle)}</p>${p.did ? `<h2>What I did</h2><p>${esc(p.did)}</p>` : ""}</div><dl class="facts">${facts}</dl></section>
${results}
${films}
${p.clipsFirst ? clips : ""}
${p.socialFirst ? social : ""}
${gallery}
${story}
${p.clipsFirst ? "" : clips}
${p.socialFirst ? "" : social}
${charts}
${proc ? block("From reference to frame", proc) : ""}
${p.disclaimer ? `<p class="soft note">${esc(p.disclaimer)}</p>` : ""}
</article>
<section class="blk" aria-label="Contact"><p class="big">Tell me what you&#39;re working on.</p>${contactLinks(L)}</section>
${next.slug !== p.slug ? `<a class="nxt" data-id="${next.slug}" href="${L(`work/${next.slug}/`)}">${media({ ...next, stills: next.stills?.slice(0, 1) }, L, { lazy: true })}<span class="cap"><span><b>${esc(next.title)}</b><i>${esc(credit(next))}</i></span></span></a>` : ""}`;
  const og = `images/og/${p.slug}.jpg`;
  const jsonld = { "@context": "https://schema.org", "@type": "CreativeWork", name: p.title, description: p.subtitle, url: `${BASE}/work/${p.slug}/`, image: `${BASE}/${exists(og) ? og : p.cover}`, creator: { "@type": "Person", name: site.name, url: BASE + "/" } };
  return layout({ depth: 2, title: p.title, description: p.subtitle, image: exists(og) ? og : p.cover, body, canonical: `work/${p.slug}/`, close: true, cls: `case${p.shade ? " sh" : ""}`, jsonld });
}

function photographyPage() {
  const L = makeLink(1);
  const nav = photo.galleries.map((g) => `<a class="lk" href="#${esc(g.slug)}">${esc(g.title)}</a>`).join("");
  const body = `<section class="hero">${media({ stills: [photo.imageBase + photo.cover + photo.imageSuffix] }, L)}<div class="ht"><div><h1>Photography</h1><p>${esc(photo.intro)}</p></div><div class="fl">${nav}</div></div></section>
${photo.galleries.map((g) => `<section class="blk" id="${esc(g.slug)}"><h2>${esc(g.title)}</h2>${g.note ? `<p class="soft nt">${esc(g.note)}</p>` : ""}${wall(photos(g.images), L, { target: 3.2 })}</section>`).join("")}`;
  return layout({ depth: 1, title: "Photography", description: photo.intro, image: "images/og/photography.jpg", active: "photography", body, canonical: "photography/", cls: "case photo" });
}

function brandsList(L) {
  const logo = (b) => { const r = ratio(b.logo); return `<img${b.mono === false ? ' class="keep"' : ""} src="${esc(asset(b.logo, L))}" alt="${esc(b.name)}" loading="lazy" style="aspect-ratio:${r.toFixed(3)};height:${Math.min(30, 118 / r).toFixed(0)}px">`; };
  return `<dl class="logos">${site.brands.map((b) => `<dt>${b.logo ? logo(b) : esc(b.name)}</dt><dd>${esc(b.note || "")}</dd>`).join("")}</dl>`;
}

function aboutPage() {
  const L = makeLink(1);
  const row = (title, html) => `<div><h2>${title}</h2><div>${html}</div></div>`;
  const body = `<section class="sec about first"><div class="pic">${img(site.portrait, L, { alt: `Portrait of ${site.name}`, sizes: "(max-aspect-ratio:1/1) 100vw, 45vw", lazy: false })}</div>
<div><h1 class="vh">About</h1>${site.about.map((t, i) => `<p class="${i ? "soft" : "big"}">${esc(t)}</p>`).join("")}${contactLinks(L)}</div></section>
<section class="story">
${row("What I do", site.capabilities.map((c) => { const p = projects.find((x) => x.slug === c.proof); return `<p><strong>${esc(c.title)}.</strong> ${esc(c.text)}${p ? ` <a class="in" href="${L(`work/${p.slug}/`)}">See ${esc(p.title)}</a>` : ""}</p>`; }).join(""))}
${row("Tools", `<dl class="tools">${(site.tools || []).map((g) => `<dt>${esc(g.group)}</dt><dd>${g.items.map(esc).join(", ")}</dd>`).join("")}</dl>`)}
${row("Languages", `<p>${site.languages.map(esc).join(", ")}</p>`)}
${row("Based in", `<p>${esc(site.location)}</p><p>${esc(site.work || "")}</p>`)}
${site.brands?.length ? row("Brands and collaborations", brandsList(L)) : ""}
${site.artists ? row("Artists photographed", `<p>${esc(site.artists)}</p>`) : ""}
</section>`;
  return layout({ depth: 1, title: "About", description: site.about[0], active: "about", body, canonical: "about/", jsonld: person });
}

function contactPage() {
  const L = makeLink(1);
  const body = `<section class="head tall"><h1 class="vh">Contact</h1><p class="big">Brand films, campaigns, content systems or a role on your team. Tell me what you&#39;re working on.</p>${contactLinks(L)}<p class="soft">${esc(site.location)}<br>${esc(site.work || "")}</p></section>`;
  return layout({ depth: 1, title: "Contact", active: "contact", body, canonical: "contact/" });
}

function privacyPage() {
  const body = `<section class="head prose"><h1>Privacy</h1>
<p>This website is a personal portfolio. It does not use analytics or contact forms, and it does not set cookies or collect personal data of its own.</p>
<p>Some case pages include videos from Vimeo. They load only when you play them; Vimeo then receives technical data such as your IP address and may use cookies under its own privacy policy. Links to Instagram and TikTok open those sites.</p>
<p>If you email me, I&#39;ll use your message only to reply. Contact: <a class="in" href="mailto:${esc(site.email)}">${esc(site.email)}</a>.</p></section>`;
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
  const body = `<section class="head prose"><h1>Email signature</h1>
<p>Selecciona la firma de abajo (desde el icono hasta "Spain"), cópiala y pégala en Gmail → Configuración → Ver todos los ajustes → General → Firma.</p>
<div class="sig">${sig}</div>
<p class="soft">Página privada: no aparece en el menú ni en buscadores.</p></section>`;
  return layout({ depth: 1, title: "Email signature", body, canonical: "signature/", noindex: true });
}

function notFound() {
  // La 404 se sirve desde cualquier ruta: todos sus enlaces son absolutos
  const L = makeLink("abs");
  const body = `<section class="head tall"><h1 class="big">This page doesn&#39;t exist</h1><a class="lk" href="${L("")}">Back to the work</a></section>`;
  return layout({ depth: "abs", title: "Not found", body, noindex: true });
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
write("site.webmanifest", JSON.stringify({ name: site.name, short_name: "Vicent Ibiza", icons: [{ src: "assets/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "assets/icon-512.png", sizes: "512x512", type: "image/png" }], theme_color: "#14110e", background_color: "#14110e", display: "browser" }));

const urls = ["", "work/", "photography/", "about/", "contact/", ...projects.map((p) => `work/${p.slug}/`)];
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${BASE}/${u}</loc></url>`).join("\n")}\n</urlset>\n`);
write("robots.txt", `User-agent: *\nAllow: /\nSitemap: ${BASE}/sitemap.xml\n`);
write(".nojekyll", "");

console.log(`✔ ${projects.length} proyectos · web generada en _site/${LOCAL ? " (modo local)" : ""}`);
