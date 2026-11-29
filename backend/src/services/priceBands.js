/**
 * Indicative sapling prices (assets/data/plant_price_bands.csv) for the optional budget filter.
 *
 * Budget is a FILTER ONLY: it is applied after the safety filters and before ranking, it is never a
 * model feature and it is not used in the training data.
 *   under_500 -> keep price_band low;  500_2000 -> low + medium;  any / null -> no filter.
 * If the CSV is missing, the budget filter is skipped and nothing else changes.
 */
const fs = require('fs');
const paths = require('../config/paths');
const { _internal } = require('./nurseryLinks');

const ALLOWED = { under_500: ['low'], '500_2000': ['low', 'medium'] };
const PRICE_NOTE = 'Indicative Karachi/online nursery price, Nov 2026';

function createPriceBands(csvPath = paths.PRICE_BANDS_PATH) {
  let rows = null;
  let reason = '';
  try {
    rows = _internal.parseCsv(fs.readFileSync(csvPath, 'utf8'));
  } catch (err) {
    reason = err.code === 'ENOENT' ? `${csvPath} not found` : err.message;
  }
  const bySci = new Map((rows || []).map((r) => [r.scientific_name.trim().toLowerCase(), r]));
  const get = (name) => bySci.get(String(name || '').trim().toLowerCase());

  return {
    loaded: Boolean(rows),
    count: bySci.size,
    reason,
    /** { price_band, typical_sapling_price_pkr } for the response, or nulls when unknown. */
    priceOf(scientificName) {
      const r = get(scientificName);
      return { price_band: r?.price_band || null, typical_sapling_price_pkr: r?.typical_sapling_price_pkr || null };
    },
    /** True if the plant fits the budget (unknown budget, missing CSV or unknown price: always true). */
    fits(scientificName, budget) {
      if (!rows || !ALLOWED[budget]) return true;
      const band = get(scientificName)?.price_band;
      return !band || ALLOWED[budget].includes(band);
    },
    /** Lowest usual price in rupees ("1,500-2,000" -> 1500); unknown -> Infinity. */
    lowPrice(scientificName) {
      const m = String(get(scientificName)?.typical_sapling_price_pkr || '').replace(/,/g, '').match(/\d+/);
      return m ? Number(m[0]) : Infinity;
    },
    /** Reason text for a plant removed by the budget filter. */
    reasonFor(scientificName) {
      const price = get(scientificName)?.typical_sapling_price_pkr;
      return price ? `Above your budget (usually Rs ${price})` : 'Above your budget';
    },
    isActive(budget) {
      return Boolean(rows) && Boolean(ALLOWED[budget]);
    },
  };
}

const priceBands = createPriceBands();

module.exports = { priceBands, createPriceBands, PRICE_NOTE, BUDGET_ALLOWED: ALLOWED };
