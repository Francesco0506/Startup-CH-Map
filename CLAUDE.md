# Swiss Startup Atlas — contesto progetto

App web che mostra una mappa interattiva delle startup svizzere, con la
**provenienza dei fondatori** resa visiva. Pensata per essere condivisa con
contatti dell'ecosistema startup/VC italo-svizzero.

## Stato attuale

- `index.html` resta un singolo file autonomo, apribile con doppio click anche
  offline (zero dipendenze a runtime). MA i dati ora si **mantengono in
  `startups.csv`** (editabile in Excel) e si rigenerano dentro `index.html` con
  `build.js`. Vedi "Pipeline dati" sotto.
- **SCOPE (pivot): solo startup svizzere ATTIVE e INDIPENDENTI con founder
  italiani o legame con l'Italia** ("impronta italiana"). ~40 startup su 11 città (grande verifica 2026: attività ricontrollata una per una).
  RIMOSSE di proposito: non-italiane, fallite/assorbite (Fashwell→Apple, Eidoo,
  Touchless Automation, L2F→Giotto), acquisite (Sevensense, Andrew Alliance),
  quotate (Energy Vault, Medacta), troppo vecchie ≤2011 (Tinext, ADIENNE,
  QualySense, Femtoprint), HQ fuori Svizzera (Compri→Milano).
- Ogni startup ha `desc` compilata e (38/40) `url` verificato; il dettaglio e la
  tabella hanno link al sito (fallback: ricerca Google se url mancante).
- Filtro dati: una startup entra se ha ≥1 founder con `[IT]` OPPURE il campo
  `italy` valorizzato (legame con l'Italia / startup ticinese). Fonti: pizzatech,
  Swiss Italian Startup Award, "26 deeptech Italian founders", Top100, siti aziendali.
  `stage`/founder restano best-effort; `desc`/`url` spesso da completare.
- Sotto la mappa: sezione **Panoramica** (KPI + grafici a ciambella SVG per stage
  e origine + barre per settore, tutti vanilla) e **tabella** completa ordinabile
  e cliccabile. Tutto guidato dagli stessi filtri (ricerca, settore, stage, origine,
  solo-italiane). Menu a tendina "Focus Italia" separato.
- Mappa: geometria reale dei confini svizzeri (proiezione Mercator sferica,
  fittata al viewBox). Niente librerie — SVG generato in JS vanilla. Supporta
  **zoom/pan** (rotella + trascinamento) con disclosure progressiva: più zoom →
  più dati nel tooltip e label dei nomi sui punti.

## Pipeline dati (build)

- `geo.json` — parte geografica **fissa**: `outline`, `cities`, `home`. NON nel CSV.
- `startups.csv` — una riga per startup (UTF-8 BOM per Excel). Colonne:
  `name, city, sector, year, funding, status, stage, desc, url, founders`.
  `founders` in una cella: `"Nome [CC]; Nome2 []"` (CC = ISO-2; vuoto = da verificare).
- `build.js` — Node puro (parser CSV a mano, nessun pacchetto npm). Legge
  geo.json + startups.csv, ri-attacca `lon/lat` a ogni startup dalla città, e
  rigenera SOLO il blocco fra i marker `/*DATA-START*/` … `/*DATA-END*/` in
  `index.html`. Lancio: `npm run build`.
- ⚠️ Se Node non è installato, lo stesso risultato si ottiene con un port Python
  equivalente (compatto, deterministico). NON modificare a mano il blocco DATA:
  va sempre rigenerato dal CSV.

## Architettura del file (tutto dentro `index.html`)

1. `<style>` — design system completo via CSS custom properties (`:root`).
2. `const DATA = {...}` — blocco **generato** dal build (fra i marker). Non editarlo a mano.
3. `<script>` — proiezione, build dell'SVG (land path, graticule, cluster a
   spirale per città), zoom/pan, filtri (ricerca multi-campo + settore + stage +
   origine + solo-italiane), tooltip zoom-aware, anti-collisione label, pannello
   dettagli, statistiche, grafici (`donutSVG`, `renderOverview`) e tabella
   (`renderTable`, ordinabile). `deselect()` centralizza l'uscita (mappa/ESC/back).

## Schema dati

```js
// elemento di DATA.startups (generato; lon/lat derivati dalla città)
{
  name, city,            // city DEVE esistere in DATA.cities (lon/lat)
  sector, year, funding, // funding è una stringa libera (es. "CHF 250M+ raccolti")
  status,                // "unicorn" | "public" | "scaleup" | "startup"
  stage,                 // "pre-seed"|"seed"|"series-a..d"|"growth"|"public"|"acquired"|"bootstrapped"
  desc, url,
  founders: [ { name, c } ],  // c = codice paese ISO-2, oppure null = "da verificare"
  lon, lat               // copiati da DATA.cities[city] dal build
}
```

`DATA.cities` mappa nome città → `[lon, lat]`. Per aggiungere una città nuova,
aggiungere prima la sua voce in `geo.json`.

## Logica chiave

- **Classe origine** (`originClass`, Italia-centrica): tutti i founder noti IT →
  `ita` (giallo); italiani + altre nazionalità (CH inclusa) → `mix` (viola);
  provenienza founder non documentata → `na`, etichettata **"Legame Italia"**
  (magenta `--intl`): ticinesi con founder noto per nome ma nazionalità n.d.
  Le vecchie classi ch/intl sono state ELIMINATE (dataset solo impronta italiana).
  Determina il colore del punto sulla mappa.
- **Zoom/pan**: tutto il contenuto mappa vive in `<g id="vp">`, trasformato con
  `translate scale`. `view={k,tx,ty}`, zoom centrato sul cursore via `getScreenCTM`.
  Le label dei nomi appaiono per `k>=2.2`; il tooltip arricchisce a `k>=1.7` e `>=2.6`.
- **Proiezione**: `mercX = lon*π/180`, `mercY = ln(tan(π/4 + lat·π/360))`.
  Longitudine e latitudine DEVONO essere nelle stesse unità (radianti), altrimenti
  la Svizzera si appiattisce. Fit con `min(scaleX, scaleY)` per preservare l'aspect.
- **Layout punti**: spirale aurea (golden angle) attorno al punto città, così i
  cluster non si sovrappongono.

## Design tokens (in `:root`)

Palette "neon notte" (viola/giallo): fondo `#0c0a18`, terra `url(#landgrad)` su
base `#221a44`, accenti `--accent #c4b5fd` (viola) e `--accent2 #fde047` (giallo).
Colori origine: `--ita #fde047` (giallo), `--mix #a78bfa` (viola),
`--intl #f472b6` (magenta = "Legame Italia"); `--na` grigio solo per testo n.d.
Mappa compatta: `.mapwrap` min 400 / max 480 px (non deve dominare la pagina). Font: grotesque di sistema
(display) + monospace (dati/label). Mantenere questa palette per coerenza.

## Caveat importante

La **provenienza dei fondatori è best-effort**, così come lo `stage` di funding.
Dove non documentata pubblicamente la nazionalità è lasciata `null`/`[]` ("da
verificare"). **Verificare prima di pubblicare/condividere.** Non inventare
nazionalità: in dubbio, usare `null`.

## Roadmap / idee aperte

- [x] Dati in `startups.csv` + build (`build.js` / port Python) che rigenera `DATA`.
- [x] Zoom/pan sulla mappa con disclosure progressiva.
- [x] Filtro per stage di funding (pre-seed → public/acquired).
- [x] Ampliare il seed (ora ~91).
- [x] Ricerca estesa (nome/settore/città/founder/descrizione) + tabella ordinabile + grafici.
- [ ] Filtri aggiuntivi: status, anno di fondazione, range di funding.
- [ ] Deploy come sito statico (GitHub Pages / Netlify) per condividere via link.
- [ ] Completare/verificare le nazionalità dei founder lasciate `[]` nel CSV.

## Convenzioni

- Restare **dependency-free** finché possibile (è un punto di forza: gira ovunque).
- Tenere `index.html` apribile con doppio click anche offline.
- Commit piccoli e descrittivi.
