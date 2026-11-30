# Odezírátko – demo

Mobilní webová aplikace (PWA): telefon míří kamerou na televizi, průběžně čte anglický text ze hry
(titulky / dialogová okna a zprávy na herním telefonu), ukládá ho jako záznam a na pauzu ukáže
**české shrnutí toho, co se řešilo**, a celý přeložený dialog.

## Jak to funguje

1. **Zdroj obrazu** – zadní kamera telefonu (`getUserMedia`), nebo **testovací soubor**
   (obrázky nebo video), takže to jde zkoušet i bez televize.
2. **Rohy TV** – jednou klepneš na 4 rohy obrazovky. Aplikace spočítá homografii a každý snímek
   před OCR **narovná** (kamera z gauče vidí TV šikmo). Oblasti se pak zadávají v souřadnicích obrazovky,
   takže sedí, i když je telefon nakřivo.
3. **Oblasti (ROI)** – žlutá = titulky/dialog, tyrkysová = displej herního telefonu (volitelně, tlačítko 📱).
   Táhnutím se posouvají, čtvereček v rohu mění velikost.
4. **Předzpracování** – výřez + narovnání, zvětšení (malý telefon v dálce se zvětší víc), šedá, odšumění,
   doostření (unsharp mask), vyrovnání odlesku/nerovnoměrného světla (odečtení pozadí), roztažení kontrastu a práh
   (Otsu, adaptivní, nebo jen šedá). Režim **Automaticky** občas vyzkouší všechny kombinace
   (režim × světlý/tmavý text) a drží se té, které OCR nejvíc věří.
5. **OCR** – Tesseract.js (angličtina) přímo v prohlížeči, nic se kvůli čtení neposílá ven.
6. **Stabilizace a deduplikace** – řádek se přijme, až je stejný (fuzzy) v N snímcích po sobě;
   proti posledním řádkům se porovnává Levenshteinem, takže stejná replika se neuloží dvakrát.
   „Psací stroj“ (text se vypisuje postupně) aktualizuje poslední řádek místo nového.
   Mluvčí se pozná z `JMÉNO: text` (styl GTA) nebo ze jmenovky nad boxem (styl RPG).
   Na telefonu: první řádek = kontakt, bubliny se ukládají jen nové.
7. **Pauza – shrň** – velké tlačítko, nebo automaticky po X s bez nového textu (Nastavení).
   Záznam se pošle jazykovému modelu (OpenAI-kompatibilní `/chat/completions`), vrátí se
   shrnutí, co dál, zprávy a překlad po řádcích. OCR chyby model opravuje z kontextu.

### API klíč
Zadáš ho v ⚙︎ Nastavení. Ukládá se **jen v localStorage tohoto zařízení** a posílá se jen na zadaný endpoint
(OpenAI, nebo jiná kompatibilní služba – Groq, OpenRouter, vlastní server…). V kódu žádný klíč není.
Bez klíče: v prohlížečích s vestavěným překladačem (Chrome Translator API) se řádky přeloží v zařízení,
jinak (např. Safari na iPhonu) se ukáže přečtený originál.

## Spuštění a testy (na počítači)

```bash
npm install
npm test                         # unit testy (Vitest): deduplikace, stabilizace, mluvčí, telefon, homografie, LLM mock
python3 samples/gen.py           # vygeneruje testovací snímky: L0 čisté + L1–L4 „mobil fotí TV“
node e2e/bench.mjs               # přesnost OCR podle úrovně zhoršení × předzpracování × narovnání
node e2e/app.e2e.mjs             # celá aplikace v headless Chrome (testovací režim, klepnutí rohů, mock LLM, screenshoty)
node e2e/serve.mjs 8123          # lokální server → http://127.0.0.1:8123/app/
```

Úrovně testovacích snímků (L1–L4 jsou primární sada, L0 jen srovnání):
perspektiva/natočení, moaré, rozmazání, šum, odlesk, nerovnoměrné světlo, nízké rozlišení a JPEG artefakty,
od mírných (L1, 1920×1080) po extrémní (L4, 720×405).

## Omezení

- **Kvalita kamery a vzdálenost** rozhodují nejvíc. Písmo by mělo mít na fotce aspoň ~10–12 px;
  při nízkém rozlišení + rozmazání (úroveň L4) OCR prakticky nečte. Stativ a ostření na TV pomůžou víc než cokoli v kódu.
- **Telefon ve hře** má malé písmo – z dálky ho kamera přečte jen při dobrých podmínkách.
  U Xboxu bude mnohem lepší Remote Play / Xbox app (čistý obraz) než kamera.
- **Písma**: pixelová a stylizovaná písma (Switch indie hry) dělají chyby typu `fi`→`A`, `f`→`F`;
  model ve shrnutí je většinou opraví, záznam je ale ukáže tak, jak se přečetly.
- **OLED / lesklé TV**: odlesky lamp a oken, moaré a blikání (PWM) – natoč telefon tak, aby odlesk nebyl přes titulky.
- **Rychlost**: na telefonu ~0,3–1 s na snímek (víc při kalibraci). Velmi rychlé titulky se mohou nestihnout ustálit.
- Co **nemá titulky** (hovory za jízdy), appka nepřečte – do budoucna přepis řeči z mikrofonu.
- Shrnutí potřebuje vlastní API klíč (cena za volání je u malých modelů zlomky haléřů až korun).

## Hosting (zatím nerozhodnuto)

Kamera v prohlížeči funguje **jen přes HTTPS** (výjimka je `localhost`). Stačí jakýkoli statický
HTTPS hosting složky `app/` (GitHub Pages, Cloudflare Pages, Netlify, Vercel…). Žádný server ani build
není potřeba; ~11 MB (OCR jádro + anglická data) se po prvním otevření uloží do cache (service worker),
na iPhonu pak Safari → Sdílet → Přidat na plochu.

## Struktura

- `app/` – samotná aplikace (statická, bez buildu): `index.html`, `style.css`, `js/core.js` (logika), `js/imageproc.js`
  (předzpracování, narovnání), `js/llm.js` (backend shrnutí), `js/app.js` (UI), `sw.js`, `manifest.webmanifest`, `vendor/` (Tesseract.js)
- `tests/` – unit testy, `e2e/` – headless testy a benchmark, `samples/` – generátor testovacích snímků, `reports/` – výsledky, `screens/` – screenshoty
