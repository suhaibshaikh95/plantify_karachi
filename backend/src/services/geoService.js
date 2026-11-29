function toRad(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Great-circle Haversine distance in kilometers.
 */
function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Approximate Karachi coastline polyline (Hawkesbay -> Sandspit -> Manora -> Clifton -> DHA Phase 8 -> Korangi Creek)
const KARACHI_COASTLINE = [
  [24.855, 66.845],
  [24.838, 66.895],
  [24.815, 66.952],
  [24.794, 66.978],
  [24.805, 67.024],
  [24.781, 67.046],
  [24.756, 67.068],
  [24.772, 67.102],
  [24.788, 67.132],
];

function pointToSegmentKm(lat, lon, aLat, aLon, bLat, bLon) {
  const cosLat = Math.cos(toRad(24.85));
  const kmPerDegLat = 111.32;
  const kmPerDegLon = 111.32 * cosLat;

  const px = (lon - aLon) * kmPerDegLon;
  const py = (lat - aLat) * kmPerDegLat;
  const bx = (bLon - aLon) * kmPerDegLon;
  const by = (bLat - aLat) * kmPerDegLat;

  const lenSq = bx * bx + by * by;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, (px * bx + py * by) / lenSq));
  const dx = px - t * bx;
  const dy = py - t * by;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Shortest distance in km from (lat, lon) to Karachi's coastline.
 */
function distanceToCoastKm(lat, lon) {
  let minKm = Infinity;
  for (let i = 0; i < KARACHI_COASTLINE.length - 1; i++) {
    const [aLat, aLon] = KARACHI_COASTLINE[i];
    const [bLat, bLon] = KARACHI_COASTLINE[i + 1];
    const d = pointToSegmentKm(lat, lon, aLat, aLon, bLat, bLon);
    if (d < minKm) minKm = d;
  }
  return Math.round(minKm * 10) / 10;
}

/**
 * Find the nearest Karachi reference site and coastal proximity from (lat, lon).
 */
function findNearestSite(lat, lon, sites) {
  let best = null;
  let bestKm = Infinity;

  for (const site of sites) {
    const km = haversineKm(lat, lon, site.lat, site.lon);
    if (km < bestKm) {
      bestKm = km;
      best = site;
    }
  }

  const distance_to_sea_km = distanceToCoastKm(lat, lon);

  return {
    site: best,
    distance_km: Math.round(bestKm * 10) / 10,
    distance_to_sea_km,
    within_2km_sea: distance_to_sea_km <= 2.0,
  };
}

module.exports = {
  haversineKm,
  distanceToCoastKm,
  findNearestSite,
};
