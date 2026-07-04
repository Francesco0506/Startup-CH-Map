#!/usr/bin/env node
/*
 * build.js — data pipeline per Swiss Startup Atlas
 *
 * Legge:
 *   - geo.json    (parte geografica FISSA: outline, cities, home)
 *   - startups.csv (la lista startup, editabile in Excel)
 * Ricostruisce l'oggetto DATA e rigenera SOLO il blocco
 *   /*DATA-START*\/ ... /*DATA-END*\/
 * dentro index.html. Nessuna dipendenza npm.
 *
 * Uso:  node build.js   (oppure: npm run build)
 */
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const GEO = path.join(ROOT, "geo.json");
const CSV = path.join(ROOT, "startups.csv");
const HTML = path.join(ROOT, "index.html");

const VALID_STATUS = new Set(["unicorn", "public", "scaleup", "startup"]);

/* -------------------------------------------------------------------------- */
/* Parser CSV fatto a mano (gestisce virgole, virgolette e "" di escape)      */
/* -------------------------------------------------------------------------- */
function parseCSV(text) {
  // Via il BOM se presente (Excel lo aggiunge sui salvataggi UTF-8).
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);

  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'; // virgoletta di escape ("")
          i++;
        } else {
          inQuotes = false; // chiusura campo quotato
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\r") {
      // ignora CR: \r\n e \r diventano fine riga via \n o l'EOF sotto
    } else {
      field += ch;
    }
  }
  // ultimo campo / ultima riga (file senza newline finale)
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  // scarta eventuali righe completamente vuote
  return rows.filter((r) => !(r.length === 1 && r[0].trim() === ""));
}

/* -------------------------------------------------------------------------- */
/* "Nome [CC]; Nome2 []"  ->  [{name, c}]   (c = ISO-2 in maiuscolo o null)   */
/* -------------------------------------------------------------------------- */
function parseFounders(cell) {
  if (!cell || !cell.trim()) return [];
  return cell
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((part) => {
      const m = part.match(/^(.*?)\s*\[([^\]]*)\]\s*$/);
      if (!m) {
        // nessuna parentesi: nome senza provenienza nota
        return { name: part, c: null };
      }
      const name = m[1].trim();
      const code = m[2].trim().toUpperCase();
      return { name, c: code ? code : null };
    });
}

/* -------------------------------------------------------------------------- */
function buildData() {
  const geo = JSON.parse(fs.readFileSync(GEO, "utf8"));
  const cities = geo.cities;

  const rows = parseCSV(fs.readFileSync(CSV, "utf8"));
  if (rows.length < 2) throw new Error("startups.csv: nessun dato");

  const header = rows[0].map((h) => h.trim());
  const expected = ["name","city","sector","year","funding","status","stage","desc","url","founders","italy"];
  for (const col of expected) {
    if (!header.includes(col)) throw new Error(`startups.csv: colonna mancante "${col}"`);
  }

  const startups = [];
  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r];
    const rec = {};
    header.forEach((h, i) => (rec[h] = cells[i] !== undefined ? cells[i] : ""));

    const city = rec.city.trim();
    if (!(city in cities)) {
      throw new Error(`Riga ${r + 1} (${rec.name}): città "${city}" assente in geo.json -> cities`);
    }
    const status = rec.status.trim();
    if (!VALID_STATUS.has(status)) {
      throw new Error(`Riga ${r + 1} (${rec.name}): status "${status}" non valido`);
    }

    const [lon, lat] = cities[city];
    const yearNum = parseInt(rec.year, 10);

    startups.push({
      name: rec.name.trim(),
      city,
      sector: rec.sector.trim(),
      year: Number.isFinite(yearNum) ? yearNum : rec.year.trim(),
      funding: rec.funding.trim(),
      status,
      stage: rec.stage.trim().toLowerCase(),
      desc: rec.desc.trim(),
      url: rec.url.trim(),
      founders: parseFounders(rec.founders),
      italy: rec.italy.trim(),
      lon,
      lat,
    });
  }

  return { outline: geo.outline, cities: geo.cities, home: geo.home, startups };
}

/* -------------------------------------------------------------------------- */
function main() {
  const DATA = buildData();

  const block =
    "/*DATA-START*/\nconst DATA = " + JSON.stringify(DATA) + ";\n/*DATA-END*/";

  const html = fs.readFileSync(HTML, "utf8");
  const re = /\/\*DATA-START\*\/[\s\S]*?\/\*DATA-END\*\//;
  if (!re.test(html)) {
    throw new Error("index.html: marker /*DATA-START*/ ... /*DATA-END*/ non trovati");
  }
  const out = html.replace(re, () => block);
  fs.writeFileSync(HTML, out);

  console.log(
    `build ok — ${DATA.startups.length} startup, ${Object.keys(DATA.cities).length} città. index.html aggiornato.`
  );
}

main();
