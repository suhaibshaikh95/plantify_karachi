// Tests for the Stage-2 ranking (purpose first, uncapped score, no list-order ties, max 2 palms)
// and for safety: the Stage-1 filters still remove banned and (with children) poisonous plants.
// The XGBoost worker is stubbed, so no Python is needed.
const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../src/data/store');
const { mlPredictor } = require('../src/services/mlPredictor');
const { rankEligible, recommendPlants, evaluatePlant, isPalm } = require('../src/services/hybridEngine');

const item = (name, raw, prob, pm = true) => ({ plant: { scientific_name: name }, raw_score: raw, prob, purpose_match: pm });
const names = (list) => list.map((x) => x.plant.scientific_name);

test('purpose match first, then raw score; capped ties are broken by raw score, not list order', () => {
  const ranked = rankEligible([
    item('Aaa one', 112, null, false),
    item('Bbb two', 101),
    item('Ccc three', 108),
  ]);
  assert.deepEqual(names(ranked), ['Ccc three', 'Bbb two', 'Aaa one']);
});

test('equal scores: model probability, then scientific name (never list position)', () => {
  const ranked = rankEligible([item('Zzz z', 100, 0.5), item('Mmm m', 100, 0.9), item('Bbb b', 100, 0.5)]);
  assert.deepEqual(names(ranked), ['Mmm m', 'Bbb b', 'Zzz z']);
});

test('model-first mode: probability outranks raw score, but purpose match still comes first', () => {
  const ranked = rankEligible([item('Aaa a', 120, 0.2), item('Bbb b', 90, 0.8), item('Ccc c', 130, 0.99, false)], { modelRanks: true });
  assert.deepEqual(names(ranked), ['Bbb b', 'Aaa a', 'Ccc c']);
});

test('at most 2 palms in the top 6', () => {
  const palms = ['Phoenix dactylifera', 'Cocos nucifera', 'Roystonea regia', 'Washingtonia robusta'].map((n, i) => item(n, 130 - i));
  const trees = ['Azadirachta indica', 'Syzygium cumini', 'Tamarindus indica', 'Cassia fistula', 'Albizia lebbeck'].map((n, i) => item(n, 110 - i));
  const ranked = rankEligible([...palms, ...trees]);
  assert.equal(ranked.length, 6);
  assert.equal(ranked.filter((x) => isPalm(x.plant)).length, 2);
  assert.deepEqual(names(ranked).slice(0, 2), ['Phoenix dactylifera', 'Cocos nucifera']);
});

// ---------------------------------------------------------------- full engine (model stubbed)
async function withRulesOnly(fn) {
  const real = mlPredictor.predictBatch;
  mlPredictor.predictBatch = async () => ({ source: 'rules_fallback', probabilities: null });
  try {
    return await fn();
  } finally {
    mlPredictor.predictBatch = real;
  }
}

test('safety: no banned plant, and no poisonous plant when children or animals use the site', async () => {
  await withRulesOnly(async () => {
    for (const site of store.sites.filter((_, i) => i % 7 === 0))
      for (const purpose of ['any', 'shade', 'fruit', 'ornamental', 'carbon'])
        for (const children_or_animals of [0, 1]) {
          const res = await recommendPlants({ site_id: site.site_id, site_salinity: 0, water_days: 7, space: 'large', care: 'daily', purpose, children_or_animals });
          for (const r of res.recommendations) {
            const p = store.plantsBySciName.get(r.scientific_name);
            assert.notEqual(Number(p.do_not_plant), 1, `${r.scientific_name} is banned`);
            if (children_or_animals) assert.notEqual(Number(p.poisonous), 1, `${r.scientific_name} is poisonous`);
            assert.equal(evaluatePlant({ ...site, site_salinity: 0, water_days: 7, space: 'large', care: 'daily', purpose, children_or_animals }, p).removed, false);
          }
        }
  });
});

test('response: ranking_method, raw_score >= score, purpose_match, and the fill note when few plants match', async () => {
  await withRulesOnly(async () => {
    const base = { site_id: store.sites[0].site_id, water_days: 3, space: 'medium', care: 'rarely', children_or_animals: 0 };
    const fruit = await recommendPlants({ ...base, site_salinity: 0, purpose: 'fruit' });
    assert.equal(fruit.ranking_method, 'rules+purpose (model offline)');
    assert.equal(fruit.recommendations.length, 6);
    for (const r of fruit.recommendations) {
      assert.ok(r.raw_score >= r.score);
      assert.ok(r.score <= 100);
      assert.equal(r.purpose_match, true);
      assert.equal(Number(store.plantsBySciName.get(r.scientific_name).purpose_fruit), 1);
    }
    // Very salty site + a purpose few salt-tolerant plants serve: the list is filled and flagged.
    const salty = await recommendPlants({ ...base, site_salinity: 2, purpose: 'ornamental' });
    if (salty.recommendations.some((r) => !r.purpose_match)) {
      assert.equal(salty.few_purpose_matches, true);
      const firstMiss = salty.recommendations.findIndex((r) => !r.purpose_match);
      assert.ok(salty.recommendations.slice(firstMiss).every((r) => !r.purpose_match), 'matching plants come first');
    }
    const purposes = await Promise.all(['shade', 'fruit', 'ornamental', 'carbon'].map((purpose) => recommendPlants({ ...base, site_salinity: 0, purpose })));
    const sets = purposes.map((r) => new Set(r.recommendations.map((x) => x.scientific_name)));
    assert.ok(sets.some((s, i) => sets.some((t, j) => i !== j && [...s].some((n) => !t.has(n)))), 'different purposes give different plants');
  });
});
