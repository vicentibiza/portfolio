{
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement, calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const EASE = "cubic-bezier(.72,0,.12,1)";
  const store = (k, v) => { try { return v === undefined ? sessionStorage.getItem(k) : sessionStorage.setItem(k, v); } catch { return null; } };
  const slug = (url) => (url ? new URL(url).pathname.replace(/index\.html$/, "").split("/").filter(Boolean).pop() || "" : "");
  const here = slug(location.href);

  // ---------- Moving images ----------
  let paused = calm || store("paused") === "1", busy = false, beat = 0;
  const seen = new WeakSet();
  const io = new IntersectionObserver((es) => es.forEach((e) => { e.isIntersecting ? seen.add(e.target) : seen.delete(e.target); film(e.target); }), { rootMargin: "80px" });
  const waits = (m) => !!m.closest(".tile.sm, .card:not(:hover)"); // beside the lead, and on the work page, a still cover
  const film = (m) => { const v = $("video", m); if (v) paused || !seen.has(m) || waits(m) ? v.pause() : v.play().catch(() => {}); };
  const play = () => {
    root.classList.toggle("play", !paused);
    $$(".med").forEach(film);
    const b = $(".pz");
    if (b) { b.hidden = false; b.classList.toggle("off", paused); b.setAttribute("aria-label", paused ? "Play moving images" : "Pause moving images"); }
  };
  $$(".med").forEach((m) => io.observe(m));
  // The cover stays until its film is really playing
  $$(".med > video").forEach((v) => { const m = v.parentNode; if (v.readyState < 3 || v.paused) m.classList.add("wait"); v.addEventListener("playing", () => m.classList.remove("wait")); });
  if (matchMedia("(hover: hover)").matches) $$(".card").forEach((c) => ["pointerenter", "pointerleave"].forEach((e) => c.addEventListener(e, () => { const m = $(".med", c), v = $("video", m); if (!v) return show(m, 0); if (e === "pointerleave") { m.classList.add("wait"); v.pause(); } else { v.currentTime = 0; film(m); } })));
  $(".pz")?.addEventListener("click", () => { paused = !paused; store("paused", paused ? "1" : "0"); play(); });
  // Stills after the first one load once the page is ready
  const fill = () => $$("img[data-src]").forEach((i) => { if (i.dataset.srcset) i.srcset = i.dataset.srcset; i.src = i.dataset.src; delete i.dataset.src; });
  document.readyState === "complete" ? fill() : addEventListener("load", fill);
  const show = (m, n) => $$("img", m).forEach((f, i) => f.classList.toggle("on", i === n));
  setInterval(() => {
    if (paused || busy || document.hidden) return;
    beat++;
    $$(".med").forEach((m, q) => {
      const f = $$("img", m);
      if (f.length < 2 || (beat + q) % 2 || !seen.has(m) || waits(m)) return;
      const n = (f.findIndex((x) => x.classList.contains("on")) + 1) % f.length;
      if (f[n].complete && f[n].naturalWidth) show(m, n);
    });
  }, 1400);

  // ---------- Home stage ----------
  const st = $(".stage"), tiles = st ? $$(".tile", st) : [];
  let order = tiles.map((_, i) => i), turn = 0, last = performance.now();
  const put = () => order.forEach((t, i) => { const e = tiles[t]; e.style.setProperty("--s", i); e.classList.toggle("lead", !i); e.classList.toggle("sm", i > 0); const m = $(".med", e); film(m); if (i && !$("video", m)) show(m, 0); });
  const lead = (id) => { const t = tiles.findIndex((e) => e.dataset.id === id), i = order.indexOf(t); if (i > 0) { [order[0], order[i]] = [order[i], order[0]]; put(); } if (t >= 0) turn = t; };
  const box = (e) => ({ left: e.offsetLeft + "px", top: e.offsetTop + "px", width: e.offsetWidth + "px", height: e.offsetHeight + "px" });
  const setBusy = (v) => { busy = v; st.classList.toggle("busy", v); };
  // data-side: stays beside the lead unless someone opens it
  const after = (t) => { do t = (t + 1) % tiles.length; while (tiles[t].dataset.side !== undefined); return t; };
  const swap = async (i) => {
    if (busy || i < 1) return;
    setBusy(true);
    const A = tiles[order[0]], B = tiles[order[i]], a = box(A), b = box(B);
    [order[0], order[i]] = [order[i], order[0]]; put();
    A.style.zIndex = 2; B.style.zIndex = 3;
    const o = { duration: 1250, easing: EASE };
    await Promise.allSettled([A.animate([a, box(A)], o).finished, B.animate([b, box(B)], o).finished]);
    A.style.zIndex = B.style.zIndex = "";
    const v = $("video", A); if (v?.currentTime) v.currentTime = 0;
    setBusy(false); last = performance.now();
  };
  if (st) {
    play();
    const f = store("lead"); if (f) lead(f);
    if (!calm && !store("seen") && scrollY < 5) {
      root.classList.add("intro"); setBusy(true);
      setTimeout(() => { root.classList.remove("intro"); setBusy(false); last = performance.now(); }, 2800);
    }
    store("seen", "1");
    setInterval(() => {
      const idle = !paused && !busy && !document.hidden && scrollY < innerHeight * .5 && !st.matches(":hover") && !$(":focus-visible", st) && !$("dialog[open]");
      if (!idle) { last = performance.now(); return; }
      if (performance.now() - last > 2500) { const v = $("video", tiles[after(turn)]); if (v) v.preload = "auto"; } // ready before it leads
      if (performance.now() - last > 6200) { last = performance.now(); turn = after(turn); swap(order.indexOf(turn)); }
    }, 300);
  } else play();

  // ---------- Page to page: the pressed image grows into the case ----------
  const name = (e, n) => { if (e) e.style.viewTransitionName = n; };
  const clear = () => $$(".med").forEach((m) => name(m, ""));
  const pick = (id) => {
    const hero = $(".hero .med");
    if (hero && id === here) return hero;
    const t = $$(".tile, .card, .nxt").find((e) => e.dataset.id === id);
    const m = t && $(".med", t), r = m?.getBoundingClientRect();
    return r && r.bottom > 0 && r.top < innerHeight ? m : null;
  };
  const isCase = (u) => !!u && /\/(work\/[^/]+|photography)\//.test(new URL(u).pathname);
  addEventListener("pageswap", (e) => {
    if (!e.viewTransition) return;
    e.viewTransition.ready.catch(() => {}); e.viewTransition.finished.catch(() => {});
    clear();
    const to = e.activation?.entry?.url, m = isCase(to) ? pick(slug(to)) : $(".hero .med");
    if (!m || m.getBoundingClientRect().bottom < innerHeight * .25) return;
    name(m, "film");
    const v = $("video", m);
    store("at", JSON.stringify({ id: isCase(to) ? slug(to) : here, t: v ? v.currentTime : $$("img", m).findIndex((x) => x.classList.contains("on")) }));
    if (st) store("lead", slug(to));
  });
  addEventListener("pagereveal", (e) => {
    const from = window.navigation?.activation?.from?.url;
    e.viewTransition?.ready.catch(() => {}); // a skipped transition is fine
    if (st && isCase(from)) { store("lead", slug(from)); lead(slug(from)); }
    if (!e.viewTransition) return;
    clear();
    const id = isCase(location.href) ? here : slug(from), m = pick(id);
    if (!m) return;
    const at = JSON.parse(store("at") || "null"), v = $("video", m);
    if (at?.id === id && at.t >= 0) { if (v) v.currentTime = at.t; else if ($$("img", m)[at.t]?.src) show(m, at.t); }
    name(m, "film");
    e.viewTransition.finished.catch(() => {}).then(() => { clear(); play(); });
  });
  addEventListener("pageshow", (e) => { if (e.persisted) { clear(); if (st) setBusy(false); play(); last = performance.now(); } });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("dialog[open]")) $("[data-close]")?.click(); });

  // ---------- Work filter ----------
  const filters = $$("button[data-f]");
  if (filters.length) filters[0].parentNode.hidden = false;
  filters.forEach((b) => b.addEventListener("click", () => {
    filters.forEach((x) => x.setAttribute("aria-pressed", x === b));
    const go = () => $$(".card").forEach((c) => (c.hidden = b.dataset.f !== "all" && !c.dataset.tags.split(" ").includes(b.dataset.f)));
    document.startViewTransition && !calm ? document.startViewTransition(go) : go();
  }));

  // ---------- Viewer ----------
  const shots = $$("a[data-lb]"), films = $$("a[data-film]");
  const viewer = (label) => { const d = document.createElement("dialog"); d.setAttribute("aria-label", label); document.body.append(d); d.addEventListener("click", (e) => { if (e.target.dataset.q === "0") d.close(); }); d.addEventListener("close", () => { root.style.overflow = ""; }); return d; };
  const plain = (e) => !(e.metaKey || e.ctrlKey || e.shiftKey || e.button);
  if (shots.length) {
    let d, i = 0;
    const go = (n) => { i = (n + shots.length) % shots.length; const s = shots[i], im = $("img", d); im.src = s.href; im.alt = $("img", s).alt; $("p", d).textContent = s.dataset.cap || ""; };
    shots.forEach((s, n) => s.addEventListener("click", (e) => {
      if (!plain(e)) return;
      e.preventDefault();
      if (!d) {
        d = viewer("Image");
        d.innerHTML = '<div class="bar"><button data-q="0" autofocus>Close</button><div><button data-q="-1">Previous</button><button data-q="1">Next</button></div></div><img alt=""><p aria-live="polite"></p>';
        d.addEventListener("click", (x) => { const q = +x.target.dataset.q; if (q) go(i + q); });
        d.addEventListener("keydown", (x) => { if (x.key === "ArrowRight") go(i + 1); if (x.key === "ArrowLeft") go(i - 1); });
        let x0 = null;
        d.addEventListener("pointerdown", (x) => (x0 = x.pointerType === "touch" ? x.clientX : null));
        d.addEventListener("pointerup", (x) => { const k = x0 === null ? 0 : x.clientX - x0; if (Math.abs(k) > 50) go(i - Math.sign(k)); x0 = null; });
      }
      go(n); d.showModal(); root.style.overflow = "hidden";
    }));
  }
  films.forEach((a) => a.addEventListener("click", (e) => {
    if (!plain(e)) return;
    e.preventDefault();
    const d = viewer("Film"), embed = a.dataset.kind === "embed";
    d.innerHTML = '<div class="bar"><button data-q="0">Close</button></div><div class="scr"></div>';
    const v = document.createElement(embed ? "iframe" : "video");
    if (embed) { v.allow = "autoplay; fullscreen; picture-in-picture"; v.title = "Film"; } else { v.controls = v.playsInline = true; }
    if (a.dataset.vtt) { const t = document.createElement("track"); t.kind = "subtitles"; t.srclang = "en"; t.label = "English"; t.default = true; t.src = a.dataset.vtt; v.append(t); }
    v.src = a.dataset.film; ["--r", "--mw"].forEach((k) => v.style.setProperty(k, a.style.getPropertyValue(k)));
    $(".scr", d).append(v);
    d.addEventListener("close", () => d.remove());
    d.showModal(); root.style.overflow = "hidden";
    if (!embed) v.play().catch(() => {});
  }));
}
