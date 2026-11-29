// Tests for the "Where to buy in Karachi" links (no Python, no network: the engine is stubbed).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { nurseryLinks, createNurseryLinks, _internal } = require('../src/services/nurseryLinks');
const store = require('../src/data/store');

test('the CSV loads with 85 rows, one per plant in plants.json', () => {
  assert.equal(nurseryLinks.loaded, true);
  assert.equal(nurseryLinks.rows.length, 85);
  assert.equal(nurseryLinks.count, 85);
  const catalog = new Set(store.plants.map((p) => p.scientific_name.toLowerCase()));
  for (const r of nurseryLinks.rows) assert.ok(catalog.has(r.scientific_name.toLowerCase()), r.scientific_name);
});

test('do_not_plant species never get buy links (in the CSV or in plants.json)', () => {
  const banned = new Set([
    ...nurseryLinks.rows.filter((r) => r.do_not_plant === '1').map((r) => r.scientific_name),
    ...store.plants.filter((p) => String(p.do_not_plant) === '1' || p.do_not_plant === true).map((p) => p.scientific_name),
  ]);
  assert.ok(banned.has('Conocarpus erectus'));
  for (const name of banned) {
    const info = nurseryLinks.buyInfo(name, name);
    assert.ok(info === null || info.links.length === 0, `${name} has buy links`);
  }
});

test('every allowed plant gets buy info: links (Karachi first) or a Google Maps fallback', () => {
  for (const r of nurseryLinks.rows.filter((x) => x.do_not_plant !== '1')) {
    const info = nurseryLinks.buyInfo(r.scientific_name, r.common_name);
    assert.ok(info, r.scientific_name);
    assert.ok(info.links.length > 0 || info.fallback_url.startsWith('https://www.google.com/maps/search/?api=1&query='));
    assert.equal(info.checked_on, '2026-11-28');
    const kb = info.links.map((l) => l.karachi_based);
    assert.deepEqual(kb, [...kb].sort((a, b) => Number(b) - Number(a)), 'Karachi-based links come first');
    for (const l of info.links) assert.ok(/^https:\/\//.test(l.url) && l.nursery && l.type);
  }
  const date = nurseryLinks.buyInfo('Phoenix dactylifera', 'Date palm');
  assert.equal(date.links.length, 3);
  assert.deepEqual(date.links.map((l) => l.karachi_based), [true, true, false]);
  assert.equal(date.links[1].type, 'supplier page (call to order)');
  assert.equal(nurseryLinks.buyInfo('Peltophorum pterocarpum', 'Copperpod').fallback_url,
    'https://www.google.com/maps/search/?api=1&query=Copperpod%20plant%20nursery%20Karachi');
});

test('missing CSV: buy is null and nothing throws', () => {
  const missing = createNurseryLinks(path.join(os.tmpdir(), 'no-such-dir', 'links.csv'));
  assert.equal(missing.loaded, false);
  assert.equal(missing.buyInfo('Azadirachta indica', 'Neem'), null);
});

test('CSV parser handles quotes, commas and CRLF', () => {
  const rows = _internal.parseCsv('﻿a,b\r\n"x, y","say ""hi"""\r\n\r\n');
  assert.deepEqual(rows, [{ a: 'x, y', b: 'say "hi"' }]);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nl-'));
  const file = path.join(dir, 'l.csv');
  fs.writeFileSync(file, 'scientific_name,common_name,do_not_plant,nursery_1,url_1,link_type_1,karachi_based_1\nA b,"Ab, tree",0,Shop,https://x.pk/a,product page,0\n');
  assert.equal(createNurseryLinks(file).buyInfo('A b').links[0].nursery, 'Shop');
});

test('POST /api/recommend: top-6 plants have buy, excluded plants never do', async () => {
  // Stub the engine (the real one needs the Python model); the route must only add `buy`.
  const engine = require('../src/services/hybridEngine');
  const real = engine.recommendPlants;
  engine.recommendPlants = async () => ({
    source: 'rules', site: {}, distance_km: 1, site_salinity: 1,
    recommendations: [
      { scientific_name: 'Phoenix dactylifera', common_name: 'Date palm' },
      { scientific_name: 'Peltophorum pterocarpum', common_name: 'Copperpod' },
    ],
    excluded: [{ scientific_name: 'Conocarpus erectus', common_name: 'Buttonwood', code: 'do_not_plant', reason: 'banned' }],
  });
  delete require.cache[require.resolve('../src/routes/apiRoutes')];
  const express = require('express');
  const app = express().use(express.json()).use('/api', require('../src/routes/apiRoutes'));
  const server = app.listen(0);
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/recommend`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat: 24.9, lon: 67.1, water_days: 3, space: 'medium', care: 'rarely', children_or_animals: 0 }),
    });
    const body = await res.json();
    assert.equal(res.status, 200);
    for (const p of body.recommendations) {
      assert.ok(p.buy, p.scientific_name);
      assert.ok(p.buy.links.length > 0 || p.buy.fallback_url);
    }
    assert.equal(body.recommendations[0].buy.links[0].nursery, 'PlantsNPot (Karachi)');
    for (const x of body.excluded) assert.equal(x.buy, undefined);
  } finally {
    server.close();
    engine.recommendPlants = real;
    delete require.cache[require.resolve('../src/routes/apiRoutes')];
  }
});
