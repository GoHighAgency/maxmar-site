// Buduje stronę z plików w content/ do folderu dist/.
// Uruchom: node build.mjs (jeśli brakuje biblioteki sharp, skrypt sam zrobi npm ci).
// Zdjęcia wgrane z panelu (media/) są zmniejszane do WebP 800 i 1600 px, obracane wg EXIF
// i pozbawiane metadanych (w tym lokalizacji GPS). Oryginały nie trafiają na stronę.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execSync } from "node:child_process";
import { createRequire } from "node:module";

const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const firma = read("content/firma.json");
const home = read("content/strona-glowna.json");
const uslugi = read("content/uslugi.json");

const RDIR = "content/realizacje";
const realizacje = (fs.existsSync(RDIR) ? fs.readdirSync(RDIR) : [])
  .filter((f) => f.endsWith(".json"))
  .map((f) => ({ ...read(path.join(RDIR, f)), _f: f }))
  .filter((r) => r.tytul && Array.isArray(r.zdjecia) && r.zdjecia.length)
  .sort((a, b) => String(b.data || "").localeCompare(String(a.data || "")) || b._f.localeCompare(a._f));

// Do czasu startu strona nie jest indeksowana. Na produkcji ustaw w Render zmienną INDEX=1.
const INDEX = process.env.INDEX === "1";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const opt = new Map(); // ścieżka z panelu -> wersje zoptymalizowane
const img = (src, w) => {
  if (!src) return "";
  const o = opt.get(src);
  if (o) return o.orig || (w <= 900 ? o[800] : o[1600]);
  if (/images\.unsplash\.com/.test(src)) {
    const u = new URL(src);
    u.searchParams.set("w", String(w));
    if (!u.searchParams.has("auto")) u.searchParams.set("auto", "format");
    if (!u.searchParams.has("fit")) u.searchParams.set("fit", "crop");
    return u.toString();
  }
  return src; // pełny adres albo plik, którego nie udało się przetworzyć
};
const tel = (t) => { const d = String(t || "").replace(/\D/g, ""); return d.length === 9 ? "+48" + d : "+" + d; };
const ext = (u) => (/^https?:/.test(u) ? ' referrerpolicy="no-referrer"' : "");
const KADR = { gora: "top", srodek: "center", dol: "bottom" };
const KAT = { tarasy: "Tarasy", balkony: "Balkony", zywice: "Żywice", dachy: "Dachy", elewacje: "Elewacje", inne: "Inne" };
const TEL = tel(firma.telefon);

const logo = `<svg viewBox="0 0 190 52" aria-hidden="true"><path d="M14 18 L95 3 L176 18" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/><text x="95" y="47" text-anchor="middle" font-family="Barlow Condensed,Arial Narrow,sans-serif" font-style="italic" font-weight="800" font-size="34" fill="#d8261c" letter-spacing="1">MAX-MAR</text></svg>`;


// ---- zdjęcia z panelu: kompresja ----
const require = createRequire(import.meta.url);
function loadSharp() {
  try { return require("sharp"); } catch {}
  if (fs.existsSync("package-lock.json")) {
    try {
      console.log("Instaluję sharp (npm ci)…");
      execSync("npm ci --no-audit --no-fund", { stdio: "inherit" });
      return require("sharp");
    } catch (e) { console.warn("UWAGA: nie udało się zainstalować sharp:", e.message); }
  }
  console.warn("UWAGA: brak sharp – zdjęcia idą bez kompresji.");
  return null;
}
const refs = new Set();
const walk = (v) => {
  if (typeof v === "string") { if (v.startsWith("/media/")) refs.add(v); }
  else if (Array.isArray(v)) v.forEach(walk);
  else if (v && typeof v === "object") Object.values(v).forEach(walk);
};
[firma, home, uslugi, realizacje].forEach(walk);

fs.rmSync("dist", { recursive: true, force: true });
fs.mkdirSync("dist/media/opt", { recursive: true });
const sharp = refs.size ? loadSharp() : null;
const slug = (t) => t.normalize("NFKD").replace(/[łŁ]/g, "l").replace(/[^\w\s-]/g, "").trim().toLowerCase().replace(/[\s_-]+/g, "-").slice(0, 50) || "foto";
const RASTER = new Set([".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff", ".gif", ".avif", ".heic", ".heif"]);
let before = 0, after = 0;
for (const src of refs) {
  let rel = src.replace(/^\/+/, "");
  try { rel = decodeURIComponent(rel); } catch {}
  if (!fs.existsSync(rel)) { console.warn("UWAGA: brak pliku", rel); continue; }
  const ext = path.extname(rel).toLowerCase();
  const base = `${slug(path.basename(rel, path.extname(rel)))}-${crypto.createHash("md5").update(rel).digest("hex").slice(0, 6)}`;
  if (sharp && RASTER.has(ext)) {
    try {
      const o = {};
      for (const w of [800, 1600]) {
        const file = `${base}-${w}.webp`;
        await sharp(rel, { animated: false }).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: 78 }).toFile(`dist/media/opt/${file}`);
        o[w] = `media/opt/${file}`; // ścieżka względna: działa w katalogu głównym i w podfolderze
        after += fs.statSync(`dist/media/opt/${file}`).size;
      }
      before += fs.statSync(rel).size;
      opt.set(src, o);
      continue;
    } catch (e) { console.warn("UWAGA: nie udało się przetworzyć", rel, "-", e.message); }
  }
  const dest = path.join("dist", rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(rel, dest);
  opt.set(src, { orig: encodeURI(rel) });
}
if (before) console.log(`Zdjęcia z panelu: ${opt.size} szt., ${(before / 1048576).toFixed(1)} MB → ${(after / 1048576).toFixed(1)} MB`);

const h = home.hero || {};
const wyn = home.wynajem || {};
const maszyny = (wyn.maszyny || []).filter((m) => m.nazwa);
const d = home.dlaczego || {};
const c = home.cta || {};
const kats = Object.keys(KAT).filter((k) => realizacje.some((r) => r.kategoria === k));

const svcHtml = uslugi.map((s) => `
      <article class="svc"><div class="im">${s.zdjecie ? `<img src="${esc(img(s.zdjecie, 800))}" alt="${esc(s.tytul)}" loading="lazy"${ext(s.zdjecie)}>` : ""}</div><div class="tx"><h3>${esc(s.tytul)}</h3><p>${esc(s.opis)}</p><a href="#kontakt" data-typ="${esc(s.tytul)}">Zapytaj o wycenę →</a></div></article>`).join("");

const galHtml = realizacje.map((r, i) => {
  const big = i === 0;
  const full = r.zdjecia.map((z) => img(z, 1600));
  const n = r.zdjecia.length;
  return `
      <button class="ph-btn${i >= 12 ? " more" : ""}" data-k="${esc(r.kategoria)}" data-photos="${esc(JSON.stringify(full))}"${r.wideo ? ` data-video="${esc(img(r.wideo, 0))}"` : ""} data-cap="${esc([r.tytul, r.miejscowosc].filter(Boolean).join(" – "))}"><img src="${esc(img(r.zdjecia[0], big ? 1200 : 700))}" alt="${esc(r.tytul)}" loading="lazy"${ext(r.zdjecia[0])}>${r.wideo ? `<em class="play" aria-hidden="true">▶</em>` : ""}${n > 1 ? `<em class="cnt">${n} zdjęć</em>` : ""}<span>${esc(r.tytul)}${r.miejscowosc ? `<small>${esc(r.miejscowosc)}</small>` : ""}</span></button>`;
}).join("");

const rentHtml = maszyny.map((m) => {
  const z = (m.zdjecia || []).filter(Boolean);
  const full = z.map((x) => img(x, 1600));
  return `
      <article class="rent-card">
        ${z.length ? `<button class="rent-ph" data-photos="${esc(JSON.stringify(full))}" data-cap="${esc(m.nazwa)}">${m.wideo ? `<video muted loop playsinline preload="none" poster="${esc(img(z[0], 800))}" data-src="${esc(img(m.wideo, 0))}" aria-label="${esc(m.nazwa)} – film"></video>` : `<img src="${esc(img(z[0], 800))}" alt="${esc(m.nazwa)}" loading="lazy"${ext(z[0])}${KADR[m.kadr] ? ` style="object-position:center ${KADR[m.kadr]}"` : ""}>`}${z.length > 1 ? `<em class="cnt">${z.length} zdjęcia</em>` : ""}</button>` : ""}
        <div class="tx">
          <h3>${esc(m.nazwa)}</h3>
          <p>${esc(m.opis)}</p>
          ${(m.parametry || []).filter(Boolean).length ? `<ul>${m.parametry.filter(Boolean).map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
          <div class="cta"><a class="btn btn-red" href="#kontakt" data-typ="Wynajem podnośnika">Zapytaj o termin</a><a class="btn btn-line" href="tel:${TEL}">${esc(firma.telefon)}</a></div>
        </div>
      </article>`;
}).join("");

const formOptions = [...uslugi.map((s) => s.tytul), ...(maszyny.length ? ["Wynajem podnośnika"] : []), "Inne"].map((t) => `<option>${esc(t)}</option>`).join("");

const html = `<!DOCTYPE html>
<html lang="pl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>MAX-MAR – tarasy, balkony, dachy${maszyny.length ? ", wynajem podnośników" : ""} | Kielce</title>
<meta name="description" content="${esc(`${firma.nazwa} – ${uslugi.map((s) => s.tytul.toLowerCase()).join(", ")}${maszyny.length ? ", wynajem podnośników" : ""}. ${firma.obszar}. Tel. ${firma.telefon}.`)}">
${INDEX ? "" : '<meta name="robots" content="noindex,nofollow">\n'}<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@fontsource/barlow@5.3.1/400.css">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@fontsource/barlow@5.3.1/600.css">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@fontsource/barlow-condensed@5.3.1/700.css">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@fontsource/barlow-condensed@5.3.1/800-italic.css">
<link rel="stylesheet" href="style.css">
</head>
<body>
<header class="top" id="top">
  <div class="wrap">
    <a class="logo" href="#start" aria-label="MAX-MAR – strona główna">${logo}</a>
    <button class="burger" aria-label="Menu" aria-expanded="false" id="burger">☰</button>
    <nav class="nav" id="nav"><a href="#uslugi">Usługi</a>${maszyny.length ? '<a href="#wynajem">Wynajem</a>' : ""}<a href="#dlaczego">O nas</a><a href="#realizacje">Realizacje</a><a href="#opinie">Opinie</a><a href="#kontakt">Kontakt</a></nav>
    <a class="btn btn-red tel" href="tel:${TEL}">${esc(firma.telefon)}</a>
  </div>
</header>

<section class="hero" id="start">
  ${h.zdjecie ? `<img class="poster" src="${esc(img(h.zdjecie, 1800))}" alt=""${ext(h.zdjecie)}>` : ""}
  ${h.wideo ? `<video id="heroVid" autoplay muted loop playsinline preload="metadata" aria-hidden="true"><source src="${esc(h.wideo)}" type="video/mp4"></video>` : ""}
  <div class="wrap">
    <h1>${esc(h.naglowek)} <em>${esc(h.wyroznienie)}</em>.</h1>
    <p class="lead">${esc(h.podtytul)}</p>
    <div class="cta"><a class="btn btn-red" href="#kontakt">Zapytaj o wycenę</a><a class="btn btn-line" href="#realizacje">Zobacz realizacje</a></div>
    ${h.obszar ? `<p class="area">${esc(h.obszar)}</p>` : ""}
  </div>
</section>
<section class="vals" aria-label="Nasze atuty">
  <div class="wrap"><div class="vgrid">${(home.atuty || []).map((a) => `<div class="val"><b>${esc(a.tytul)}</b><p>${esc(a.opis)}</p></div>`).join("")}</div></div>
</section>

<section class="band" id="uslugi">
  <div class="wrap">
    <div class="head"><h2>Czym się <em>zajmujemy</em></h2><p class="lead">Specjalizujemy się w tym, co ma trzymać wodę z daleka: tarasach, balkonach i dachach.</p></div>
    <div class="svc-grid${uslugi.length % 4 === 0 && uslugi.length % 3 !== 0 ? " c4" : ""}" id="svc">${svcHtml}
    </div>
    ${home.uslugi_dodatkowe ? `<p class="also"><b>Wykonujemy też:</b> ${esc(home.uslugi_dodatkowe)}</p>` : ""}
  </div>
</section>

${maszyny.length ? `<section class="band rent" id="wynajem">
  <div class="wrap">
    <div class="head"><h2>${esc(wyn.naglowek || "Wynajem podnośników").replace(/(\S+)$/, "<em>$1</em>")}</h2><p class="lead">${esc(wyn.tekst)}</p></div>
    <div class="rent-grid">${rentHtml}
    </div>
  </div>
</section>
` : ""}
<section class="band why" id="dlaczego">
  <div class="wrap">
    <div class="ph">
      ${d.zdjecie ? `<img src="${esc(img(d.zdjecie, 900))}" alt="" loading="lazy"${ext(d.zdjecie)}>` : ""}
      ${d.plakietka_liczba ? `<div class="tag"><b>${esc(d.plakietka_liczba)}</b><span>${esc(d.plakietka_opis)}</span></div>` : ""}
    </div>
    <div>
      <h2>Dlaczego <em>MAX-MAR</em></h2>
      <p class="lead" style="margin:16px 0 0">${esc(d.wstep)}</p>
      <ul>${(d.punkty || []).map((p, i) => `<li><i>${i + 1}</i><div><h3>${esc(p.tytul)}</h3><p>${esc(p.opis)}</p></div></li>`).join("")}</ul>
    </div>
  </div>
</section>

<section class="band" id="realizacje">
  <div class="wrap">
    <div class="head"><h2>Nasze <em>realizacje</em></h2><p class="lead">Kliknij zdjęcie, żeby powiększyć.</p></div>
    ${kats.length > 1 ? `<div class="gal-bar" id="bar" role="group" aria-label="Filtruj realizacje"><button class="chip" data-k="all" aria-pressed="true">Wszystkie</button>${kats.map((k) => `<button class="chip" data-k="${k}" aria-pressed="false">${KAT[k]}</button>`).join("")}</div>` : ""}
    <div class="grid" id="grid">${galHtml}
    </div>
    ${realizacje.length > 12 ? `<p class="more-wrap"><button class="btn btn-line" id="more">Pokaż więcej realizacji (${realizacje.length - 12})</button></p>` : ""}
  </div>
  <dialog id="dlg" aria-label="Podgląd zdjęcia"><div class="lb"><img id="lbImg" alt="" referrerpolicy="no-referrer"><video id="lbVid" controls playsinline hidden></video><p id="lbCap"></p><button class="x" id="lbX" aria-label="Zamknij">×</button><button class="pv" id="lbP" aria-label="Poprzednie">‹</button><button class="nx" id="lbN" aria-label="Następne">›</button></div></dialog>
</section>

<section class="vband">
  ${c.zdjecie ? `<img class="poster" src="${esc(img(c.zdjecie, 1600))}" alt="" loading="lazy"${ext(c.zdjecie)}>` : ""}
  ${c.wideo ? `<video muted loop playsinline preload="none" aria-hidden="true" data-src="${esc(c.wideo)}"></video>` : ""}
  <div class="wrap">
    <h2>${esc(c.naglowek)}</h2>
    <p>${esc(c.tekst)}</p>
    <div class="cta"><a class="btn btn-red" href="tel:${TEL}">Zadzwoń: ${esc(firma.telefon)}</a><a class="btn btn-line" href="#kontakt">Napisz do nas</a></div>
  </div>
</section>

<section class="band" id="jak">
  <div class="wrap">
    <div class="head"><h2>Jak <em>pracujemy</em></h2></div>
    <ol class="steps">${(home.kroki || []).map((k) => `<li><h3>${esc(k.tytul)}</h3><p>${esc(k.opis)}</p></li>`).join("")}</ol>
  </div>
</section>

<section class="band rev" id="opinie">
  <div class="wrap">
    <div class="head"><h2>Co mówią <em>klienci</em></h2><p class="lead">Fragmenty opinii z naszej wizytówki Google.</p></div>
    <div class="cards">${(home.opinie || []).map((o) => `<figure class="card"><q>${esc(o.cytat)}</q><small>${esc([o.autor, o.kontekst].filter(Boolean).join(" · "))}</small></figure>`).join("")}</div>
    ${firma.link_opinie_google ? `<p style="margin:28px 0 0"><a class="more" href="${esc(firma.link_opinie_google)}" target="_blank" rel="noopener">Wszystkie opinie w Google →</a></p>` : ""}
  </div>
</section>

<section class="band contact" id="kontakt">
  <div class="wrap">
    <div>
      <h2>Zapytaj o <em>wycenę</em></h2>
      <p class="lead" style="margin:12px 0 0">Opisz, co trzeba zrobić. Oddzwonimy i umówimy oględziny.</p>
      <form id="form" novalidate data-hook="${esc(firma.formularz_webhook || "")}">
        <label>Rodzaj prac<select name="typ" id="typ">${formOptions}</select></label>
        <label>Miejscowość<input name="miasto" autocomplete="address-level2" placeholder="np. Kielce"></label>
        <label>Imię<input name="imie" autocomplete="given-name"></label>
        <label>Telefon *<input name="tel" type="tel" autocomplete="tel" inputmode="tel" required></label>
        <label class="full">Opis prac<textarea name="opis" placeholder="np. taras ok. 25 m², przecieka do garażu, płytki odpadają"></textarea></label>
        <div class="full err" id="err" role="alert"></div>
        <div class="full"><button class="btn btn-red" type="submit">Wyślij zapytanie</button></div>
      </form>
    </div>
    <aside class="data">
      <h3>${esc(firma.nazwa)}</h3>
      <dl>
        <dt>Telefon</dt><dd><a href="tel:${TEL}">${esc(firma.telefon)}</a></dd>
        <dt>E-mail</dt><dd><a href="mailto:${esc(firma.email)}">${esc(firma.email)}</a></dd>
        <dt>Adres</dt><dd>${esc(firma.adres)}<br>${esc(firma.kod_miasto)}</dd>
        <dt>Obszar działania</dt><dd>${esc(firma.obszar)}</dd>
      </dl>
      <p style="margin:24px 0 0;position:relative;z-index:1"><a class="btn btn-red" style="width:100%" href="tel:${TEL}">Zadzwoń teraz</a></p>
    </aside>
  </div>
</section>

<footer>
  <div class="wrap">
    <div class="cols">
      <div>${logo}<p style="margin:0;max-width:28em">${esc(uslugi.map((s) => s.tytul).join(", "))}. ${esc(firma.obszar)}.</p></div>
      <div><h4>Usługi</h4><ul>${uslugi.map((s) => `<li><a href="#uslugi">${esc(s.tytul)}</a></li>`).join("")}${maszyny.length ? '<li><a href="#wynajem">Wynajem podnośników</a></li>' : ""}</ul></div>
      <div><h4>Kontakt</h4><ul><li><a href="tel:${TEL}">${esc(firma.telefon)}</a></li><li><a href="mailto:${esc(firma.email)}">${esc(firma.email)}</a></li><li>${esc(firma.adres)}</li><li>${esc(firma.kod_miasto)}</li></ul></div>
    </div>
    <div class="bot"><span>© ${new Date().getFullYear()} ${esc(firma.nazwa)}${firma.nip ? ` · NIP ${esc(firma.nip)}` : ""}</span><span>Projekt strony: GoHighAgency</span></div>
  </div>
</footer>
<div class="mbar"><a href="tel:${TEL}">Zadzwoń</a><a href="#kontakt">Wycena</a></div>
<script src="app.js" defer></script>
</body>
</html>
`;

fs.writeFileSync("dist/index.html", html);
fs.copyFileSync("src/style.css", "dist/style.css");
fs.copyFileSync("src/app.js", "dist/app.js");
console.log(`OK: ${uslugi.length} usług, ${realizacje.length} realizacji${INDEX ? "" : " (noindex)"} → dist/`);
