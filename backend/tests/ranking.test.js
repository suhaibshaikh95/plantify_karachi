// Tests for the Stage-2 ranking (purpose first, uncapped score, no list-order ties, one plant per genus,
// more_options), the size filter, the budget filter, and safety: the Stage-1 filters still remove banned
// and (with children) poisonous plants.
// The XGBoost worker is stubbed, so no Python is needed.
const test = require('node:test');
const assert = require('node:assert/strict');
const store = require('../src/data/store');
const { mlPredictor } = require('../src/services/mlPredictor');
const { rankEligible, recommendPlants, evaluatePlant, genusOf } = require('../src/services/hybridEngine');
const { priceBands } = require('../src/services/priceBands');

const item = (name, raw, prob, pm = true, score = Math.min(100, raw)) => ({ plant: { scientific_name: name }, score, raw_score: raw, prob, purpose_match: pm });
const names = (list) => list.map((x) => x.plant.scientific_name);
const topOf = (items, opts) => rankEligible(items, opts).top;

test('raw score orders plants (capped ties broken by raw score); fewer than 3 matches: other suitable plants are added after them', () => {
  const ranked = rankEligible([item('Aaa one', 112, null, false), item('Bbb two', 101), item('Ccc three', 108)]);
  assert.deepEqual(names(ranked.top), ['Ccc three', 'Bbb two', 'Aaa one']);
  assert.deepEqual(ranked.top.map((x) => x.purpose_match), [true, true, false]);
  assert.equal(ranked.otherPurposeFill, true);
  assert.deepEqual(names(ranked.more), []);
  assert.equal(ranked.matchingCount, 2);
});

test('3 to 5 matches: no padding with other purposes', () => {
  const ranked = rankEligible([item('Aaa a', 140, null, false), item('Bbb b', 101), item('Ccc c', 99), item('Ddd d', 98)]);
  assert.deepEqual(names(ranked.top), ['Bbb b', 'Ccc c', 'Ddd d']);
  assert.equal(ranked.otherPurposeFill, false);
});

test('only suitable plants (score >= 70) are shown; with none at all the best eligible plants are, never an empty list', () => {
  const some = rankEligible([item('Aaa a', 80, null, true, 65), item('Bbb b', 75, null, false, 72), item('Ccc c', 90, null, true, 90)]);
  assert.deepEqual(names(some.top), ['Ccc c', 'Bbb b']); // 1 suitable match + 1 suitable other; the score-65 plant is not shown
  const none = rankEligible([item('Aaa a', 60, null, true, 60), item('Bbb b', 50, null, false, 50)]);
  assert.deepEqual(names(none.top), ['Aaa a', 'Bbb b']);
  assert.equal(none.belowSuitable, true);
});

test('equal scores: model probability, then scientific name (never list position)', () => {
  const ranked = topOf([item('Zzz z', 100, 0.5), item('Mmm m', 100, 0.9), item('Bbb b', 100, 0.5)]);
  assert.deepEqual(names(ranked), ['Mmm m', 'Bbb b', 'Zzz z']);
});

test('model-first mode: probability outranks raw score, but purpose match still comes first', () => {
  const ranked = topOf([item('Aaa a', 120, 0.2), item('Bbb b', 90, 0.8), item('Ccc c', 130, 0.99, false)], { modelRanks: true });
  assert.deepEqual(names(ranked), ['Bbb b', 'Aaa a', 'Ccc c']); // 2 matches < 3: the other plant is added last
});

test('at most one plant per genus in the top 6; every other matching plant with score >= 70 is a more option', () => {
  const list = [
    'Salvadora oleoides', 'Salvadora persica', 'Cordia myxa', 'Cordia gharaf', 'Ziziphus mauritiana', 'Ziziphus jujuba',
    'Azadirachta indica', 'Syzygium cumini', 'Tamarindus indica', 'Cassia fistula', 'Albizia lebbeck', 'Moringa oleifera', 'Psidium guajava',
  ].map((n, i) => item(n, 130 - i));
  list.push(item('Low score', 75, null, true, 65), item('Other purpose', 140, null, false));
  const { top, more } = rankEligible(list);
  assert.equal(top.length, 6);
  assert.equal(new Set(top.map((x) => genusOf(x.plant))).size, 6);
  assert.deepEqual(names(top), ['Salvadora oleoides', 'Cordia myxa', 'Ziziphus mauritiana', 'Azadirachta indica', 'Syzygium cumini', 'Tamarindus indica']);
  // all 7 remaining matching plants (same genus allowed), in ranking order; not the score-65 or off-purpose plant
  assert.deepEqual(names(more), ['Salvadora persica', 'Cordia gharaf', 'Ziziphus jujuba', 'Cassia fistula', 'Albizia lebbeck', 'Moringa oleifera', 'Psidium guajava']);
});

test('not enough genera: same-genus matching plants fill the top 6, the rest are more options', () => {
  const list = ['Ficus a', 'Ficus b', 'Ficus c', 'Ficus d', 'Ficus e', 'Ficus f', 'Ficus g', 'Neem x'].map((n, i) => item(n, 100 - i));
  const { top, more } = rankEligible(list);
  assert.deepEqual(names(top), ['Ficus a', 'Ficus b', 'Ficus c', 'Ficus d', 'Ficus e', 'Neem x']);
  assert.deepEqual(names(more), ['Ficus f', 'Ficus g']);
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

test('response: ranking_method, raw_score >= score, only matching plants, purpose_match_count when few match', async () => {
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
    for (const r of [...fruit.recommendations, ...fruit.more_options]) assert.ok(r.score >= 70);
    for (const r of fruit.more_options) assert.equal(r.purpose_match, true);
    assert.equal(fruit.purpose_match_count, 6 + fruit.more_options.length);
    assert.equal(fruit.few_purpose_matches, false);
    // Very salty pot: never empty; 1-2 matches or none are topped up with other suitable plants.
    for (const purpose of ['ornamental', 'carbon', 'fruit', 'shade']) {
      const salty = await recommendPlants({ ...base, site_salinity: 2, space: 'small', purpose });
      assert.ok(salty.recommendations.length > 0, `${purpose}: empty list`);
      const matches = salty.recommendations.filter((r) => r.purpose_match).length;
      assert.equal(matches, Math.min(6, salty.purpose_match_count));
      if (salty.purpose_match_count < 3) assert.equal(salty.other_purpose_fill, salty.recommendations.length > matches);
      else assert.equal(salty.recommendations.length, Math.min(6, salty.purpose_match_count));
    }
    const purposes = await Promise.all(['shade', 'fruit', 'ornamental', 'carbon'].map((purpose) => recommendPlants({ ...base, site_salinity: 0, purpose })));
    const sets = purposes.map((r) => new Set(r.recommendations.map((x) => x.scientific_name)));
    assert.ok(sets.some((s, i) => sets.some((t, j) => i !== j && [...s].some((n) => !t.has(n)))), 'different purposes give different plants');
  });
});

test('size: no medium or large tree for a pot/balcony, no large tree for a small yard', async () => {
  await withRulesOnly(async () => {
    const RANK = { small: 0, medium: 1, large: 2 };
    for (const site of store.sites.filter((_, i) => i % 13 === 0))
      for (const space of ['small', 'medium', 'large']) {
        const res = await recommendPlants({ site_id: site.site_id, site_salinity: 0, water_days: 7, space, care: 'daily', purpose: 'any', children_or_animals: 0 });
        for (const r of [...res.recommendations, ...res.more_options]) {
          const p = store.plantsBySciName.get(r.scientific_name);
          assert.ok(RANK[p.min_space] <= RANK[space], `${r.scientific_name} (${p.size_class}) for space ${space}`);
        }
        if (space === 'small') {
          const big = res.excluded.find((x) => x.code === 'size');
          assert.match(big.reason, /^space: grows to about \d+(\.\d+)? m, too big for a pot\/balcony$/);
        }
      }
  });
});

test('budget: a filter after safety; excluded with code budget; few_budget_matches when < 6 remain', async () => {
  assert.equal(priceBands.loaded, true);
  await withRulesOnly(async () => {
    const base = { site_id: store.sites[5].site_id, site_salinity: 0, water_days: 7, space: 'large', care: 'daily', purpose: 'any', children_or_animals: 0 };
    const all = await recommendPlants(base);
    assert.equal(all.budget, null);
    assert.equal(all.excluded.filter((x) => x.code === 'budget').length, 0);
    for (const [budget, allowed] of [['under_500', ['low']], ['500_2000', ['low', 'medium']]]) {
      const res = await recommendPlants({ ...base, budget });
      assert.equal(res.budget, budget);
      for (const r of [...res.recommendations, ...res.more_options]) assert.ok(allowed.includes(r.price_band), `${r.scientific_name} is ${r.price_band}`);
      const cut = res.excluded.filter((x) => x.code === 'budget');
      assert.ok(cut.length > 0);
      for (const x of cut) assert.match(x.reason, /^Above your budget( \(usually Rs .+\))?$/);
      // banned plants are removed by the safety filter first, never "for budget"
      assert.ok(cut.every((x) => Number(store.plantsBySciName.get(x.scientific_name).do_not_plant) !== 1));
    }
    const anyBudget = await recommendPlants({ ...base, budget: 'any' });
    assert.deepEqual(anyBudget.recommendations.map((r) => r.scientific_name), all.recommendations.map((r) => r.scientific_name));
    // A salty pot with under Rs 500: few plants left, flagged
    const tight = await recommendPlants({ ...base, site_salinity: 2, space: 'small', water_days: 1, budget: 'under_500' });
    assert.equal(tight.few_budget_matches, tight.recommendations.length < 6);
    // every plant has a price in the response
    for (const r of all.recommendations) assert.ok(r.price_band && r.typical_sapling_price_pkr);
  });
});

test('shrubs are not a shade match', async () => {
  const { purposeMatch } = require('../src/services/hybridEngine');
  const shrub = store.plants.find((p) => p.size_class === 'shrub' && Number(p.purpose_shade) === 1);
  assert.ok(shrub, 'a shrub marked purpose_shade exists in the data');
  assert.equal(purposeMatch(shrub, 'shade'), false);
  assert.equal(purposeMatch(shrub, 'any'), true);
  await withRulesOnly(async () => {
    const res = await recommendPlants({ site_id: store.sites[0].site_id, site_salinity: 2, water_days: 1, space: 'small', care: 'rarely', purpose: 'shade', children_or_animals: 0 });
    for (const r of res.recommendations) if (r.size_class === 'shrub') assert.equal(r.purpose_match, false);
  });
});

test('pH: plants proven in Karachi get at least 0.8; Neem uses the checked range up to pH 8.5', () => {
  const neem = store.plantsBySciName.get('Azadirachta indica');
  assert.equal(neem.ph_abs_max, 8.5);
  assert.match(neem.ph_source, /USDA Forest Service/);
  const site = { ...store.sites.find((x) => x.ph >= 8.2), site_salinity: 0, water_days: 7, space: 'large', care: 'daily', purpose: 'shade', children_or_animals: 0 };
  assert.ok(evaluatePlant(site, neem).sub.ph >= 0.8);
  const unproven = store.plants.find((p) => Number(p.proven_in_karachi) !== 1 && Number(p.do_not_plant) !== 1 && p.ph_opt_max < 7);
  if (unproven) {
    const r = evaluatePlant(site, unproven);
    if (!r.removed) assert.ok(r.sub.ph < 0.8);
  }
});

test('low-confidence traits: score x 0.95 and flagged', () => {
  const low = store.plants.find((p) => String(p.trait_confidence).toLowerCase() === 'low' && Number(p.do_not_plant) !== 1);
  const site = { ...store.sites[0], site_salinity: 0, water_days: 7, space: 'large', care: 'daily', purpose: 'any', children_or_animals: 0 };
  const r = evaluatePlant(site, low);
  if (!r.removed) {
    assert.equal(r.estimated_traits, true);
    const sure = evaluatePlant(site, { ...low, trait_confidence: 'medium' });
    assert.ok(Math.abs(r.raw_score - sure.raw_score * 0.95) < 0.11);
  }
});

test('budget leaves nothing: the 3 cheapest suitable plants are shown and flagged', async () => {
  await withRulesOnly(async () => {
    // Find a scenario where under_500 leaves no plant at all.
    let found = null;
    for (const site of store.sites)
      for (const purpose of ['fruit', 'ornamental']) {
        const body = { site_id: site.site_id, site_salinity: 0, water_days: 7, space: 'large', care: 'daily', purpose, children_or_animals: 0, budget: 'under_500' };
        const res = await recommendPlants(body);
        if (res.budget_relaxed) {
          found = res;
          break;
        }
      }
    if (!found) return; // no such scenario in the data: nothing to check
    assert.ok(found.recommendations.length > 0 && found.recommendations.length <= 3);
    const prices = found.recommendations.map((r) => priceBands.lowPrice(r.scientific_name));
    assert.deepEqual(prices, [...prices].sort((a, b) => a - b));
    assert.ok(found.recommendations.every((r) => !found.excluded.some((x) => x.scientific_name === r.scientific_name)));
  });
});
