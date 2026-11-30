/**
 * Where to buy each plant in Karachi (supervisor request).
 *
 * Loads assets/data/plant_nursery_links.csv once (85 rows, one per plant, keyed by scientific_name).
 * This is display information only: it is NOT a model feature and the rule engine never reads it.
 *
 *   buyInfo(scientificName, commonName) ->
 *     { links: [{ nursery, url, type, karachi_based }], fallback_url, checked_on }   (Karachi-based links first)
 *     null  when the CSV is missing or the species is marked do_not_plant
 */
const fs = require('fs');
const paths = require('../config/paths');

const MAX_LINKS = 3;
const DEFAULT_CHECKED_ON = '2026-11-28';

/** Minimal CSV parser (handles quoted fields with commas, "" escapes and CRLF line ends). */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [header = [], ...body] = rows.filter((r) => r.some((v) => v.trim() !== ''));
  const keys = header.map((h) => h.replace(/^﻿/, '').trim());
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? '').trim()])));
}

const yes = (v) => String(v).trim() === '1' || String(v).trim().toLowerCase() === 'true';
const key = (name) => String(name || '').trim().toLowerCase();

function linksOf(row) {
  const links = [];
  for (let n = 1; n <= MAX_LINKS; n += 1) {
    const url = row[`url_${n}`];
    if (!url || !/^https?:\/\//i.test(url)) continue;
    links.push({
      nursery: row[`nursery_${n}`] || new URL(url).hostname,
      url,
      type: row[`link_type_${n}`] || 'product page',
      karachi_based: yes(row[`karachi_based_${n}`]),
    });
  }
  // Karachi-based first; otherwise keep the CSV order (sort is stable).
  return links.sort((a, b) => Number(b.karachi_based) - Number(a.karachi_based));
}

function fallbackUrl(commonName) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${commonName} plant nursery Karachi`)}`;
}

function createNurseryLinks(csvPath = paths.NURSERY_LINKS_PATH) {
  let rows = null;
  let reason = '';
  try {
    rows = parseCsv(fs.readFileSync(csvPath, 'utf8'));
  } catch (err) {
    reason = err.code === 'ENOENT' ? `${csvPath} not found` : err.message;
  }
  const bySciName = new Map((rows || []).map((r) => [key(r.scientific_name), r]));

  return {
    loaded: Boolean(rows),
    count: bySciName.size,
    reason,
    rows: rows || [],
    buyInfo(scientificName, commonName) {
      if (!rows) return null;
      const row = bySciName.get(key(scientificName));
      if (row && yes(row.do_not_plant)) return null; // never help anyone buy a banned species
      return {
        links: row ? linksOf(row) : [],
        fallback_url: fallbackUrl(commonName || row?.common_name || scientificName),
        checked_on: row?.checked_on || DEFAULT_CHECKED_ON,
      };
    },
  };
}

const nurseryLinks = createNurseryLinks();

module.exports = { nurseryLinks, createNurseryLinks, _internal: { parseCsv, fallbackUrl } };
