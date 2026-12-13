{
  const $ = (s) => document.querySelector(s);

  /* usługi: "Zapytaj o wycenę" ustawia rodzaj prac w formularzu */
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[data-typ]");
    if (a && $("#typ")) $("#typ").value = a.dataset.typ;
  });

  /* realizacje: filtry */
  const grid = $("#grid"), bar = $("#bar");
  bar?.addEventListener("click", (e) => {
    const b = e.target.closest(".chip");
    if (!b) return;
    const k = b.dataset.k;
    grid.classList.add("open");
    $("#more")?.remove();
    bar.querySelectorAll(".chip").forEach((c) => c.setAttribute("aria-pressed", c === b));
    let first = true;
    grid.querySelectorAll(".ph-btn").forEach((el) => {
      const on = k === "all" || el.dataset.k === k;
      el.hidden = !on;
      el.classList.toggle("big", on && first);
      if (on) first = false;
    });
  });
  grid?.querySelector(".ph-btn")?.classList.add("big");
  $("#more")?.addEventListener("click", (e) => { grid.classList.add("open"); e.currentTarget.parentElement.remove(); });

  /* realizacje: podgląd zdjęć */
  const dlg = $("#dlg"), lbImg = $("#lbImg"), lbCap = $("#lbCap"), lbVid = $("#lbVid");
  let photos = [], idx = 0, cap = "";
  const stopVid = () => { if (lbVid && !lbVid.hidden) { lbVid.pause(); lbVid.removeAttribute("src"); lbVid.load(); lbVid.hidden = true; lbImg.hidden = false; } };
  dlg?.addEventListener("close", stopVid);
  const show = (i) => {
    stopVid();
    idx = (i + photos.length) % photos.length;
    lbImg.src = photos[idx];
    lbImg.alt = cap;
    lbCap.textContent = photos.length > 1 ? `${cap} (${idx + 1}/${photos.length})` : cap;
  };
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-photos]");
    if (!b) return;
    try { photos = JSON.parse(b.dataset.photos); } catch { photos = []; }
    if (!photos.length) return;
    cap = b.dataset.cap || "";
    dlg.classList.toggle("single", photos.length < 2 && !b.dataset.video);
    show(0);
    if (b.dataset.video && lbVid) {
      lbImg.hidden = true; lbVid.hidden = false; lbVid.src = b.dataset.video; lbVid.play().catch(() => {});
      lbCap.textContent = cap; idx = -1;
    }
    if (dlg.showModal) dlg.showModal();
  });
  $("#lbX")?.addEventListener("click", () => dlg.close());
  $("#lbP")?.addEventListener("click", () => show(idx - 1));
  $("#lbN")?.addEventListener("click", () => show(idx + 1));
  dlg?.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  document.addEventListener("keydown", (e) => {
    if (!dlg?.open || photos.length < 2) return;
    if (e.key === "ArrowLeft") show(idx - 1);
    if (e.key === "ArrowRight") show(idx + 1);
  });

  /* nagłówek i menu */
  const top = $("#top"), nav = $("#nav"), burger = $("#burger");
  const onScroll = () => top.classList.toggle("solid", scrollY > 40 || nav.classList.contains("open"));
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  burger.addEventListener("click", () => { const o = nav.classList.toggle("open"); burger.setAttribute("aria-expanded", o); onScroll(); });
  nav.addEventListener("click", (e) => { if (e.target.tagName === "A") { nav.classList.remove("open"); burger.setAttribute("aria-expanded", false); onScroll(); } });

  /* wideo: drugie ładuje się dopiero przy przewinięciu; bez ruchu przy prefers-reduced-motion */
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hv = $("#heroVid");
  if (hv) {
    if (still) { hv.removeAttribute("autoplay"); hv.pause(); }
    hv.addEventListener("playing", () => { const p = hv.parentElement.querySelector(".poster"); if (p) p.style.visibility = "hidden"; });
  }
  if (!still && "IntersectionObserver" in window) {
    const vObs = new IntersectionObserver((es) => es.forEach((en) => {
      const v = en.target;
      if (en.isIntersecting) {
        if (!v.src) v.src = v.dataset.src;
        v.play().catch(() => {});
      } else if (v.src) v.pause();
    }), { rootMargin: "200px" });
    document.querySelectorAll("video[data-src]").forEach((v) => {
      vObs.observe(v);
      v.addEventListener("playing", () => { const p = v.parentElement.querySelector(".poster"); if (p) p.style.visibility = "hidden"; });
    });
  }

  /* formularz: jeśli w "Danych firmy" jest adres webhooka (np. Make), zapytanie leci tam */
  const form = $("#form"), err = $("#err");
  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (form.tel.value.replace(/\D/g, "").length < 9) { err.textContent = "Podaj numer telefonu, żebyśmy mogli oddzwonić."; form.tel.focus(); return; }
    err.textContent = "";
    const data = Object.fromEntries(new FormData(form));
    const hook = form.dataset.hook;
    const btn = form.querySelector("button[type=submit]");
    if (hook) {
      btn.disabled = true; btn.textContent = "Wysyłam…";
      try {
        const r = await fetch(hook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...data, zrodlo: "strona MAX-MAR", czas: new Date().toLocaleString("pl-PL") }) });
        if (!r.ok) throw new Error(r.status);
      } catch {
        btn.disabled = false; btn.textContent = "Wyślij zapytanie";
        err.textContent = "Nie udało się wysłać. Zadzwoń do nas – numer obok.";
        return;
      }
      form.innerHTML = '<div class="ok"><b>Dziękujemy, zapytanie wysłane.</b><br>Oddzwonimy najszybciej, jak to możliwe.</div>';
    } else {
      form.innerHTML = '<div class="ok"><b>Dziękujemy!</b><br>Wersja testowa: formularz nie jest jeszcze podłączony. Po podpięciu zapytanie trafi od razu na maila i SMS-em do właściciela.</div>';
    }
  });
}
