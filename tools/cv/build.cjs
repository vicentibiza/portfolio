// Genera el CV en PDF desde cv.html (necesita Playwright).
// Uso: node tools/cv/build.cjs                       -> files/CV_VicentIbiza.pdf, sin teléfono, para la web
//      node tools/cv/build.cjs salida.pdf "+34 …"    -> copia con teléfono para enviar. No la subas: el repositorio es público.
const { chromium } = require("playwright"), fs = require("fs"), path = require("path");
const [out = path.join(__dirname, "../../files/CV_VicentIbiza.pdf"), phone] = process.argv.slice(2);
(async () => {
  if (phone && path.resolve(out).startsWith(path.resolve(__dirname, "../.."))) throw new Error("La copia con teléfono debe guardarse fuera del repositorio");
  const b = await chromium.launch(), p = await b.newPage();
  await p.goto("file://" + path.join(__dirname, "cv.html"));
  if (phone) await p.evaluate((t) => { document.querySelector(".ct span").insertAdjacentHTML("afterend", `<span><a href="tel:${t.replace(/\s/g, "")}">${t}</a></span>`); }, phone);
  await p.evaluate(() => document.fonts.ready);
  const over = await p.evaluate(() => document.body.scrollHeight - document.body.clientHeight);
  if (over > 1) throw new Error("No cabe en una página: sobran " + over + " px");
  await p.pdf({ path: out, format: "A4", printBackground: true, preferCSSPageSize: true });
  await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
