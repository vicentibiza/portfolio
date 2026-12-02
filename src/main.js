{
  // Menú móvil
  const btn = document.querySelector(".menu-btn");
  const nav = document.getElementById("nav");
  if (btn && nav) {
    btn.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      btn.setAttribute("aria-expanded", String(open));
      btn.textContent = open ? "Close" : "Menu";
    });
  }

  // Filtros de la página Work
  const filters = document.querySelectorAll(".filters button[data-f]");
  filters.forEach((b) =>
    b.addEventListener("click", () => {
      const f = b.dataset.f;
      filters.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      document.querySelectorAll(".card").forEach((c) => {
        c.hidden = f !== "all" && !c.dataset.tags.split(" ").includes(f);
      });
    })
  );

  // Visor de imágenes (galerías)
  const lb = document.querySelector(".lightbox");
  const imgs = [...document.querySelectorAll("img[data-lb]")];
  if (lb && imgs.length) {
    const big = lb.querySelector("img");
    let i = 0;
    const show = (n) => {
      i = (n + imgs.length) % imgs.length;
      big.src = imgs[i].currentSrc || imgs[i].src;
      big.alt = imgs[i].alt;
    };
    const close = () => { lb.hidden = true; document.body.style.overflow = ""; };
    imgs.forEach((im, n) => im.addEventListener("click", () => { show(n); lb.hidden = false; document.body.style.overflow = "hidden"; }));
    lb.querySelector(".lb-close").addEventListener("click", close);
    lb.querySelector(".lb-prev").addEventListener("click", () => show(i - 1));
    lb.querySelector(".lb-next").addEventListener("click", () => show(i + 1));
    lb.addEventListener("click", (e) => { if (e.target === lb) close(); });
    document.addEventListener("keydown", (e) => {
      if (lb.hidden) return;
      if (e.key === "Escape") close();
      if (e.key === "ArrowLeft") show(i - 1);
      if (e.key === "ArrowRight") show(i + 1);
    });
  }

  // Carruseles horizontales con flechas
  document.querySelectorAll(".h-scroll").forEach((h) => {
    const sc = h.querySelector(".social-scroller");
    const prev = h.querySelector(".hs-prev"), next = h.querySelector(".hs-next");
    const step = () => Math.max(296, sc.clientWidth * 0.8);
    const upd = () => { prev.disabled = sc.scrollLeft < 8; next.disabled = sc.scrollLeft + sc.clientWidth > sc.scrollWidth - 8; };
    prev.addEventListener("click", () => sc.scrollBy({ left: -step() }));
    next.addEventListener("click", () => sc.scrollBy({ left: step() }));
    sc.addEventListener("scroll", upd, { passive: true }); addEventListener("resize", upd); upd();
  });

  // Botón volver arriba
  const top = document.querySelector(".to-top");
  if (top) {
    top.hidden = false;
    const onScroll = () => top.classList.toggle("show", window.scrollY > Math.max(500, window.innerHeight * 0.8));
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    top.addEventListener("click", () => window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
  }

  // Aparición suave al hacer scroll
  if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const els = document.querySelectorAll(".card, .cap, .story-row, .results > div");
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -8% 0px" });
    els.forEach((el) => { el.classList.add("reveal"); io.observe(el); });
  }
}
