# vicentibiza.com — Portfolio

Web estática, sin suscripciones. El contenido vive en archivos de texto (`content/`), y cada vez que se sube un cambio a GitHub la web se vuelve a generar y publicar sola en 1–2 minutos.

```
content/
  site.json            ← tus datos: rol, intro, email, redes, marcas, capacidades, about
  photography.json     ← galerías de fotografía
  projects/
    livo-health.json   ← un archivo = un caso de estudio
    ...
    _plantilla.json    ← copia esta para crear un caso nuevo
images/                ← imágenes optimizadas (WebP, ~2000 px)
media/                 ← vídeos MP4 y sus fotogramas de portada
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

La portada es un proyector: una sala oscura donde un haz de luz lleva cada trabajo a la pantalla, y al bajar la película pasa al siguiente. Salen los trabajos con `featured: true` y, al final, Photography. El orden lo da `homeOrder` en `content/site.json` (lista de nombres de archivo sin `.json`); los que no estén en la lista van detrás. La frase de la portada es `homeAbout`. Debajo hay una lista con todos los trabajos, que se genera sola.

El proyector que se ve en la portada es un modelo 3D hecho con código en Blender (`tools/projector/projector.py`) y guardado como cinco imágenes en `media/projector/`: el cuerpo iluminado por la sala, por la pantalla y por su propia lámpara, y las bobinas en doce posiciones de giro. La página suma esas luces en directo con el color del vídeo que se proyecta. La sala (suelo, paredes, techo) se calcula en la propia página. Si falta `media/projector/kit.json`, la portada funciona igual, solo con el haz. Para volver a generarlo hace falta Python con el paquete `bpy` (Blender; solo para esta herramienta, la web no lo usa):

```
SPP=160 SCALE=2 python tools/projector/projector.py final renders
python tools/projector/pack.py renders media/projector
```

Campos útiles:
- `order`: posición (1 = primero). `featured: true` = aparece en la portada. Un trabajo de portada necesita `loop`.
- `tags`: `film`, `genai`, `social`, `photo` → alimentan los filtros de /work.
- `label`: Spec ad, In-house, Concept… Solo cambia la ficha del caso; no se ve en la portada.
- `loop`: vídeo corto, sin sonido, que se proyecta en la portada y abre el caso: `{ "src": "media/loops/nombre.mp4", "poster": "media/loops/nombre.webp" }`. 8–12 s, 1440 px de ancho, menos de 4 MB.
  Para móvil, dentro de `loop` puedes añadir una versión vertical (810×1440): `"mobile": { "src": "…-m.mp4", "poster": "…-m.webp" }`. El `poster` es la portada fija del trabajo (1440×810, no hace falta que salga en el vídeo): se ve en la portada mientras carga el vídeo y en Work.
- `loop.focus`: qué lado se conserva cuando el vídeo se recorta (`"0%"` izquierda, `"100%"` derecha; centro si no se pone).
- `stills`: si no hay `loop`, lista de 3–5 fotogramas que se van cortando solos.
- `videos`: `type` puede ser `vimeo`, `youtube` o `mp4`.
- `spec: true`: el trabajo no fue un encargo; pone "Spec film for…" en la portada, en Work y en el caso.
- `from`: texto que sustituye a la marca en la portada, Work y el caso, por ejemplo "Selection test for Base360".
- `homeCredit`: crédito que se lee en la portada junto al nombre cuando el vídeo que se proyecta lo hizo otro equipo, por ejemplo "Film produced by Universe Pixel Studio".
- `lead: true`: el trabajo que manda en Work; sale primero y más grande. Solo en uno. No cambia la portada.
- `shade: true`: oscurece más el pie de la imagen del caso en móvil, para vídeos con letras que pasan por detrás del título.
- `did`: una frase con lo que hiciste tú; sale arriba, bajo la presentación.
- `showFilms: true`: enseña los `videos` (mp4 con `poster`) en grande, debajo de la presentación.
- `clips`: vídeos verticales; con `mp4` y `poster` se abren en grande al pulsarlos. `wide: true` en un clip es para uno horizontal. `max` limita el ancho en píxeles al abrirlo, para vídeos de poca resolución. `clipsFirst: true` los pone antes de las capturas.
- `process`: imágenes de «From reference to frame». Cada una, `{ "src": "…", "alt": "qué se ve, en inglés" }`.
- `posts`: publicaciones de redes como tarjetas con portada, visitas y enlace (`url`, `cover`, `views`, `title`, `detail`). Sustituyen a los recuadros incrustados de `social`.
- `socialFirst: true`: para casos sin film; pone las publicaciones (`social`) justo después de las cifras.

## Imágenes
Sube las imágenes a `images/nombre-del-proyecto/` (en GitHub: *Add file → Upload files*) y referéncialas como `images/nombre-del-proyecto/portada.jpg`. Exporta a 2000 px de ancho máximo, JPG/WebP calidad ~80, para que la web cargue rápido.

Después ejecuta `python3 tools/small-images.py`: crea en `images/_sm/` las copias ligeras para móvil. Si no lo haces, la web funciona igual, pero pesa más.

En `content/photography.json`, `cover` es la foto que abre la página, `captions` el pie que sale al ampliar cada foto (`"travel-12.webp": "Kurdistan, Iran"`), `note` (en cada galería) la línea bajo el título, `home` son las fotos de la portada (las cinco primeras apaisadas pasan también por el proyector, y las cinco primeras verticales en el móvil), `tile` las que se mueven en la tarjeta de Work y `alt` la descripción de cada una.

## CV
El PDF está en `files/CV_VicentIbiza.pdf` y se descarga desde la portada, About y Contact. El repositorio es público: no lleva teléfono. Hay versión en francés (`CV_VicentIbiza_FR.pdf`, de `tools/cv/cv-fr.html`): si cambias uno, cambia el otro. Se edita en `tools/cv/cv.html` y se genera con `node tools/cv/build.cjs`; ese archivo explica cómo sacar una copia con teléfono para enviar.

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
