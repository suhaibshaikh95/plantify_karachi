const path = require('path');
const store = require('../data/store');
const { findNearestSite } = require('./geoService');
const { mlPredictor } = require('./mlPredictor');
const { priceBands } = require('./priceBands');

// Weights from supervisor guide (sum = 100) + bonuses (matches engine.js & generate_training_data_v23.py)
const WEIGHTS = {
  salt: 22,
  water: 18,
  temp: 14,
  ph: 8,
  texture: 4,
  drainage: 4,
  fertility: 4,
  space: 8,
  care: 6,
  purpose: 8,
  pollution: 4,
};
// Bonuses are small tie-breakers (v2.6). At +5/+5/+3 they decided the ranking among good plants,
// so the same native, guide-rated plants won every time.
const BONUS_NATIVE = 2;
const BONUS_GUIDE_GOOD = 2;
const BONUS_PROVEN = 1;
const SPACE_RANK = { small: 0, medium: 1, large: 2 };
const SPACE_WORDS = { small: 'a pot/balcony', medium: 'a small yard' };
const WATER_DAYS_NEEDED = { 1: 1, 3: 3, 5: 7 };
const PH_MARGIN = 1.0;
const T_MARGIN = 3.0;
const UNKNOWN = 0.7;

const TOP_N = 6; // recommendations
const MIN_SCORE = 70; // only plants with a rule score of at least 70 ("suitable") are shown
const MIN_MATCHES = 3; // fewer matching plants than this: add suitable plants for other purposes up to 6
const BUDGET_FALLBACK_N = 3; // nothing fits the budget: show this many of the cheapest suitable plants
const PROVEN_PH_FLOOR = 0.8; // pH sub-score floor for plants proven in Karachi
const LOW_CONFIDENCE_FACTOR = 0.95; // score factor for plants whose traits are estimated with low confidence
// Variety: at most one plant per genus (e.g. not both Salvadora species) in the top 6.
const genusOf = (plant) => String(plant.scientific_name).split(' ')[0];

const isNA = (v) => v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v)) || v === '';
const known = (...vals) => vals.every((x) => !isNA(x));
const yes = (v) => !isNA(v) && Number(v) === 1;

function closeness(x, lo, hi, width) {
  if (!known(lo, hi)) return UNKNOWN;
  if (lo <= x && x <= hi) return 1.0;
  const d = x < lo ? lo - x : x - hi;
  return Math.max(0.0, 1 - d / width);
}

function band(x, olo, ohi, alo, ahi, margin) {
  if (!known(olo, ohi, alo, ahi)) return UNKNOWN;
  if (olo <= x && x <= ohi) return 1.0;
  if (alo <= x && x <= ahi) return 0.7;
  const d = x < alo ? alo - x : x - ahi;
  return Math.max(0.0, 0.7 * (1 - d / margin));
}

/**
 * Compute effective 0/1/2 salinity from map default + 4 yes/no salt signs.
 */
function salinityFromSigns(mapDefault, signs = {}) {
  const count = ['crust', 'borewell', 'burnt', 'sea'].filter((k) => signs[k] === true).length;
  let sal = Number(mapDefault) || 0;
  if (count >= 1) sal = Math.max(sal, 1);
  if (count >= 3 || (count >= 2 && sal >= 1 && Number(mapDefault) >= 1)) sal = 2;
  return Math.min(sal, 2);
}

/**
 * Format clean display name from common_name / scientific_name.
 */
function formatDisplayName(plant) {
  let c = String(plant.common_name || plant.scientific_name || '')
    .trim()
    .replace(/^\((.*)\)$/, '$1')
    .replace(/^E\.g\.\s*/i, '')
    .replace(/\s+etc\.?$/i, '')
    .replace(/\s*\((shrub|tree)\)\s*$/i, '')
    .trim();
  if (!c) c = plant.scientific_name;
  return c.charAt(0).toUpperCase() + c.slice(1);
}

/**
 * Resolve species photo metadata with `/static/photos/<filename>` URL.
 */
function formatPlantPhoto(scientificName) {
  const entry = store.photosManifest[scientificName];
  if (!entry || !entry.src) return null;
  const filename = path.basename(entry.src);
  return {
    url: `/static/photos/${filename}`,
    artist: entry.artist || null,
    license: entry.license || null,
    source_page: entry.source_page || entry.article || null,
  };
}

/**
 * Stage 1 (deterministic safety & environmental filter) + Stage 2 sub-scores.
 */
function evaluatePlant(scenario, p) {
  const excluded = (code, reason) => ({ removed: true, code, reason, score: 0, sub: {} });

  // ---- Stage 1: Hard exclusions
  if (yes(p.do_not_plant)) {
    return excluded('do_not_plant', 'do_not_plant: ' + (p.do_not_plant_tags || 'banned_species'));
  }
  if (Number(scenario.children_or_animals) && yes(p.poisonous)) {
    return excluded('poisonous', 'poisonous: children or animals at the site');
  }
  if (scenario.site_salinity > p.salt_tolerance) {
    return excluded('salinity', `salinity: site class ${scenario.site_salinity} > plant tolerance ${p.salt_tolerance}`);
  }
  if (scenario.ph > p.ph_abs_max + PH_MARGIN || scenario.ph < p.ph_abs_min - PH_MARGIN) {
    return excluded('ph', `pH: ${scenario.ph} far outside ${p.ph_abs_min}-${p.ph_abs_max}`);
  }
  if (
    scenario.t_coldest_month < p.temp_abs_min - T_MARGIN ||
    scenario.t_hottest_month > p.temp_abs_max + T_MARGIN
  ) {
    return excluded(
      'temperature',
      `temperature: monthly ${scenario.t_coldest_month.toFixed(1)}-${scenario.t_hottest_month.toFixed(1)} C far outside ${p.temp_abs_min}-${p.temp_abs_max}`
    );
  }
  const need = WATER_DAYS_NEEDED[Math.trunc(p.water_need)];
  if (scenario.water_days < need - 1 || (scenario.water_days === 0 && p.water_need > 1)) {
    return excluded('water', `water: ${scenario.water_days} day(s)/week, plant needs about ${need}`);
  }
  if (yes(p.needs_large_space) && scenario.space !== 'large') {
    return excluded('space', `space: needs large root space, site is ${scenario.space}`);
  }
  // Size (v2.6): small (pot/balcony) allows shrubs and small trees; medium (small yard) up to medium trees.
  if (p.min_space in SPACE_RANK && scenario.space in SPACE_RANK && SPACE_RANK[p.min_space] > SPACE_RANK[scenario.space]) {
    return excluded('size', `space: grows to about ${p.typical_height_m} m, too big for ${SPACE_WORDS[scenario.space]}`);
  }

  // ---- Stage 2: Sub-scores & rule score (0–100) for explainability
  const sub = {};
  sub.salt = p.salt_tolerance - scenario.site_salinity >= 1 ? 1.0 : 0.7;
  sub.water = Math.min(1.0, scenario.water_days / need);
  sub.temp =
    (closeness(scenario.t_mean, p.temp_opt_min, p.temp_opt_max, 10) +
      closeness(scenario.t_hottest_month, p.temp_opt_min, p.temp_opt_max, 10)) /
    2;
  sub.ph = band(scenario.ph, p.ph_opt_min, p.ph_opt_max, p.ph_abs_min, p.ph_abs_max, PH_MARGIN);
  // Plants grown in Karachi for decades evidently tolerate the local (alkaline) pH: at least 0.8.
  if (Number(p.proven_in_karachi) === 1) sub.ph = Math.max(sub.ph, PROVEN_PH_FLOOR);

  const tex = p[`soil_${scenario.texture}`];
  sub.texture = isNA(tex) ? UNKNOWN : tex === 1 ? 1.0 : 0.3;

  const dr = p[`drainage_${scenario.drainage}`];
  sub.drainage = isNA(dr) ? UNKNOWN : dr === 1 ? 1.0 : 0.4;

  const fe = p[`fertility_${scenario.fertility}`];
  sub.fertility = isNA(fe) ? UNKNOWN : fe === 1 ? 1.0 : 0.5;
  if (p.guide_recommendation === 'needs_good_soil_water' && scenario.fertility === 'low') {
    sub.fertility = Math.min(sub.fertility, 0.4);
  }

  // 1.0 when the plant's size suits the space; 0.8 when it is smaller than the space allows, so bigger
  // plants are preferred on open land and smaller ones in small spaces. Unknown size: 1.0.
  sub.space = p.min_space in SPACE_RANK && SPACE_RANK[p.min_space] < SPACE_RANK[scenario.space] ? 0.8 : 1.0;

  if (isNA(p.low_maintenance)) {
    sub.care = scenario.care === 'rarely' ? UNKNOWN : 1.0;
  } else {
    sub.care = scenario.care !== 'rarely' || p.low_maintenance === 1 ? 1.0 : 0.3;
  }

  sub.purpose = scenario.purpose === 'any' || p[`purpose_${scenario.purpose}`] === 1 ? 1.0 : 0.2;

  if (Number(scenario.industrial) || scenario.site_type === 'dense_urban') {
    if (isNA(p.pollution_tolerance) && isNA(p.urban_heat_tolerant)) sub.pollution = UNKNOWN;
    else sub.pollution = yes(p.pollution_tolerance) || yes(p.urban_heat_tolerant) ? 1.0 : 0.4;
  } else {
    sub.pollution = 1.0;
  }

  if (Number(scenario.lst_zone_celsius) === 3) {
    if (isNA(p.urban_heat_tolerant)) sub.pollution = Math.min(sub.pollution, UNKNOWN);
    else if (p.urban_heat_tolerant !== 1) sub.pollution = Math.min(sub.pollution, 0.5);
  }

  let score = 0;
  for (const k of Object.keys(WEIGHTS)) score += WEIGHTS[k] * sub[k];
  score += BONUS_NATIVE * (yes(p.native) ? 1 : 0);
  score += BONUS_GUIDE_GOOD * (p.guide_recommendation === 'good' ? 1 : 0);
  score += BONUS_PROVEN * (Number(p.proven_in_karachi) === 1 ? 1 : 0);
  // raw_score: the full weighted sum + bonuses WITHOUT the 100 cap, used for ranking (with the cap,
  // bonuses of up to +13 cancelled the purpose penalty and dozens of plants tied at 100).
  // Estimated traits must not beat documented ones: low-confidence plants get 95% of the score.
  const estimated = String(p.trait_confidence || '').toLowerCase() === 'low';
  if (estimated) score *= LOW_CONFIDENCE_FACTOR;
  const rawScore = Math.round(score * 10) / 10;
  score = Math.round(Math.min(100.0, score) * 10) / 10;

  return { removed: false, code: '', reason: '', score, raw_score: rawScore, sub, estimated_traits: estimated };
}

function extractTraits(p) {
  return {
    native: p.native ?? 0,
    water_need: p.water_need ?? null,
    low_maintenance: p.low_maintenance ?? null,
    urban_heat_tolerant: p.urban_heat_tolerant ?? null,
    pollution_tolerance: p.pollution_tolerance ?? null,
    proven_in_karachi: p.proven_in_karachi ?? 0,
    salt_tolerance: p.salt_tolerance ?? null,
    purpose_shade: p.purpose_shade ?? 0,
    purpose_fruit: p.purpose_fruit ?? 0,
    purpose_ornamental: p.purpose_ornamental ?? 0,
    purpose_carbon: p.purpose_carbon ?? 0,
    form: p.form || [],
    guide_note: p.guide_note || null,
  };
}

/** 1 if the plant serves the user's purpose ('any' matches every plant). */
function purposeMatch(plant, purpose) {
  // Shrubs (under about 4 m) do not give real shade.
  if (purpose === 'shade' && plant.size_class === 'shrub') return false;
  return purpose === 'any' || Number(plant[`purpose_${purpose}`]) === 1;
}

/**
 * Orders eligible plants and picks the top 6 plus more_options (Stage 2). Never uses list position.
 *   modelRanks = true  (model trained on the top-6 label): purpose match, model probability, raw score, name
 *   modelRanks = false (older model, or model offline):    purpose match, raw score, model probability, name
 * Only suitable plants (rule score >= 70) are shown. Top 6: plants that serve the purpose, at most one per
 * genus (skipped plants fill in only if there are not enough genera). 3-5 matches: the list is shorter, no
 * padding. Fewer than 3: the best suitable plants for other purposes fill up to 6 (purpose_match false).
 * No suitable plant at all: the best plants that passed the filters (belowSuitable), never an empty list.
 * more: all other matching suitable plants, in the same order.
 * Items: { plant, score, raw_score, prob (number or null), purpose_match }.
 * Returns { top, more, matchingCount, otherPurposeFill, belowSuitable }.
 */
function rankEligible(items, { modelRanks = false } = {}) {
  const p = (x) => (typeof x.prob === 'number' ? x.prob : -1);
  const byName = (a, b) => (a.plant.scientific_name < b.plant.scientific_name ? -1 : a.plant.scientific_name > b.plant.scientific_name ? 1 : 0);
  const sorted = [...items].sort((a, b) => {
    if (a.purpose_match !== b.purpose_match) return a.purpose_match ? -1 : 1;
    if (modelRanks) {
      if (p(b) !== p(a)) return p(b) - p(a);
      if (b.raw_score !== a.raw_score) return b.raw_score - a.raw_score;
    } else {
      if (b.raw_score !== a.raw_score) return b.raw_score - a.raw_score;
      if (p(b) !== p(a)) return p(b) - p(a);
    }
    return byName(a, b);
  });
  const order = (list) => list.sort((a, b) => sorted.indexOf(a) - sorted.indexOf(b));
  // Up to n plants, at most one per genus; only if there are not enough genera do skipped plants fill in.
  const genusPick = (list, n, seen = new Set()) => {
    const picked = [];
    const skipped = [];
    for (const item of list) {
      if (picked.length === n || seen.has(genusOf(item.plant))) skipped.push(item);
      else {
        seen.add(genusOf(item.plant));
        picked.push(item);
      }
    }
    return order([...picked, ...skipped.slice(0, Math.max(0, n - picked.length))]);
  };
  // Only suitable plants (rule score >= 70) are shown.
  const suitable = sorted.filter((x) => x.score >= MIN_SCORE);
  const matching = suitable.filter((x) => x.purpose_match);
  let top = genusPick(matching, TOP_N);
  // Fewer than 3 plants serve the purpose: add the best suitable plants for other purposes, up to 6
  // (purpose_match stays false; the app shows them under "No exact match for your purpose here").
  let otherPurposeFill = false;
  if (matching.length < MIN_MATCHES) {
    const fill = genusPick(suitable.filter((x) => !x.purpose_match), TOP_N - top.length, new Set(top.map((x) => genusOf(x.plant))));
    otherPurposeFill = fill.length > 0;
    top = [...top, ...fill];
  }
  // No suitable plant at all: never return an empty list while any plant passed the safety filters.
  let belowSuitable = false;
  if (!top.length && sorted.length) {
    top = genusPick(sorted, TOP_N);
    belowSuitable = true;
  }
  const inTop = new Set(top);
  // more: every other matching suitable plant, in the same order.
  const more = matching.filter((x) => !inTop.has(x));
  return { top, more, matchingCount: matching.length, otherPurposeFill, belowSuitable };
}

/**
 * Full hybrid recommendation pipeline:
 * 1. Resolve site + effective salinity
 * 2. Stage 1 deterministic filtering across all 85 plants
 * 3. Stage 2 XGBoost inference (or graceful rule-score fallback) + Top 6 selection
 */
async function recommendPlants(reqBody) {
  let site = null;
  let distanceKm = reqBody.distance_km ?? null;

  if (reqBody.site_id !== undefined && reqBody.site_id !== null) {
    site = store.sitesById.get(Number(reqBody.site_id)) || null;
  }
  if (!site && typeof reqBody.lat === 'number' && typeof reqBody.lon === 'number') {
    const nearest = findNearestSite(reqBody.lat, reqBody.lon, store.sites);
    site = nearest.site;
    if (distanceKm === null) distanceKm = nearest.distance_km;
  }
  if (!site) {
    const err = new Error('Could not resolve site: provide a valid site_id or lat/lon.');
    err.statusCode = 400;
    throw err;
  }

  const siteSalinity =
    reqBody.site_salinity !== undefined && reqBody.site_salinity !== null
      ? Number(reqBody.site_salinity)
      : salinityFromSigns(site.site_salinity_default, reqBody.salt_signs || {});

  const userFeatures = {
    site_salinity: siteSalinity,
    water_days: Number(reqBody.water_days),
    space: String(reqBody.space),
    care: String(reqBody.care),
    purpose: String(reqBody.purpose || 'any'),
    children_or_animals: Number(reqBody.children_or_animals ? 1 : 0),
  };

  const scenario = { ...site, ...userFeatures };
  const eligible = [];
  const excluded = [];
  const overBudget = []; // passed the safety filters but removed by the budget
  // Budget is a filter only (never a model feature): applied after the safety filters, before ranking.
  const budget = reqBody.budget ? String(reqBody.budget) : null;
  const budgetActive = priceBands.isActive(budget);

  for (const plant of store.plants) {
    const res = evaluatePlant(scenario, plant);
    if (res.removed) {
      excluded.push({
        scientific_name: plant.scientific_name,
        common_name: formatDisplayName(plant),
        code: res.code,
        reason: res.reason,
      });
    } else if (budgetActive && !priceBands.fits(plant.scientific_name, budget)) {
      overBudget.push({ plant, score: res.score, raw_score: res.raw_score, sub: res.sub, estimated_traits: res.estimated_traits });
      excluded.push({
        scientific_name: plant.scientific_name,
        common_name: formatDisplayName(plant),
        code: 'budget',
        reason: priceBands.reasonFor(plant.scientific_name),
      });
    } else {
      eligible.push({ plant, score: res.score, raw_score: res.raw_score, sub: res.sub, estimated_traits: res.estimated_traits });
    }
  }

  // Stage 2: XGBoost inference over eligible plants
  const { source, probabilities } = await mlPredictor.predictBatch(
    site,
    userFeatures,
    eligible.map((item) => item.plant)
  );

  // The model ranks only if it was trained on the top-6 label (schema target "top6"); the older model
  // was trained on "suitable" and gives ~1.0 to almost every eligible plant, so there it only breaks ties.
  const modelRanks = source === 'model' && store.schema.target === 'top6';
  const items = eligible.map((item, idx) => ({
    ...item,
    prob: probabilities && typeof probabilities[idx] === 'number' ? probabilities[idx] : null,
    purpose_match: purposeMatch(item.plant, userFeatures.purpose),
  }));
  const view = (item) => ({
    scientific_name: item.plant.scientific_name,
    common_name: formatDisplayName(item.plant),
    probability: item.prob !== null ? Math.round(item.prob * 10000) / 10000 : Math.round((item.score / 100) * 10000) / 10000,
    score: item.score,
    raw_score: item.raw_score,
    purpose_match: item.purpose_match,
    estimated_traits: Boolean(item.estimated_traits),
    sub: item.sub,
    traits: extractTraits(item.plant),
    size_class: item.plant.size_class || null,
    typical_height_m: item.plant.typical_height_m ?? null,
    ...priceBands.priceOf(item.plant.scientific_name),
    photo: formatPlantPhoto(item.plant.scientific_name),
  });
  const ranked = rankEligible(items, { modelRanks });
  let top = ranked.top.map(view);
  let moreOptions = ranked.more.map(view);

  // Nothing fits the budget: show the 3 cheapest suitable plants (purpose matches first) and say so.
  let budgetRelaxed = false;
  if (budgetActive && !top.length && overBudget.length) {
    const pool = overBudget.map((item) => ({ ...item, prob: null, purpose_match: purposeMatch(item.plant, userFeatures.purpose) }));
    const suitable = pool.filter((x) => x.score >= MIN_SCORE);
    const candidates = suitable.length ? suitable : pool;
    const matching = candidates.filter((x) => x.purpose_match);
    const cheapest = (matching.length ? matching : candidates)
      .sort((a, b) => priceBands.lowPrice(a.plant.scientific_name) - priceBands.lowPrice(b.plant.scientific_name) || b.raw_score - a.raw_score)
      .slice(0, BUDGET_FALLBACK_N);
    if (cheapest.length) {
      budgetRelaxed = true;
      top = cheapest.map(view);
      moreOptions = [];
      const shown = new Set(top.map((r) => r.scientific_name));
      for (let i = excluded.length - 1; i >= 0; i -= 1) if (shown.has(excluded[i].scientific_name)) excluded.splice(i, 1);
    }
  }

  let rankingMethod;
  if (modelRanks) rankingMethod = 'purpose + XGBoost ranking (rule score tie-break)';
  else if (source === 'model') rankingMethod = 'rules+purpose (model tie-break)';
  else rankingMethod = 'rules+purpose (model offline)';

  return {
    source,
    site,
    distance_km: distanceKm,
    warnings: [],
    site_salinity: siteSalinity,
    ranking_method: rankingMethod,
    // Number of suitable plants (score >= 70) that serve the chosen purpose; fewer than 6 -> few_purpose_matches.
    purpose_match_count: ranked.matchingCount,
    few_purpose_matches: userFeatures.purpose !== 'any' && ranked.matchingCount < TOP_N,
    // Fewer than 3 matches: suitable plants for other purposes were added (purpose_match false).
    other_purpose_fill: !budgetRelaxed && ranked.otherPurposeFill,
    // No plant reached a score of 70: the best plants that passed the safety filters are shown.
    below_suitable: !budgetRelaxed && ranked.belowSuitable,
    // true when the budget filter is on and fewer than 6 plants are left
    few_budget_matches: budgetActive && eligible.length < TOP_N,
    // Nothing fitted the budget: recommendations are the 3 cheapest suitable plants (above the budget).
    budget_relaxed: budgetRelaxed,
    budget: budgetActive ? budget : null,
    recommendations: top,
    more_options: moreOptions,
    excluded,
  };
}

module.exports = {
  salinityFromSigns,
  formatDisplayName,
  formatPlantPhoto,
  evaluatePlant,
  rankEligible,
  purposeMatch,
  genusOf,
  recommendPlants,
};

