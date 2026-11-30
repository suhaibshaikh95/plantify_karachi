#!/usr/bin/env node
/**
 * Diversity check: do different users get different, sensible plants?
 *
 *   npm run check:diversity                  runs the current engine + model, writes tests/diversity_after.json
 *                                            and tests/diversity_results.md (before vs after)
 *   node scripts/diversity_check.js --label before   saves tests/diversity_before.json instead
 *
 * Grid (112,320 recommendations per budget): 104 sites x water 1/2/3/5/7 x space small/medium/large
 * x care rarely/few_times_week/daily x purpose shade/ornamental/fruit/carbon x children 0/1
 * x salt signs none / crust / three signs. The same grid runs for budget null (all statistics) and,
 * when the backend supports budgets, for under_500 and 500_2000 (budget checks).
 * Every request goes through recommendPlants(), exactly like POST /api/recommend.
 * Results from the first ranking fix are kept in tests/diversity_results_fix1.md.
 */
const fs = require('fs');
const path = require('path');
const store = require('../src/data/store');
const { recommendPlants } = require('../src/services/hybridEngine');
const { mlPredictor } = require('../src/services/mlPredictor');

const TESTS = path.join(__dirname, '..', 'tests');
const DATA = path.join(__dirname, '..', 'assets', 'data');
const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const label = arg('label', 'after');

const WATER = [1, 2, 3, 5, 7];
const SPACE = ['small', 'medium', 'large'];
const CARE = ['rarely', 'few_times_week', 'daily'];
const PURPOSES = ['shade', 'ornamental', 'fruit', 'carbon'];
const CHILDREN = [0, 1];
const SALT = { none: {}, crust: { crust: true }, three_signs: { crust: true, borewell: true, burnt: true } };
const BUDGET_ALLOWED = { under_500: ['low'], '500_2000': ['low', 'medium'] };
const pct = (x) => `${(100 * x).toFixed(1)}%`;

// Read independently of the backend, so the "before" run can be checked against the same data.
function readCsv(file) {
  try {
    const { _internal } = require('../src/services/nurseryLinks');
    return _internal.parseCsv(fs.readFileSync(path.join(DATA, file), 'utf8'));
  } catch {
    return [];
  }
}
const sizeOf = new Map(readCsv('plant_size_classes.csv').map((r) => [r.scientific_name, r]));
const priceOf = new Map(readCsv('plant_price_bands.csv').map((r) => [r.scientific_name, r]));
const genus = (n) => n.split(' ')[0];

async function main() {
  const t0 = Date.now();
  const modelOk = await mlPredictor.init();
  console.log(`Model: ${modelOk ? 'loaded' : 'NOT loaded (rule ranking only)'}; label: ${label}`);
  const probe = await recommendPlants({ site_id: 0, water_days: 3, space: 'small', care: 'rarely', purpose: 'shade', children_or_animals: 0, budget: 'under_500' });
  const budgetSupported = probe.excluded.some((x) => x.code === 'budget') || 'few_budget_matches' in probe;
  const budgets = budgetSupported ? [null, 'under_500', '500_2000'] : [null];

  const tops = new Map(); // scenario key (budget null) -> sorted top-6 names
  const counts = new Map();
  const countsWithMore = new Map(); // top 6 + more_options (all other matching plants with score >= 70)
  const overlapBySpace = { small: [0, 0], medium: [0, 0], large: [0, 0] };
  const everEligible = new Set();
  const purposeHits = Object.fromEntries(PURPOSES.map((p) => [p, { match: 0, total: 0, matchRich: 0, totalRich: 0 }]));
  const fruitOrn = { fruit: new Map(), ornamental: new Map() }; // non-saline sites, water >= 5
  const sources = {};
  let runs = 0;
  let unsafe = 0;
  let sizeMismatch = 0;
  let overBudget = 0;
  let budgetRelaxed = 0; // runs where nothing fit the budget and the 3 cheapest suitable plants were shown
  let emptyRuns = 0;
  let allRuns = 0;
  let lowScoreCards = 0; // cards (top 6 + more) whose rule score is below 70
  let shrubShade = 0; // shrubs counted as a shade match
  const neem = { hit: 0, runs: 0 }; // Neem in the top 6: non-saline shade, medium/large space, no budget
  let budgetRuns = 0;
  let fewBudget = 0;
  let overlapSum = 0;
  let overlapPairs = 0;
  let rankingMethod = '';
  const SPACE_RANK = { small: 0, medium: 1, large: 2 };

  for (const budget of budgets)
    for (const site of store.sites)
      for (const water_days of WATER)
        for (const space of SPACE)
          for (const care of CARE)
            for (const children_or_animals of CHILDREN)
              for (const [saltName, salt_signs] of Object.entries(SALT)) {
                const byPurpose = {};
                for (const purpose of PURPOSES) {
                  const body = { site_id: site.site_id, salt_signs, water_days, space, care, purpose, children_or_animals, budget };
                  const res = await recommendPlants(body);
                  rankingMethod = res.ranking_method || rankingMethod;
                  const top = res.recommendations.map((r) => r.scientific_name);

                  // Checks on every run (all budgets)
                  allRuns += 1;
                  if (!top.length) emptyRuns += 1;
                  if (res.budget_relaxed) budgetRelaxed += 1;
                  for (const r of [...res.recommendations, ...(res.more_options || [])]) {
                    if (typeof r.score === 'number' && r.score < 70) lowScoreCards += 1;
                    if (purpose === 'shade' && r.purpose_match !== false && sizeOf.get(r.scientific_name)?.size_class === 'shrub') shrubShade += 1;
                  }
                  for (const n of top) {
                    const p = store.plantsBySciName.get(n);
                    if (Number(p.do_not_plant) === 1 || (children_or_animals && Number(p.poisonous) === 1)) unsafe += 1;
                    const min = sizeOf.get(n)?.min_space;
                    if (min && SPACE_RANK[min] > SPACE_RANK[space]) sizeMismatch += 1;
                    const band = priceOf.get(n)?.price_band;
                    if (budget && band && !BUDGET_ALLOWED[budget].includes(band) && !res.budget_relaxed) overBudget += 1;
                  }
                  if (budget) {
                    budgetRuns += 1;
                    if (res.few_budget_matches) fewBudget += 1;
                    continue; // all other statistics use budget = null
                  }

                  runs += 1;
                  if (purpose === 'shade' && space !== 'small' && saltName === 'none' && Number(site.site_salinity_default) === 0) {
                    neem.runs += 1;
                    if (top.includes('Azadirachta indica')) neem.hit += 1;
                  }
                  sources[res.source] = (sources[res.source] || 0) + 1;
                  byPurpose[purpose] = top;
                  tops.set([site.site_id, water_days, space, care, purpose, children_or_animals, saltName].join('|'), [...top].sort().join(', '));
                  for (const n of top) counts.set(n, (counts.get(n) || 0) + 1);
                  for (const n of [...top, ...(res.more_options || []).map((r) => r.scientific_name)]) countsWithMore.set(n, (countsWithMore.get(n) || 0) + 1);
                  const excludedNames = new Set(res.excluded.map((x) => x.scientific_name));
                  let matchingEligible = 0;
                  for (const p of store.plants) {
                    if (excludedNames.has(p.scientific_name)) continue;
                    everEligible.add(p.scientific_name);
                    if (Number(p[`purpose_${purpose}`]) === 1) matchingEligible += 1;
                  }
                  const m = top.filter((n) => Number(store.plantsBySciName.get(n)[`purpose_${purpose}`]) === 1).length;
                  const h = purposeHits[purpose];
                  h.match += m;
                  h.total += top.length;
                  if (matchingEligible >= 6) {
                    h.matchRich += m;
                    h.totalRich += top.length;
                  }
                  if ((purpose === 'fruit' || purpose === 'ornamental') && Number(site.site_salinity_default) === 0 && saltName === 'none' && water_days >= 5) {
                    const key = top.join(', ');
                    fruitOrn[purpose].set(key, (fruitOrn[purpose].get(key) || 0) + 1);
                  }
                }
                if (Object.keys(byPurpose).length === PURPOSES.length)
                  for (let i = 0; i < PURPOSES.length; i += 1)
                    for (let j = i + 1; j < PURPOSES.length; j += 1) {
                      const b = new Set(byPurpose[PURPOSES[j]]);
                      const o = byPurpose[PURPOSES[i]].filter((n) => b.has(n)).length;
                      overlapSum += o;
                      overlapPairs += 1;
                      overlapBySpace[space][0] += o;
                      overlapBySpace[space][1] += 1;
                    }
              }

  // How often the list changes when ONLY one answer changes (all pairs of values of that answer).
  const dims = { water: [1, WATER], space: [2, SPACE], care: [3, CARE], purpose: [4, PURPOSES] };
  const changeRate = {};
  for (const [dim, [idx, values]] of Object.entries(dims)) {
    let changed = 0;
    let pairs = 0;
    for (const [key, list] of tops) {
      const parts = key.split('|');
      if (String(parts[idx]) !== String(values[0])) continue; // visit each group once, from its first value
      const group = values.map((v) => tops.get([...parts.slice(0, idx), v, ...parts.slice(idx + 1)].join('|')));
      for (let i = 0; i < group.length; i += 1)
        for (let j = i + 1; j < group.length; j += 1) {
          pairs += 1;
          if (group[i] !== group[j]) changed += 1;
        }
      void list;
    }
    changeRate[dim] = pairs ? changed / pairs : 0;
  }

  const name = (n) => `${store.plantsBySciName.get(n).common_name} (${n})`;
  const banned = store.plants.filter((p) => Number(p.do_not_plant) === 1).map((p) => p.scientific_name);
  const never = store.plants.map((p) => p.scientific_name).filter((n) => !counts.has(n) && !banned.includes(n));
  const neverEligibleToo = never.filter((n) => !everEligible.has(n));
  const commonList = (m) => {
    const total = [...m.values()].reduce((a, b) => a + b, 0);
    const [list, c] = [...m.entries()].sort((a, b) => b[1] - a[1])[0] || ['-', 0];
    return { list, share: total ? c / total : 0, distinct: m.size, runs: total };
  };

  const result = {
    label,
    date: new Date().toISOString().slice(0, 10),
    ranking_method: rankingMethod,
    budget_supported: budgetSupported,
    runs,
    budget_runs: budgetRuns,
    sources,
    purpose_match: Object.fromEntries(PURPOSES.map((p) => [p, purposeHits[p].match / purposeHits[p].total])),
    purpose_match_when_6_eligible: Object.fromEntries(PURPOSES.map((p) => [p, purposeHits[p].totalRich ? purposeHits[p].matchRich / purposeHits[p].totalRich : null])),
    avg_overlap_between_purposes: overlapSum / overlapPairs,
    avg_overlap_by_space: Object.fromEntries(Object.entries(overlapBySpace).map(([k, [a, b]]) => [k, b ? a / b : null])),
    never_in_top6_or_more_options: store.plants.map((p) => p.scientific_name).filter((n) => !countsWithMore.has(n) && !banned.includes(n)).map(name),
    change_rate: changeRate,
    never_recommended: never.map(name),
    never_recommended_but_eligible: never.filter((n) => everEligible.has(n)).map(name),
    never_eligible: neverEligibleToo.map(name),
    share_of_eligible_plants_recommended: [...everEligible].filter((n) => counts.has(n)).length / everEligible.size,
    distinct_top6_lists: new Set(tops.values()).size,
    top10: [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([n, c]) => ({ plant: name(n), share: c / runs })),
    fruit_nonsaline_water5: commonList(fruitOrn.fruit),
    ornamental_nonsaline_water5: commonList(fruitOrn.ornamental),
    size_mismatches: sizeMismatch,
    over_budget: overBudget,
    budget_relaxed_runs: budgetRelaxed,
    empty_runs: emptyRuns,
    all_runs: allRuns,
    low_score_cards: lowScoreCards,
    shrub_shade_matches: shrubShade,
    neem_share_nonsaline_shade: neem.runs ? neem.hit / neem.runs : 0,
    few_budget_matches_share: budgetRuns ? fewBudget / budgetRuns : null,
    unsafe_recommendations: unsafe,
    seconds: Math.round((Date.now() - t0) / 1000),
  };
  fs.writeFileSync(path.join(TESTS, `diversity_${label}.json`), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({ ...result, top10: undefined }, null, 2));
  writeMarkdown();
  process.exit(0);
}

function writeMarkdown() {
  const read = (l) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(TESTS, `diversity_${l}.json`), 'utf8'));
    } catch {
      return null;
    }
  };
  const cols = [read('before'), read('after')].filter(Boolean);
  if (!cols.length) return;
  const row = (title, f) => `| ${title} | ${cols.map((c) => f(c)).join(' | ')} |`;
  const list = (items) => (items.length ? items.join('; ') : 'none');
  const lines = [
    '# Recommendation diversity check',
    '',
    'Generated by `npm run check:diversity` (`backend/scripts/diversity_check.js`). Every site (104) x water',
    '1/2/3/5/7 days x space small/medium/large x care rarely/few times a week/daily x purpose',
    'shade/ornamental/fruit/carbon x children 0/1 x salt signs none/crust/three signs = 112,320',
    'recommendations with no budget; the same grid runs again for each budget (under Rs 500, Rs 500–2,000).',
    '**before** = commit 1b39e48 (size, bonus, genus and budget changes); **after** = fix 3 (rule score on cards, no empty lists, pH data, shrubs not shade).',
    'Earlier results: `diversity_results_fix1.md` (purpose first) and `diversity_results_fix2.md` (size, budget, genus).',
    '',
    `| | ${cols.map((c) => `**${c.label}** (${c.date})`).join(' | ')} |`,
    `|---|${cols.map(() => '---').join('|')}|`,
    row('Ranking', (c) => c.ranking_method),
    row('Runs (no budget / with a budget)', (c) => `${c.runs.toLocaleString('en')} / ${c.budget_runs.toLocaleString('en')}`),
    ...['shade', 'ornamental', 'fruit', 'carbon'].map((p) =>
      row(`Top 6 matching "${p}" (when ≥ 6 matching plants are eligible)`, (c) => `${pct(c.purpose_match[p])} (${c.purpose_match_when_6_eligible[p] === null ? '-' : pct(c.purpose_match_when_6_eligible[p])})`),
    ),
    row('Average overlap between two purposes', (c) => `${c.avg_overlap_between_purposes.toFixed(2)} of 6`),
    row('… for pot/balcony / small yard / open land', (c) => (c.avg_overlap_by_space ? ['small', 'medium', 'large'].map((k) => c.avg_overlap_by_space[k].toFixed(2)).join(' / ') : '-')),
    row('List changes when only **space** changes', (c) => pct(c.change_rate.space)),
    row('List changes when only **care** changes', (c) => pct(c.change_rate.care)),
    row('List changes when only **water** changes', (c) => pct(c.change_rate.water)),
    row('List changes when only **purpose** changes', (c) => pct(c.change_rate.purpose)),
    row('Plants never recommended (excl. 4 do-not-plant)', (c) => String(c.never_recommended.length)),
    row('… of which eligible at least once', (c) => String(c.never_recommended_but_eligible.length)),
    row('Never in the top 6 **or** the "more plants" list', (c) => (c.never_in_top6_or_more_options ? String(c.never_in_top6_or_more_options.length) : '-')),
    row('Eligible plants recommended at least once', (c) => pct(c.share_of_eligible_plants_recommended)),
    row('Distinct top-6 lists', (c) => c.distinct_top6_lists.toLocaleString('en')),
    row('Fruit, non-saline, water ≥ 5: most common top 6', (c) => `${pct(c.fruit_nonsaline_water5.share)} of runs (${c.fruit_nonsaline_water5.distinct} different lists)`),
    row('Ornamental, non-saline, water ≥ 5: most common top 6', (c) => `${pct(c.ornamental_nonsaline_water5.share)} of runs (${c.ornamental_nonsaline_water5.distinct} different lists)`),
    row('Plants too big for the space (medium/large tree for a pot, large tree for a yard)', (c) => String(c.size_mismatches)),
    row('Plants above the chosen budget', (c) => (c.budget_supported ? String(c.over_budget) : 'budget ignored')),
    row('Runs where nothing fit the budget (3 cheapest suitable shown instead)', (c) => (c.budget_relaxed_runs === undefined ? '-' : c.budget_relaxed_runs.toLocaleString('en'))),
    row('Runs with an **empty** list (all budgets)', (c) => (c.empty_runs === undefined ? '-' : `${c.empty_runs.toLocaleString('en')} (${pct(c.empty_runs / c.all_runs)})`)),
    row('Cards with a rule score below 70', (c) => (c.low_score_cards === undefined ? '-' : c.low_score_cards.toLocaleString('en'))),
    row('Shrubs counted as a shade match', (c) => (c.shrub_shade_matches === undefined ? '-' : c.shrub_shade_matches.toLocaleString('en'))),
    row('Neem in the top 6 (non-saline shade, yard or open land)', (c) => (c.neem_share_nonsaline_shade === undefined ? '-' : pct(c.neem_share_nonsaline_shade))),
    row('Banned or (with children) poisonous plants', (c) => String(c.unsafe_recommendations)),
    '',
    ...cols.flatMap((c) => [
      `## ${c.label}: details`,
      '',
      `**Never recommended (${c.never_recommended.length}):** ${list(c.never_recommended)}`,
      '',
      ...(c.never_in_top6_or_more_options ? [`**Never in the top 6 or the "more plants" list (${c.never_in_top6_or_more_options.length}):** ${list(c.never_in_top6_or_more_options)}`, ''] : []),
      `**Never eligible (no answer combination lets them pass the filters):** ${list(c.never_eligible)}`,
      '',
      `**Fruit, non-saline sites, water ≥ 5, most common top 6:** ${c.fruit_nonsaline_water5.list}`,
      '',
      `**Ornamental, same conditions:** ${c.ornamental_nonsaline_water5.list}`,
      '',
      '**10 most frequent plants:** ' + c.top10.map((t) => `${t.plant} ${pct(t.share)}`).join('; '),
      '',
    ]),
  ];
  const after = cols.find((c) => c.label === 'after');
  if (after) {
    const ok = (b) => (b ? 'PASS' : 'FAIL');
    const rich = Object.values(after.purpose_match_when_6_eligible).filter((v) => v !== null);
    lines.push(
      '## Acceptance (after)',
      '',
      `- ${ok(after.size_mismatches === 0)}: no medium/large tree for space = small, no large tree for space = medium (${after.size_mismatches})`,
      `- ${ok(after.never_recommended.length < 25)}: fewer than 25 plants never recommended, excluding the 4 do-not-plant species (${after.never_recommended.length})`,
      `- ${ok(after.change_rate.space >= 0.5)}: changing space alone changes the list in ≥ 50% of cases (${pct(after.change_rate.space)})`,
      `- ${ok(rich.every((v) => v >= 0.8))}: purpose match ≥ 80% for every purpose when ≥ 6 matching plants are eligible`,
      `- ${ok(after.avg_overlap_between_purposes <= 2)}: average overlap between purposes ≤ 2 (${after.avg_overlap_between_purposes.toFixed(2)})`,
      `- ${ok(after.unsafe_recommendations === 0)}: no banned or poisonous plant recommended`,
      `- ${ok(after.budget_supported && after.over_budget === 0)}: no plant above the chosen budget (${after.over_budget} in ${after.budget_runs.toLocaleString('en')} runs; runs where nothing fit and the 3 cheapest were shown are reported above)`,
      `- ${ok(after.empty_runs === 0)}: no run with an empty list (${after.empty_runs})`,
      `- ${ok(after.low_score_cards === 0)}: no card with a rule score below 70 (${after.low_score_cards})`,
      `- ${ok(after.neem_share_nonsaline_shade >= 0.5)}: Neem in the top 6 in ≥ 50% of non-saline shade runs on a yard or open land (${pct(after.neem_share_nonsaline_shade)})`,
      `- ${ok(after.shrub_shade_matches === 0)}: no shrub counted as a shade match (${after.shrub_shade_matches})`,
      '',
    );
  }
  fs.writeFileSync(path.join(TESTS, 'diversity_results.md'), lines.join('\n'));
  console.log('Saved tests/diversity_results.md');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
