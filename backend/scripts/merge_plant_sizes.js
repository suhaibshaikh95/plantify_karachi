#!/usr/bin/env node
/**
 * Copies the size data from assets/data/plant_size_classes.csv (the source) into assets/data/plants.json:
 *   size_class       shrub | small_tree | medium_tree | large_tree
 *   typical_height_m typical mature height in metres (estimated, horticultural references)
 *   min_space        small | medium | large: the smallest space the plant fits
 *   min_space_rank   0 | 1 | 2 (min_space as a number: a model feature)
 * Run after editing the CSV:  node scripts/merge_plant_sizes.js
 */
const fs = require('fs');
const paths = require('../src/config/paths');
const { _internal } = require('../src/services/nurseryLinks');

const RANK = { small: 0, medium: 1, large: 2 };
const plants = JSON.parse(fs.readFileSync(paths.PLANTS_PATH, 'utf8'));
const rows = _internal.parseCsv(fs.readFileSync(paths.SIZE_CLASSES_PATH, 'utf8'));
const bySci = new Map(rows.map((r) => [r.scientific_name, r]));
const missing = [];
for (const p of plants) {
  const r = bySci.get(p.scientific_name);
  if (!r || !(r.min_space in RANK)) {
    missing.push(p.scientific_name);
    continue;
  }
  p.size_class = r.size_class;
  p.typical_height_m = Number(r.typical_height_m);
  p.min_space = r.min_space;
  p.min_space_rank = RANK[r.min_space];
}
fs.writeFileSync(paths.PLANTS_PATH, JSON.stringify(plants));
console.log(`Merged size data into ${plants.length - missing.length} of ${plants.length} plants.${missing.length ? ` Missing: ${missing.join(', ')}` : ''}`);
if (missing.length) process.exit(1);
