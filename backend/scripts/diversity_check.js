#!/usr/bin/env node
/**
 * Diversity check: does the recommender give different users different plants?
 *
 *   npm run check:diversity                      runs the current engine + model and writes
 *                                                tests/diversity_after.json and tests/diversity_results.md
 *   node scripts/diversity_check.js --label before   (saves tests/diversity_before.json instead)
 *
 * Runs every site (104) x water 1/3/7 x space small/medium/large x care rarely/few_times_week/daily
 * x purpose shade/ornamental/fruit/carbon x children 0/1 = 22,464 recommendations, with the map
 * salinity of each site (no salt signs), exactly as POST /api/recommend computes them.
 * The results file puts the "before" and "after" runs side by side when both JSON files exist.
 */
const fs = require('fs');
const path = require('path');
const store = require('../src/data/store');
const { recommendPlants, evaluatePlant } = require('../src/services/hybridEngine');
const { mlPredictor } = require('../src/services/mlPredictor');

const TESTS = path.join(__dirname, '..', 'tests');
const label = (process.argv.find((a) => a.startsWith('--label=')) || '').split('=')[1] ||
  (process.argv.includes('--label') ? process.argv[process.argv.indexOf('--label') + 1] : 'after');

const WATER = [1, 3, 7];
const SPACE = ['small', 'medium', 'large'];
const CARE = ['rarely', 'few_times_week', 'daily'];
const PURPOSES = ['shade', 'ornamental', 'fruit', 'carbon'];
const CHILDREN = [0, 1];
const pct = (x) => `${(100 * x).toFixed(1)}%`;

async function main() {
  const t0 = Date.now();
  const modelOk = await mlPredictor.init();
  console.log(`Model: ${modelOk ? 'loaded' : 'NOT loaded (rule ranking only)'}; label: ${label}`);

  const purposeHits = Object.fromEntries(PURPOSES.map((p) => [p, { match: 0, total: 0, matchRich: 0, totalRich: 0, runsRich: 0, runs: 0 }]));
  const counts = new Map();          // plant -> runs in top 6
  const countsNonSaline = new Map(); // same, only sites whose map salinity is 0
  let runs = 0;
  let runsNonSaline = 0;
  let allTied = 0;
  let sources = {};
  const lists = new Set();
  let overlapSum = 0;
  let overlapPairs = 0;
  let unsafe = 0;

  for (const site of store.sites) {
    const nonSaline = Number(site.site_salinity_default) === 0;
    for (const water_days of WATER)
      for (const space of SPACE)
        for (const care of CARE)
          for (const children_or_animals of CHILDREN) {
            const tops = {};
            for (const purpose of PURPOSES) {
              const body = { site_id: site.site_id, site_salinity: Number(site.site_salinity_default), water_days, space, care, purpose, children_or_animals };
              const res = await recommendPlants(body);
              const top = res.recommendations.map((r) => r.scientific_name);
              tops[purpose] = top;
              runs += 1;
              sources[res.source] = (sources[res.source] || 0) + 1;
              lists.add([...top].sort().join('|'));
              if (top.length === 6 && res.recommendations.every((r) => r.probability >= 0.999)) allTied += 1;

              // Safety: nothing banned, and nothing poisonous when children/animals use the site.
              for (const n of top) {
                const p = store.plantsBySciName.get(n);
                if (Number(p.do_not_plant) === 1 || (children_or_animals && Number(p.poisonous) === 1)) unsafe += 1;
              }

              // Purpose match among the top 6, and whether >= 6 matching plants were eligible at all.
              const scenario = { ...site, ...body };
              const eligibleMatching = store.plants.filter(
                (p) => !evaluatePlant(scenario, p).removed && Number(p[`purpose_${purpose}`]) === 1,
              ).length;
              const m = top.filter((n) => Number(store.plantsBySciName.get(n)[`purpose_${purpose}`]) === 1).length;
              const h = purposeHits[purpose];
              h.match += m;
              h.total += top.length;
              h.runs += 1;
              if (eligibleMatching >= 6) {
                h.matchRich += m;
                h.totalRich += top.length;
                h.runsRich += 1;
              }

              for (const n of top) {
                counts.set(n, (counts.get(n) || 0) + 1);
                if (nonSaline) countsNonSaline.set(n, (countsNonSaline.get(n) || 0) + 1);
              }
              if (nonSaline) runsNonSaline += 1;
            }
            for (let i = 0; i < PURPOSES.length; i += 1)
              for (let j = i + 1; j < PURPOSES.length; j += 1) {
                const b = new Set(tops[PURPOSES[j]]);
                overlapSum += tops[PURPOSES[i]].filter((n) => b.has(n)).length;
                overlapPairs += 1;
              }
          }
  }

  const name = (n) => `${store.plantsBySciName.get(n).common_name} (${n})`;
  const top10 = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([n, c]) => ({ plant: name(n), share: c / runs }));
  const [maxNsName, maxNs] = [...countsNonSaline.entries()].sort((a, b) => b[1] - a[1])[0] || ['-', 0];
  const result = {
    label,
    date: new Date().toISOString().slice(0, 10),
    ranking_method: (await recommendPlants({ site_id: 0, site_salinity: 0, water_days: 3, space: 'medium', care: 'rarely', purpose: 'shade', children_or_animals: 0 })).ranking_method || 'model probability (score capped at 100), ties by list order',
    runs,
    sources,
    purpose_match: Object.fromEntries(PURPOSES.map((p) => [p, purposeHits[p].match / purposeHits[p].total])),
    purpose_match_when_6_eligible: Object.fromEntries(PURPOSES.map((p) => [p, purposeHits[p].totalRich ? purposeHits[p].matchRich / purposeHits[p].totalRich : null])),
    runs_with_6_matching_eligible: Object.fromEntries(PURPOSES.map((p) => [p, purposeHits[p].runsRich / purposeHits[p].runs])),
    avg_overlap_between_purposes: overlapSum / overlapPairs,
    all_six_probability_ge_0999: allTied / runs,
    distinct_top6_lists: lists.size,
    top10,
    max_share_non_saline: { plant: maxNsName === '-' ? '-' : name(maxNsName), share: runsNonSaline ? maxNs / runsNonSaline : 0, runs: runsNonSaline },
    unsafe_recommendations: unsafe,
    seconds: Math.round((Date.now() - t0) / 1000),
  };
  fs.writeFileSync(path.join(TESTS, `diversity_${label}.json`), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result, null, 2));
  writeMarkdown();
  mlPredictor.shutdown?.();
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
  const before = read('before');
  const after = read('after');
  const cols = [before, after].filter(Boolean);
  if (!cols.length) return;
  const head = `| | ${cols.map((c) => `**${c.label}** (${c.date})`).join(' | ')} |\n|---|${cols.map(() => '---').join('|')}|`;
  const row = (title, f) => `| ${title} | ${cols.map((c) => f(c)).join(' | ')} |`;
  const lines = [
    '# Recommendation diversity check',
    '',
    'Generated by `npm run check:diversity` (`backend/scripts/diversity_check.js`).',
    'Every site (104) x water 1/3/7 days x space small/medium/large x care rarely/few times a week/daily',
    'x purpose shade/ornamental/fruit/carbon x children 0/1 = 22,464 recommendations, using each',
    "site's map salinity. **before** = the engine and model before the ranking fix; **after** = now.",
    '',
    head,
    row('Ranking', (c) => c.ranking_method),
    row('Ranked by (runs)', (c) => Object.entries(c.sources).map(([k, v]) => `${k} ${v}`).join(', ')),
    ...['shade', 'ornamental', 'fruit', 'carbon'].map((p) =>
      row(`Top 6 matching purpose "${p}"`, (c) => `${pct(c.purpose_match[p])} (${c.purpose_match_when_6_eligible[p] === null ? '-' : pct(c.purpose_match_when_6_eligible[p])} when ≥ 6 matching plants are eligible)`),
    ),
    row('Average overlap between two purposes (same site + answers)', (c) => `${c.avg_overlap_between_purposes.toFixed(2)} of 6`),
    row('Runs where all six model probabilities ≥ 0.999', (c) => pct(c.all_six_probability_ge_0999)),
    row('Distinct top-6 lists', (c) => c.distinct_top6_lists.toLocaleString('en')),
    row('Most frequent plant at non-saline sites', (c) => `${c.max_share_non_saline.plant}: ${pct(c.max_share_non_saline.share)}`),
    row('Banned or (with children) poisonous plants recommended', (c) => String(c.unsafe_recommendations)),
    '',
    '## 10 most frequent plants (share of all runs)',
    '',
    ...cols.flatMap((c) => [`**${c.label}**`, '', ...c.top10.map((t, i) => `${i + 1}. ${t.plant}: ${pct(t.share)}`), '']),
  ];
  if (after) {
    const ok = (b) => (b ? 'PASS' : 'FAIL');
    const rich = Object.values(after.purpose_match_when_6_eligible).filter((v) => v !== null);
    lines.push(
      '## Acceptance (after)',
      '',
      `- ${ok(rich.every((v) => v >= 0.8))}: purpose match ≥ 80% for every purpose when ≥ 6 matching plants are eligible`,
      `- ${ok(after.avg_overlap_between_purposes <= 2)}: average overlap between purposes ≤ 2 (${after.avg_overlap_between_purposes.toFixed(2)})`,
      `- ${ok(after.max_share_non_saline.share <= 0.6)}: no plant in more than 60% of runs at non-saline sites (max ${pct(after.max_share_non_saline.share)})`,
      `- ${ok(after.unsafe_recommendations === 0)}: no banned or poisonous plant recommended`,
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
