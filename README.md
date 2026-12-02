# vicentibiza.com — Portfolio

Web estática, sin suscripciones. El contenido vive en archivos de texto (`content/`), y cada vez que se sube un cambio a GitHub la web se vuelve a generar y publicar sola en 1–2 minutos.

```
content/
  site.json            ← tus datos: rol, intro, email, redes, marcas, capacidades, about, showreel, CV
  photography.json     ← galerías de fotografía
  projects/
    livo-health.json   ← un archivo = un caso de estudio
    ...
    _plantilla.json    ← copia esta para crear un caso nuevo
images/                ← imágenes optimizadas (WebP, ~2000 px)
media/                 ← vídeos MP4 y sus fotogramas de portada
files/                 ← tu CV en PDF, por ejemplo files/vicent-ibiza-cv.pdf
src/                   ← diseño (styles.css) y comportamiento (main.js)
build.mjs              ← genera la web (no hace falta tocarlo)
```

## Añadir un caso nuevo

**La forma fácil:** pídeselo a Claude con el texto, las imágenes y el enlace del vídeo.

**A mano, desde la web de GitHub:**
1. Entra en `content/projects/`, abre `_plantilla.json` y copia su contenido.
2. Pulsa *Add file → Create new file*, llámalo `nombre-del-proyecto.json` y pega.
3. Rellena los campos. Cambia `"draft": true` a `false` (o bórralo) cuando quieras que se vea.
4. *Commit changes*. En un par de minutos está publicado.

Campos útiles:
- `order`: posición (1 = primero). `featured: true` = aparece en la portada.
- `tags`: `film`, `genai`, `social`, `photo` → alimentan los filtros de /work.
- `label`: etiqueta sobre la imagen (Spec ad, In-house, Concept…).
- `metric`: el dato que aparece en la tarjeta (ej. "10M+ social views").
- `videos`: `type` puede ser `vimeo`, `youtube` o `mp4`.

## Imágenes
Sube las imágenes a `images/nombre-del-proyecto/` (en GitHub: *Add file → Upload files*) y referéncialas como `images/nombre-del-proyecto/portada.jpg`. Exporta a 2000 px de ancho máximo, JPG/WebP calidad ~80, para que la web cargue rápido.

## Showreel
Cuando lo tengas, súbelo a Vimeo o YouTube y en `content/site.json` rellena:
```json
"showreel": { "type": "vimeo", "src": "https://vimeo.com/123456789", "poster": "" }
```
La portada sustituirá automáticamente los fotogramas por el vídeo en bucle.

## CV
Sube el PDF a `files/` y pon `"cv": "files/vicent-ibiza-cv.pdf"` en `site.json`. Aparecerá un botón *Download CV*.

## Vídeos
Los vídeos viven en `media/` dentro de la propia web (sin anuncios ni reproductores de terceros). Para añadir uno:
- Expórtalo en H.264 1080p, idealmente por debajo de 30 MB (GitHub no admite archivos de más de 100 MB).
- Súbelo a `media/` y en el caso pon `{ "type": "mp4", "src": "media/nombre.mp4", "poster": "media/nombre-poster.jpg" }`.
- Para piezas largas o pesadas (más de ~2 min), mejor Vimeo o YouTube: `{ "type": "vimeo", "src": "https://vimeo.com/123456789" }`.

## Publicar por primera vez (GitHub Pages, gratis)
1. Crea una cuenta en github.com y un repositorio nuevo público, por ejemplo `portfolio`.
2. *Add file → Upload files* y arrastra todo el contenido de esta carpeta (incluida la carpeta oculta `.github`; si tu sistema la oculta, actívalo o súbela aparte).
3. En el repositorio: *Settings → Pages → Build and deployment → Source: GitHub Actions*.
4. En la pestaña *Actions* verás "Publicar web" ejecutándose. Al terminar, la web estará en `https://TU-USUARIO.github.io/portfolio/`.

## Dominio propio (opcional, ~10–15 €/año)
1. Compra `vicentibiza.com` (Cloudflare Registrar, Namecheap, Porkbun…).
2. En GitHub: *Settings → Pages → Custom domain* → `vicentibiza.com`, y activa *Enforce HTTPS*.
3. En tu proveedor de dominio añade los registros DNS que indica GitHub (4 registros A + un CNAME `www`).
4. Si quieres un email `hello@vicentibiza.com` que llegue a tu Gmail: Cloudflare Email Routing (gratis).
5. Actualiza `"url"` en `content/site.json` con tu dominio definitivo.

## Ver la web en tu ordenador
Con Node instalado: `node build.mjs --local` y abre `_site/index.html` en el navegador.
