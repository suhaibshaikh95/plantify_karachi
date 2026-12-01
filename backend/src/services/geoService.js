const fs = require('fs');
const paths = require('../config/paths');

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

const MAX_SITE_DISTANCE_KM = 5.0;
const BRIDGE_THRESHOLD_KM = 9.5;
let cachedCoverageModel = null;
let cachedBoundaryGeoJson = null;

function loadSitesFallback() {
  try {
    return JSON.parse(fs.readFileSync(paths.SITES_PATH, 'utf8'));
  } catch (_err) {
    return [];
  }
}

/**
 * Compute Prim's Minimum Spanning Tree edges longer than BRIDGE_THRESHOLD_KM
 * so sparse outer sites (e.g. NE M-9 / Bahria Town / DHA City corridor) merge
 * into one continuous 5 km coverage zone without inflating other directions.
 */
function buildCorridorBridges(siteList) {
  const n = siteList.length;
  if (n < 2) return [];
  const inMst = new Uint8Array(n);
  inMst[0] = 1;
  const bridges = [];

  for (let step = 0; step < n - 1; step++) {
    let bestD = Infinity;
    let u = -1;
    let v = -1;
    for (let i = 0; i < n; i++) {
      if (!inMst[i]) continue;
      for (let j = 0; j < n; j++) {
        if (inMst[j]) continue;
        const d = haversineKm(siteList[i].lat, siteList[i].lon, siteList[j].lat, siteList[j].lon);
        if (d < bestD) {
          bestD = d;
          u = i;
          v = j;
        }
      }
    }
    if (v === -1) break;
    inMst[v] = 1;
    if (bestD > BRIDGE_THRESHOLD_KM) {
      bridges.push([siteList[u], siteList[v]]);
    }
  }
  return bridges;
}

function minDistanceToCoverageKm(lat, lon, siteList, bridges) {
  let minKm = Infinity;
  for (const s of siteList) {
    const d = haversineKm(lat, lon, s.lat, s.lon);
    if (d < minKm) minKm = d;
  }
  for (const [a, b] of bridges) {
    const d = pointToSegmentKm(lat, lon, a.lat, a.lon, b.lat, b.lon);
    if (d < minKm) minKm = d;
  }
  return minKm;
}

function buildCoverageModel(siteList) {
  const bridges = buildCorridorBridges(siteList);
  if (!siteList.length) {
    return { siteList, bridges, rows: 0, cols: 0, minLat: 0, minLon: 0, step: 0.004, grid: [] };
  }

  let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
  for (const s of siteList) {
    if (s.lat < minLat) minLat = s.lat;
    if (s.lat > maxLat) maxLat = s.lat;
    if (s.lon < minLon) minLon = s.lon;
    if (s.lon > maxLon) maxLon = s.lon;
  }
  // Pad by ~6 km (~0.06 deg) so the full 5 km contour fits inside the grid
  minLat -= 0.06; maxLat += 0.06;
  minLon -= 0.06; maxLon += 0.06;

  const step = 0.004;
  const rows = Math.ceil((maxLat - minLat) / step) + 1;
  const cols = Math.ceil((maxLon - minLon) / step) + 1;

  const grid = Array.from({ length: rows }, (_, r) => {
    const lat = minLat + r * step;
    return Float64Array.from({ length: cols }, (_, c) => {
      const lon = minLon + c * step;
      return MAX_SITE_DISTANCE_KM - minDistanceToCoverageKm(lat, lon, siteList, bridges);
    });
  });

  // Flood-fill outside from (0, 0) and fill any small interior holes so the
  // coverage zone has a single continuous outer boundary and zero dead pockets.
  const visited = Array.from({ length: rows }, () => new Uint8Array(cols));
  const queue = [[0, 0]];
  visited[0][0] = 1;
  while (queue.length) {
    const [r, c] = queue.pop();
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !visited[nr][nc] && grid[nr][nc] < 0) {
        visited[nr][nc] = 1;
        queue.push([nr, nc]);
      }
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] < 0 && !visited[r][c]) {
        grid[r][c] = Math.abs(grid[r][c]) + 0.01;
      }
    }
  }

  return { siteList, bridges, rows, cols, minLat, minLon, step, grid };
}

function getCoverageModel(sites = null) {
  if (!sites && cachedCoverageModel) return cachedCoverageModel;
  const siteList = sites || loadSitesFallback();
  const model = buildCoverageModel(siteList);
  if (!sites) cachedCoverageModel = model;
  return model;
}

/**
 * Returns true if (lat, lon) lies inside the merged 5 km Karachi coverage boundary.
 */
function isInKarachi(lat, lon, sites = null) {
  const model = getCoverageModel(sites);
  if (!model.siteList.length) return false;

  if (minDistanceToCoverageKm(lat, lon, model.siteList, model.bridges) <= MAX_SITE_DISTANCE_KM) {
    return true;
  }

  // Also check filled interior pockets on the coverage grid so API & map match 100%
  const fr = (lat - model.minLat) / model.step;
  const fc = (lon - model.minLon) / model.step;
  const r = Math.floor(fr);
  const c = Math.floor(fc);
  if (r < 0 || r >= model.rows - 1 || c < 0 || c >= model.cols - 1) return false;
  const dr = fr - r;
  const dc = fc - c;
  const val =
    model.grid[r][c] * (1 - dr) * (1 - dc) +
    model.grid[r][c + 1] * (1 - dr) * dc +
    model.grid[r + 1][c] * dr * (1 - dc) +
    model.grid[r + 1][c + 1] * dr * dc;
  return val >= 0;
}

/**
 * Stitch unordered 2D contour segments into continuous polylines for clean dotted rendering.
 */
function stitchSegments(segments) {
  const key = (pt) => `${pt[0].toFixed(5)},${pt[1].toFixed(5)}`;
  const adj = new Map();
  for (let i = 0; i < segments.length; i++) {
    const [a, b] = segments[i];
    const ka = key(a), kb = key(b);
    if (!adj.has(ka)) adj.set(ka, []);
    if (!adj.has(kb)) adj.set(kb, []);
    adj.get(ka).push({ idx: i, to: b, toKey: kb });
    adj.get(kb).push({ idx: i, to: a, toKey: ka });
  }

  const used = new Uint8Array(segments.length);
  const lines = [];

  for (let i = 0; i < segments.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const line = [segments[i][0], segments[i][1]];
    let curKey = key(segments[i][1]);

    while (true) {
      const neighbors = adj.get(curKey) || [];
      const next = neighbors.find((n) => !used[n.idx]);
      if (!next) break;
      used[next.idx] = 1;
      line.push(next.to);
      curKey = next.toKey;
    }
    if (line.length >= 4) lines.push(line);
  }
  return lines;
}

/**
 * Build a GeoJSON MultiLineString of the merged 5 km outer boundary around all 104 reference sites.
 */
function getBoundaryGeoJson(sites = null) {
  if (!sites && cachedBoundaryGeoJson) return cachedBoundaryGeoJson;
  const model = getCoverageModel(sites);
  if (!model.siteList.length) {
    return { type: 'FeatureCollection', features: [] };
  }

  const { rows, cols, minLat, minLon, step, grid } = model;
  const segs = [];
  const interp = (a, b, va, vb) => a + ((0 - va) / (vb - va)) * (b - a);
  for (let r = 0; r < rows - 1; r++) {
    const y0 = minLat + r * step;
    const y1 = y0 + step;
    for (let c = 0; c < cols - 1; c++) {
      const x0 = minLon + c * step;
      const x1 = x0 + step;
      const v0 = grid[r][c], v1 = grid[r][c + 1], v2 = grid[r + 1][c + 1], v3 = grid[r + 1][c];
      const mask = (v0 >= 0 ? 1 : 0) | (v1 >= 0 ? 2 : 0) | (v2 >= 0 ? 4 : 0) | (v3 >= 0 ? 8 : 0);
      if (mask === 0 || mask === 15) continue;
      const pts = [];
      if ((v0 >= 0) !== (v1 >= 0)) pts.push([interp(x0, x1, v0, v1), y0]);
      if ((v1 >= 0) !== (v2 >= 0)) pts.push([x1, interp(y0, y1, v1, v2)]);
      if ((v2 >= 0) !== (v3 >= 0)) pts.push([interp(x1, x0, v2, v3), y1]);
      if ((v3 >= 0) !== (v0 >= 0)) pts.push([x0, interp(y1, y0, v3, v0)]);
      if (pts.length === 2) segs.push([pts[0], pts[1]]);
      else if (pts.length === 4) {
        segs.push([pts[0], pts[1]]);
        segs.push([pts[2], pts[3]]);
      }
    }
  }

  const lines = stitchSegments(segs);
  const geoJson = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { name: 'Karachi 5 km merged boundary' },
        geometry: { type: 'MultiLineString', coordinates: lines },
      },
    ],
  };
  if (!sites) cachedBoundaryGeoJson = geoJson;
  return geoJson;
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

  const distance_km = Math.round(bestKm * 10) / 10;
  const distance_to_sea_km = distanceToCoastKm(lat, lon);

  return {
    site: best,
    distance_km,
    distance_to_sea_km,
    within_2km_sea: distance_to_sea_km <= 2.0,
  };
}

module.exports = {
  MAX_SITE_DISTANCE_KM,
  haversineKm,
  distanceToCoastKm,
  getBoundaryGeoJson,
  isInKarachi,
  findNearestSite,
};
