// Genera el CV en PDF desde cv.html (necesita Playwright).
// Uso: node tools/cv/build.cjs                       -> los dos CV (inglés y francés) en files/, sin teléfono, para la web
//      node tools/cv/build.cjs salida.pdf "+34 …"    -> copia con teléfono para enviar; añade fr al final para la francesa. No la subas: el repositorio es público.
const { chromium } = require("playwright"), fs = require("fs"), path = require("path");
const [out, phone, lang] = process.argv.slice(2), files = path.join(__dirname, "../../files/");
const jobs = out ? [[lang === "fr" ? "cv-fr.html" : "cv.html", out]] : [["cv.html", files + "CV_VicentIbiza.pdf"], ["cv-fr.html", files + "CV_VicentIbiza_FR.pdf"]];
(async () => {
  if (phone && path.resolve(out).startsWith(path.resolve(__dirname, "../.."))) throw new Error("La copia con teléfono debe guardarse fuera del repositorio");
  const b = await chromium.launch(), p = await b.newPage();
  for (const [src, to] of jobs) {
  await p.goto("file://" + path.join(__dirname, src));
  if (phone) await p.evaluate((t) => { document.querySelector(".ct span").insertAdjacentHTML("afterend", `<span><a href="tel:${t.replace(/\s/g, "")}">${t}</a></span>`); }, phone);
  await p.evaluate(() => document.fonts.ready);
  const over = await p.evaluate(() => document.body.scrollHeight - document.body.clientHeight);
  if (over > 1) throw new Error(src + " no cabe en una página: sobran " + over + " px");
  await p.pdf({ path: to, format: "A4", printBackground: true, preferCSSPageSize: true });
  }
  await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
