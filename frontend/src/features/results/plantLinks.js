// Small helpers shared by the plant cards.

/** The best "where to buy" link for a plant: its first nursery link, else the Google Maps search. */
export function primaryBuyLink(plant) {
  const first = plant.buy?.links?.[0];
  if (first) return { url: first.url, label: first.karachi ? `Buy at ${first.nursery.replace(/\s*\(Karachi\)\s*$/i, '')}` : 'Where to buy' };
  if (plant.buy?.fallback_url) return { url: plant.buy.fallback_url, label: 'Find a nursery' };
  return null;
}

/** "Rs 200–500" from "Usually Rs 200–500 for a sapling". */
export function shortPrice(plant) {
  const m = String(plant.price || '').match(/Rs\s[^\s]+(\s[^\s]+)?/);
  return m ? m[0].replace(/\sfor$/, '') : null;
}
