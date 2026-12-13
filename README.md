# Strona MAX-MAR

Strona firmy MAX-MAR (tarasy, balkony, hydroizolacje, dachy). Treść edytuje się w panelu **Pages CMS**, a po każdym zapisie Render sam przebudowuje stronę (ok. 1–2 minuty).

## Jak to działa

- `content/` – wszystkie treści strony (to edytuje właściciel w panelu):
  - `realizacje/` – jedna realizacja = jeden plik,
  - `uslugi.json` – kafelki usług,
  - `strona-glowna.json` – teksty sekcji, opinie, kroki,
  - `firma.json` – telefon, e-mail, adres, NIP, webhook formularza.
- `media/` – zdjęcia wgrane z panelu.
- `.pages.yml` – konfiguracja panelu (jakie pola widzi właściciel).
- `build.mjs` – składa stronę z treści do `dist/`. Zdjęcia z `media/` zmniejsza do WebP (800 i 1600 px), obraca wg EXIF i usuwa metadane (także GPS). Oryginały nie trafiają na stronę. Potrzebuje biblioteki `sharp` – jeśli jej brak, sam uruchomi `npm ci`.
- `src/style.css`, `src/app.js` – wygląd i interakcje (filtry, podgląd zdjęć, menu, formularz).

## Uruchomienie lokalnie

```bash
node build.mjs
```

Gotowa strona jest w `dist/index.html`.

## Hosting na Render

1. Render → **New → Static Site** → wybierz repo `maxmar-site`.
2. Build command: `node build.mjs` (albo `npm ci && node build.mjs`), Publish directory: `dist`.
3. Auto-Deploy: **On Commit** (żeby zmiany z panelu same wchodziły na stronę).

Strona ma `noindex`, dopóki nie wystartuje. Przy starcie na docelowej domenie ustaw w Render zmienną `INDEX=1`.

## Panel edycji (Pages CMS)

1. Wejdź na https://app.pagescms.org i zaloguj się GitHubem.
2. Zainstaluj aplikację Pages CMS na repo `maxmar-site`.
3. Otwórz repo – w menu są: Realizacje, Usługi, Strona główna, Dane firmy.
4. Właściciela zaprasza się mailem (Collaborators) – nie potrzebuje konta na GitHubie.

## Filmy

Do realizacji i do maszyn w „Wynajmie” można dodać krótki film MP4. Filmy nie są kompresowane przy budowie strony,
więc najlepiej wgrywać krótkie fragmenty (do ok. 30 s, kilka MB). Dłuższy film z telefonu warto najpierw skrócić.

## Formularz

Jeśli w „Dane firmy” wpiszesz adres webhooka (np. z Make), formularz wyśle tam zapytanie jako JSON
(`typ`, `miasto`, `imie`, `tel`, `opis`, `zrodlo`, `czas`). Puste pole = tryb testowy.

## Do zrobienia przed startem

- podmienić zdjęcia poglądowe (Unsplash/Pexels) na zdjęcia właściciela,
- zdjęcia z iPhone'a w formacie HEIC: przed wgraniem ustawić w telefonie „Najbardziej zgodne” (JPG) – HEIC nie przejdzie kompresji,
- podpiąć webhook formularza,
- potwierdzić z właścicielem: „od 2004 roku”, wzmiankę o MZB Kielce, cytaty z opinii,
- ustawić domenę i `INDEX=1`.
