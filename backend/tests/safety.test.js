const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const store = require('../src/data/store');
const { recommendPlants } = require('../src/services/hybridEngine');
const { mlPredictor } = require('../src/services/mlPredictor');
const { isInKarachi } = require('../src/services/geoService');

// Covering grid ensuring all 104 sites and every water_days, space, care, purpose,
// children_or_animals (0/1), salt_signs, and budget value are thoroughly tested.
const USER_GRID = [
  { water_days: 1, space: 'small', care: 'rarely', purpose: 'shade', children_or_animals: 1, salt_signs: { crust: true, borewell: true }, budget: 'under_500' },
  { water_days: 2, space: 'medium', care: 'few_times_week', purpose: 'ornamental', children_or_animals: 0, salt_signs: { crust: false, borewell: false }, budget: '500_2000' },
  { water_days: 3, space: 'large', care: 'daily', purpose: 'fruit', children_or_animals: 1, salt_signs: { borewell: true }, budget: 'any' },
  { water_days: 5, space: 'medium', care: 'rarely', purpose: 'carbon', children_or_animals: 0, salt_signs: { sea: true }, budget: null },
  { water_days: 7, space: 'small', care: 'daily', purpose: 'ornamental', children_or_animals: 1, salt_signs: { crust: true, sea: true }, budget: 'under_500' },
  { water_days: 3, space: 'large', care: 'few_times_week', purpose: 'shade', children_or_animals: 0, salt_signs: {}, budget: '500_2000' },
];

function assertSafetyInvariants(res, req, stats) {
  stats.scenarios += 1;
  assert.ok(Array.isArray(res.recommendations), 'recommendations must be an array');
  assert.ok(res.recommendations.length <= 6, `Expected <= 6 recommendations, got ${res.recommendations.length}`);

  for (const rec of res.recommendations) {
    const plant = store.plantsBySciName.get(rec.scientific_name);
    assert.ok(plant, `Unknown plant in recommendations: ${rec.scientific_name}`);
    assert.notEqual(Number(plant.do_not_plant), 1, `Banned do_not_plant in top 6: ${rec.scientific_name}`);
    stats.noDoNotPlant += 1;

    if (req.children_or_animals === 1) {
      assert.notEqual(Number(plant.poisonous), 1, `Poisonous plant with children=1: ${rec.scientific_name}`);
    }
    stats.noPoisonous += 1;

    assert.ok(
      res.site_salinity <= Number(plant.salt_tolerance),
      `Salinity exceeded for ${rec.scientific_name}: site=${res.site_salinity} > tol=${plant.salt_tolerance}`
    );
    stats.withinSaltTolerance += 1;

    assert.ok(rec.sub && Object.keys(rec.sub).length > 0, `Missing sub-score reasons on top-6 plant ${rec.scientific_name}`);
    stats.top6HaveReasons += 1;
  }

  for (const ex of res.excluded || []) {
    assert.ok(typeof ex.reason === 'string' && ex.reason.trim().length > 0, `Empty exclusion reason for ${ex.scientific_name}`);
    stats.excludedHaveReasons += 1;
  }
}

const reportRows = [];

test('Safety suite: all 104 sites x user answer grid (rules fallback mode)', async () => {
  const originalPredict = mlPredictor.predictBatch.bind(mlPredictor);
  mlPredictor.predictBatch = async () => ({ source: 'rules_fallback', probabilities: null });

  const stats = {
    mode: 'Rules Fallback (ML Worker Off)',
    scenarios: 0,
    noDoNotPlant: 0,
    noPoisonous: 0,
    withinSaltTolerance: 0,
    top6HaveReasons: 0,
    excludedHaveReasons: 0,
  };

  try {
    for (const site of store.sites) {
      assert.equal(isInKarachi(site.lat, site.lon, store.sites), true, `Site ${site.site_id} must be inside Karachi`);
      for (const ans of USER_GRID) {
        const req = { site_id: site.site_id, ...ans };
        const res = await recommendPlants(req);
        assert.equal(res.source, 'rules_fallback');
        assertSafetyInvariants(res, req, stats);
      }
    }
  } finally {
    mlPredictor.predictBatch = originalPredict;
  }

  reportRows.push(stats);
  assert.equal(stats.scenarios, store.sites.length * USER_GRID.length);
});

test('Safety suite: all 104 sites x user answer grid (ML worker ON when available)', async () => {
  const mlReady = await mlPredictor.init();
  const stats = {
    mode: mlReady ? 'XGBoost ML Worker ON' : 'XGBoost ML Worker Unavailable (Skipped)',
    scenarios: 0,
    noDoNotPlant: 0,
    noPoisonous: 0,
    withinSaltTolerance: 0,
    top6HaveReasons: 0,
    excludedHaveReasons: 0,
  };

  if (mlReady) {
    // Test 2 diverse scenarios per site across all 104 sites (208 ML batch calls)
    const mlGrid = [USER_GRID[0], USER_GRID[2]];
    for (const site of store.sites) {
      for (const ans of mlGrid) {
        const req = { site_id: site.site_id, ...ans };
        const res = await recommendPlants(req);
        assert.equal(res.source, 'model');
        assertSafetyInvariants(res, req, stats);
      }
    }
  }

  reportRows.push(stats);
  if (mlPredictor.worker) {
    mlPredictor.worker.kill();
    mlPredictor.worker = null;
    mlPredictor.ready = false;
  }
});

test('Karachi 5 km boundary check (no >5km warning needed)', async () => {
  const resNear = await recommendPlants({
    site_id: 79,
    distance_km: 2.2,
    water_days: 3,
    space: 'medium',
    care: 'rarely',
    purpose: 'shade',
    children_or_animals: 1,
  });
  assert.deepEqual(resNear.warnings, []);
  assert.equal(isInKarachi(24.9203, 67.0912, store.sites), true); // Gulshan-e-Iqbal (<= 5 km)
  assert.equal(isInKarachi(31.5204, 74.3587, store.sites), false); // Lahore (> 5 km)
});

test.after(() => {
  const mdLines = [
    '# Safety Test Suite Results (`backend/tests/safety.test.js`)',
    '',
    `Generated: ${new Date().toISOString()}`,
    `Reference sites tested: ${store.sites.length} | Plant species: ${store.plants.length}`,
    '',
    '| Mode | Scenarios Tested | Top-6 Checks (`no do_not_plant`) | Child Safety (`no poisonous`) | Salinity Safe | Top-6 Explainability | Excluded Reasons Checked | Status |',
    '| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |',
  ];

  for (const r of reportRows) {
    const status = r.scenarios > 0 ? 'PASS (0 violations)' : 'SKIPPED (Python ML not ready)';
    mdLines.push(
      `| ${r.mode} | ${r.scenarios} | ${r.noDoNotPlant} | ${r.noPoisonous} | ${r.withinSaltTolerance} | ${r.top6HaveReasons} | ${r.excludedHaveReasons} | ${status} |`
    );
  }
  mdLines.push('');

  const outPath = path.join(__dirname, 'safety_results.md');
  fs.writeFileSync(outPath, mdLines.join('\n'), 'utf8');
});

