#!/usr/bin/env node
/**
 * Applies the checked pH ranges in assets/data/plant_ph_updates.csv (the source, with old values, new
 * values and the reference for each) to assets/data/plants.json, and sets `ph_source` on every plant.
 * Plants not in the CSV keep their values (from the team species file / FAO EcoCrop).
 * Run after editing the CSV:  node scripts/merge_plant_ph.js
 */
const fs = require('fs');
const paths = require('../src/config/paths');
const { _internal } = require('../src/services/nurseryLinks');

const DEFAULT_SOURCE = 'Not re-checked: value from the team species file (mostly FAO EcoCrop)';
const plants = JSON.parse(fs.readFileSync(paths.PLANTS_PATH, 'utf8'));
const rows = _internal.parseCsv(fs.readFileSync(paths.PH_UPDATES_PATH, 'utf8'));
const bySci = new Map(rows.map((r) => [r.scientific_name, r]));
let changed = 0;
for (const p of plants) {
  const r = bySci.get(p.scientific_name);
  p.ph_source = r ? r.ph_source : DEFAULT_SOURCE;
  if (!r) continue;
  for (const k of ['ph_opt_min', 'ph_opt_max', 'ph_abs_min', 'ph_abs_max']) {
    const v = Number(r[k]);
    if (!Number.isFinite(v)) throw new Error(`${p.scientific_name}: bad ${k}`);
    if (p[k] !== v) changed += 1;
    p[k] = v;
  }
}
const unknown = rows.filter((r) => !plants.some((p) => p.scientific_name === r.scientific_name));
if (unknown.length) throw new Error(`Not in plants.json: ${unknown.map((r) => r.scientific_name).join(', ')}`);
fs.writeFileSync(paths.PLANTS_PATH, JSON.stringify(plants));
console.log(`Applied ${rows.length} checked pH rows (${changed} values changed); ph_source set on ${plants.length} plants.`);
