// One function per backend endpoint used by the app. Shapes are documented in docs/BACKEND_API.md.
import { request } from './apiClient';

/** GET /api/sites: the 104 Karachi reference areas. */
export async function getSites({ signal } = {}) {
  const data = await request('/api/sites', { signal });
  return Array.isArray(data) ? data : data?.sites || [];
}

/** GET /api/boundary: Karachi GeoJSON boundary for the map outline. */
export function getBoundary({ signal } = {}) {
  return request('/api/boundary', { signal });
}

/** POST /api/nearest-site: { site, distance_km } for a point. */
export function getNearestSite(lat, lon) {
  return request('/api/nearest-site', { method: 'POST', body: { lat, lon } });
}

/** POST /api/recommend: top plants and excluded plants for a site and answers (raw backend response). */
export function getRecommendations(body) {
  return request('/api/recommend', { method: 'POST', body });
}

/**
 * POST /api/chat: answer a question about the recommended plants (RAG assistant).
 * `recommendation` (optional) gives the assistant the user's current top 6 and excluded plants.
 */
export function askPlantQuestion({ question, siteId, plants, history, recommendation }) {
  return request('/api/chat', {
    method: 'POST',
    body: { question, site_id: siteId, plants, history, ...(recommendation ? { recommendation } : {}) },
  });
}

/** POST /api/photo-check: advisory Gemini photo sanity check (never filters plants). */
export function checkPhoto(file, answers) {
  const formData = new FormData();
  formData.append('photo', file);
  formData.append('answers', JSON.stringify(answers || {}));
  return request('/api/photo-check', {
    method: 'POST',
    body: formData,
    timeoutMs: 10000,
  });
}

/** The compact recommendation context sent with chat questions, taken from a saved /api/recommend result. */
export function chatRecommendation(result) {
  if (!result) return undefined;
  return {
    top6: (result.recommendations || []).map(({ scientific_name, common_name, probability, score }) => ({
      scientific_name,
      common_name,
      probability,
      score,
    })),
    excluded: (result.excluded || []).map(({ scientific_name, common_name, code, reason }) => ({ scientific_name, common_name, code, reason })),
    site_salinity: result.site_salinity,
  };
}
